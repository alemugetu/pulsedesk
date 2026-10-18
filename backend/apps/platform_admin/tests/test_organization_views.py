"""Tests for platform organization endpoints and permissions."""

from django.contrib.auth import get_user_model
from django.urls import reverse
from organizations.models import OrganizationStatus
from organizations.services import OrganizationService
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

User = get_user_model()


class PlatformOrganizationViewsTest(APITestCase):
    """Test suite for platform organization REST API endpoints."""

    def setUp(self):
        self.owner = User.objects.create_user(
            email="owner@example.com",
            password="Password123!",
            first_name="Org",
            last_name="Owner",
        )
        self.regular_user = User.objects.create_user(
            email="regular@example.com",
            password="Password123!",
        )
        self.org = OrganizationService.create_organization(self.owner, "Alpha Corp")

        self.staff_user = User.objects.create_user(
            email="platform.staff@example.com",
            password="Password123!",
            is_staff=True,
        )
        self.superuser = User.objects.create_superuser(
            email="platform.super@example.com",
            password="Password123!",
        )

        self.list_url = reverse("platform_admin:organization-list")
        self.metrics_url = reverse("platform_admin:organization-metrics")
        self.detail_url = reverse(
            "platform_admin:organization-detail",
            kwargs={"organization_id": self.org.id},
        )
        self.suspend_url = reverse(
            "platform_admin:organization-suspend",
            kwargs={"organization_id": self.org.id},
        )
        self.reactivate_url = reverse(
            "platform_admin:organization-reactivate",
            kwargs={"organization_id": self.org.id},
        )
        self.archive_url = reverse(
            "platform_admin:organization-archive",
            kwargs={"organization_id": self.org.id},
        )
        self.unarchive_url = reverse(
            "platform_admin:organization-unarchive",
            kwargs={"organization_id": self.org.id},
        )


    def _auth(self, user):
        refresh = RefreshToken.for_user(user)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {refresh.access_token}")

    def test_anonymous_requests_rejected_with_401(self):
        """Unauthenticated requests must return 401."""
        response = self.client.get(self.list_url)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_tenant_user_denied_access_with_403(self):
        """Regular tenant users must receive 403 on platform organization endpoints."""
        self._auth(self.regular_user)
        response = self.client.get(self.list_url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_tenant_owner_denied_access_with_403(self):
        """Organization Owners have tenant RBAC but zero platform authority (must receive 403)."""
        self._auth(self.owner)
        response = self.client.get(self.list_url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

        response = self.client.get(self.detail_url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

        response = self.client.post(self.suspend_url, {}, format="json")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_platform_staff_can_list_organizations(self):
        """Platform staff can query cross-tenant organization list."""
        self._auth(self.staff_user)
        response = self.client.get(self.list_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("results", response.data)
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["name"], "Alpha Corp")

    def test_platform_staff_can_view_metrics(self):
        """Platform staff can query organization metrics."""
        self._auth(self.staff_user)
        response = self.client.get(self.metrics_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["total"], 1)
        self.assertEqual(response.data["active"], 1)

    def test_platform_staff_can_view_detail(self):
        """Platform staff can view organization details."""
        self._auth(self.staff_user)
        response = self.client.get(self.detail_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["name"], "Alpha Corp")
        self.assertEqual(response.data["owner"]["email"], "owner@example.com")

    def test_platform_staff_can_suspend_and_reactivate(self):
        """Platform staff can execute lifecycle transitions."""
        self._auth(self.staff_user)

        # Suspend
        suspend_resp = self.client.post(
            self.suspend_url, {"reason": "Non-payment"}, format="json"
        )
        self.assertEqual(suspend_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(suspend_resp.data["status"], OrganizationStatus.SUSPENDED)

        # Reactivate
        reactivate_resp = self.client.post(
            self.reactivate_url, {"reason": "Payment received"}, format="json"
        )
        self.assertEqual(reactivate_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(reactivate_resp.data["status"], OrganizationStatus.ACTIVE)

    def test_platform_staff_can_archive(self):
        """Platform staff can archive an organization."""
        self._auth(self.staff_user)
        archive_resp = self.client.post(
            self.archive_url, {"reason": "Customer deleted"}, format="json"
        )
        self.assertEqual(archive_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(archive_resp.data["status"], OrganizationStatus.ARCHIVED)

    def test_platform_staff_can_unarchive(self):
        """Platform staff can unarchive a previously archived organization."""
        self._auth(self.staff_user)
        # First archive
        archive_resp = self.client.post(
            self.archive_url, {"reason": "Customer offboarded"}, format="json"
        )
        self.assertEqual(archive_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(archive_resp.data["status"], OrganizationStatus.ARCHIVED)

        # Unarchive
        unarchive_resp = self.client.post(
            self.unarchive_url, {"reason": "Customer re-subscribed"}, format="json"
        )
        self.assertEqual(unarchive_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(unarchive_resp.data["status"], OrganizationStatus.ACTIVE)

