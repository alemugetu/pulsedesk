"""Tests verifying tenant suspension enforcement across tenant APIs."""

from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from organizations.models import OrganizationStatus
from organizations.services import OrganizationService
from platform_admin.services import PlatformOrganizationService
from rest_framework_simplejwt.tokens import RefreshToken

User = get_user_model()


class TenantSuspensionEnforcementTest(APITestCase):
    """Test suite ensuring that suspended organizations block tenant users while allowing platform staff."""

    def setUp(self):
        self.owner = User.objects.create_user(
            email="tenant.owner@example.com",
            password="Password123!",
            first_name="Tenant",
            last_name="Owner",
        )
        self.staff_user = User.objects.create_user(
            email="platform.staff@example.com",
            password="Password123!",
            is_staff=True,
        )
        self.org = OrganizationService.create_organization(self.owner, "Tenant Org")

        self.tenant_members_url = reverse(
            "organizations:organization-members",
            kwargs={"organization_id": self.org.id},
        )
        self.platform_org_detail_url = reverse(
            "platform_admin:organization-detail",
            kwargs={"organization_id": self.org.id},
        )

    def _auth(self, user):
        refresh = RefreshToken.for_user(user)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {refresh.access_token}")

    def test_active_organization_allows_tenant_access(self):
        """Active organization allows tenant member to access tenant APIs."""
        self._auth(self.owner)
        response = self.client.get(self.tenant_members_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_suspended_organization_blocks_tenant_access_but_allows_platform_staff(
        self,
    ):
        """Suspended organization returns 403 to tenant users, but 200 to platform staff."""
        # Suspend organization
        PlatformOrganizationService.suspend_organization(
            organization_id=self.org.id,
            user=self.staff_user,
            reason="Non-payment",
        )
        self.org.refresh_from_db()
        self.assertEqual(self.org.status, OrganizationStatus.SUSPENDED)

        # 1. Tenant owner attempts access -> BLOCKED (403)
        self._auth(self.owner)
        tenant_resp = self.client.get(self.tenant_members_url)
        self.assertEqual(tenant_resp.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn("not accessible", str(tenant_resp.data))

        # 2. Platform staff queries organization on platform API -> ALLOWED (200)
        self._auth(self.staff_user)
        platform_resp = self.client.get(self.platform_org_detail_url)
        self.assertEqual(platform_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(platform_resp.data["status"], OrganizationStatus.SUSPENDED)

    def test_reactivation_restores_tenant_access(self):
        """Reactivating a suspended organization immediately restores tenant member access."""
        # Suspend
        PlatformOrganizationService.suspend_organization(
            organization_id=self.org.id,
            user=self.staff_user,
            reason="Temporary hold",
        )
        self._auth(self.owner)
        self.assertEqual(
            self.client.get(self.tenant_members_url).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Reactivate
        PlatformOrganizationService.reactivate_organization(
            organization_id=self.org.id,
            user=self.staff_user,
            reason="Resolved",
        )

        # Access restored
        self._auth(self.owner)
        restored_resp = self.client.get(self.tenant_members_url)
        self.assertEqual(restored_resp.status_code, status.HTTP_200_OK)
