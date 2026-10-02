"""Tests for platform administrator endpoints and superuser authorization."""

from django.contrib.auth import get_user_model
from django.urls import reverse
from organizations.services import OrganizationService
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

User = get_user_model()


class PlatformAdministratorViewsTest(APITestCase):
    """Test suite for administrator REST API endpoints."""

    def setUp(self):
        self.super1 = User.objects.create_superuser(
            email="super1@example.com",
            password="Password123!",
            first_name="Super",
            last_name="One",
        )
        self.super2 = User.objects.create_superuser(
            email="super2@example.com",
            password="Password123!",
            first_name="Super",
            last_name="Two",
        )
        self.staff1 = User.objects.create_user(
            email="staff1@example.com",
            password="Password123!",
            first_name="Staff",
            last_name="User",
            is_staff=True,
            is_superuser=False,
        )
        self.owner = User.objects.create_user(
            email="owner@example.com",
            password="Password123!",
            first_name="Org",
            last_name="Owner",
        )
        self.org = OrganizationService.create_organization(self.owner, "Tenant Org")

        self.regular_user = User.objects.create_user(
            email="regular@example.com",
            password="Password123!",
        )

        self.list_url = reverse("platform_admin:administrator-list")
        self.metrics_url = reverse("platform_admin:administrator-metrics")
        self.detail_url = reverse(
            "platform_admin:administrator-detail", kwargs={"user_id": self.staff1.id}
        )

    def _auth(self, user):
        refresh = RefreshToken.for_user(user)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {refresh.access_token}")

    def test_anonymous_requests_rejected_with_401(self):
        """Unauthenticated requests must return 401."""
        response = self.client.get(self.list_url)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_tenant_user_denied_access_with_403(self):
        """Regular tenant users must receive 403 on administrator endpoints."""
        self._auth(self.regular_user)
        response = self.client.get(self.list_url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_tenant_owner_denied_access_with_403(self):
        """Organization Owners have zero platform authority and must receive 403."""
        self._auth(self.owner)
        response = self.client.get(self.list_url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_platform_staff_denied_access_with_403(self):
        """Non-superuser platform staff cannot manage administrators (must receive 403)."""
        self._auth(self.staff1)
        response = self.client.get(self.list_url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

        response = self.client.post(
            self.list_url,
            {"email": "newadmin@example.com", "is_superuser": False},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_platform_superuser_can_list_administrators(self):
        """Platform superuser can view administrator roster."""
        self._auth(self.super1)
        response = self.client.get(self.list_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("results", response.data)
        self.assertEqual(response.data["count"], 3)  # super1, super2, staff1

    def test_platform_superuser_can_provision_administrator(self):
        """Platform superuser can provision a new administrator."""
        self._auth(self.super1)
        payload = {
            "email": "ops.lead@example.com",
            "first_name": "Ops",
            "last_name": "Lead",
            "is_superuser": False,
        }
        response = self.client.post(self.list_url, payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["email"], "ops.lead@example.com")
        self.assertTrue(response.data["is_staff"])

    def test_platform_superuser_can_provision_administrator_with_password(self):
        """Platform superuser can provision a new administrator with a custom password."""
        self._auth(self.super1)
        payload = {
            "email": "password.admin@example.com",
            "password": "ValidAdminPassword123!",
            "first_name": "Pass",
            "last_name": "Admin",
            "is_superuser": True,
        }
        response = self.client.post(self.list_url, payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        new_user = User.objects.get(email="password.admin@example.com")
        self.assertTrue(new_user.check_password("ValidAdminPassword123!"))
        self.assertTrue(new_user.is_superuser)

    def test_platform_superuser_can_view_metrics(self):
        """Platform superuser can view administrator metrics."""
        self._auth(self.super1)
        response = self.client.get(self.metrics_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["total_admins"], 3)
        self.assertEqual(response.data["superusers"], 2)

    def test_platform_superuser_can_update_and_deactivate(self):
        """Platform superuser can update roles and deactivate an administrator."""
        self._auth(self.super1)

        # Update role to superuser
        patch_resp = self.client.patch(
            self.detail_url, {"is_superuser": True}, format="json"
        )
        self.assertEqual(patch_resp.status_code, status.HTTP_200_OK)
        self.assertTrue(patch_resp.data["is_superuser"])

        # Deactivate
        delete_resp = self.client.delete(self.detail_url)
        self.assertEqual(delete_resp.status_code, status.HTTP_200_OK)
        self.assertFalse(delete_resp.data["is_active"])
