"""Tests for platform security boundaries, lifecycle, and anti-escalation."""

from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from organizations.services import OrganizationService
from rest_framework_simplejwt.tokens import RefreshToken

User = get_user_model()


class PlatformSecurityTest(APITestCase):
    """Test suite for security boundaries between platform and tenant authorization."""

    def setUp(self):
        self.login_url = reverse("accounts:login")
        self.register_url = reverse("accounts:register")
        self.me_url = reverse("accounts:me")
        self.platform_status_url = reverse("platform_admin:auth-status")

    def test_superuser_creation_lifecycle_and_rest_login(self):
        """A Django-created superuser has email_verified_at set and can authenticate via REST API."""
        superuser = User.objects.create_superuser(
            email="admin.root@example.com",
            password="StrongPassword123!",
            first_name="Root",
            last_name="Super",
        )

        # Verified lifecycle
        self.assertIsNotNone(superuser.email_verified_at)
        self.assertTrue(superuser.is_verified)
        self.assertTrue(superuser.is_staff)
        self.assertTrue(superuser.is_superuser)

        # Authenticate via REST login
        response = self.client.post(
            self.login_url,
            {"email": "admin.root@example.com", "password": "StrongPassword123!"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)

        # Profile /me returns platform flags
        token = response.data["access"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        me_response = self.client.get(self.me_url)
        self.assertEqual(me_response.status_code, status.HTTP_200_OK)
        self.assertTrue(me_response.data["is_staff"])
        self.assertTrue(me_response.data["is_superuser"])
        self.assertEqual(me_response.data["email"], "admin.root@example.com")

    def test_regular_user_registration_requires_verification(self):
        """Regular user registration does not set email_verified_at and cannot log in unverified."""
        response = self.client.post(
            self.register_url,
            {
                "email": "normal.user@example.com",
                "password": "StrongPassword123!",
                "password_confirm": "StrongPassword123!",
                "first_name": "Normal",
                "last_name": "User",
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

        user = User.objects.get(email="normal.user@example.com")
        self.assertIsNone(user.email_verified_at)
        self.assertFalse(user.is_verified)
        self.assertFalse(user.is_staff)
        self.assertFalse(user.is_superuser)

        # Attempt login before email verification -> denied
        login_response = self.client.post(
            self.login_url,
            {"email": "normal.user@example.com", "password": "StrongPassword123!"},
            format="json",
        )
        self.assertEqual(login_response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertIn(
            "Please verify your email address before logging in.",
            str(login_response.data),
        )

    def test_regular_user_cannot_pass_is_staff_or_is_superuser_during_registration(
        self,
    ):
        """Attempting to inject is_staff or is_superuser in registration payload is ignored."""
        response = self.client.post(
            self.register_url,
            {
                "email": "hacker.wannabe@example.com",
                "password": "StrongPassword123!",
                "password_confirm": "StrongPassword123!",
                "first_name": "Hacker",
                "last_name": "Attempt",
                "is_staff": True,
                "is_superuser": True,
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

        user = User.objects.get(email="hacker.wannabe@example.com")
        self.assertFalse(user.is_staff)
        self.assertFalse(user.is_superuser)

    def test_multiple_superusers_supported(self):
        """Multiple Django superusers can exist independently as valid platform authorities."""
        su_a = User.objects.create_superuser(
            email="super.a@example.com",
            password="Password123!",
            first_name="Super",
            last_name="A",
        )
        su_b = User.objects.create_superuser(
            email="super.b@example.com",
            password="Password123!",
            first_name="Super",
            last_name="B",
        )

        self.assertTrue(su_a.is_superuser)
        self.assertTrue(su_b.is_superuser)
        self.assertNotEqual(su_a.id, su_b.id)

        # Both can log in and access platform endpoints
        resp_a = self.client.post(
            self.login_url,
            {"email": "super.a@example.com", "password": "Password123!"},
            format="json",
        )
        self.assertEqual(resp_a.status_code, status.HTTP_200_OK)

        resp_b = self.client.post(
            self.login_url,
            {"email": "super.b@example.com", "password": "Password123!"},
            format="json",
        )
        self.assertEqual(resp_b.status_code, status.HTTP_200_OK)

        # Verify A on platform endpoint
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {resp_a.data['access']}")
        plat_resp_a = self.client.get(self.platform_status_url)
        self.assertEqual(plat_resp_a.status_code, status.HTTP_200_OK)
        self.assertEqual(plat_resp_a.data["email"], "super.a@example.com")

        # Verify B on platform endpoint
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {resp_b.data['access']}")
        plat_resp_b = self.client.get(self.platform_status_url)
        self.assertEqual(plat_resp_b.status_code, status.HTTP_200_OK)
        self.assertEqual(plat_resp_b.data["email"], "super.b@example.com")

    def test_tenant_boundary_superusers_do_not_automatically_bypass_tenant_rbac(self):
        """
        Platform superusers do NOT implicitly bypass tenant membership requirements.
        Tenant-scoped endpoints return 404 to avoid tenant enumeration.
        """
        owner = User.objects.create_user(
            email="org.owner@example.com",
            password="Password123!",
        )
        org = OrganizationService.create_organization(
            owner,
            "Confidential Tenant",
        )

        superuser = User.objects.create_superuser(
            email="admin.external@example.com",
            password="Password123!",
        )

        # Authenticate as superuser
        refresh = RefreshToken.for_user(superuser)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {refresh.access_token}")

        # Superuser attempts to query tenant's members endpoint without membership
        tenant_members_url = reverse(
            "organizations:organization-members",
            kwargs={"organization_id": org.id},
        )
        response = self.client.get(tenant_members_url)
        # Expected: 404 (IsOrganizationMember blocks non-members to prevent tenant enumeration)
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_tenant_owner_cannot_escalate_to_platform_endpoint(self):
        """An organization owner cannot access platform endpoints."""
        owner = User.objects.create_user(
            email="chief.owner@example.com",
            password="Password123!",
        )
        OrganizationService.create_organization(
            owner,
            "Alpha Corp",
        )

        refresh = RefreshToken.for_user(owner)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {refresh.access_token}")

        response = self.client.get(self.platform_status_url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
