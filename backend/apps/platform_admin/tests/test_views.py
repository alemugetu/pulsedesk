"""Tests for platform views and endpoints."""

from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from organizations.services import OrganizationService
from rest_framework_simplejwt.tokens import RefreshToken

User = get_user_model()


class PlatformViewsTest(APITestCase):
    """Test suite for platform authentication and authority endpoints."""

    def setUp(self):
        self.status_url = reverse("platform_admin:auth-status")
        self.superuser_check_url = reverse("platform_admin:superuser-check")

        self.regular_user = User.objects.create_user(
            email="tenant.member@example.com",
            password="Password123!",
            first_name="Regular",
            last_name="Member",
        )
        self.owner_user = User.objects.create_user(
            email="org.owner@example.com",
            password="Password123!",
            first_name="Org",
            last_name="Owner",
        )
        self.org = OrganizationService.create_organization(
            self.owner_user,
            "Acme Corp",
        )

        self.staff_user = User.objects.create_user(
            email="platform.staff@example.com",
            password="Password123!",
            first_name="Platform",
            last_name="Staff",
            is_staff=True,
            is_superuser=False,
        )

        self.superuser = User.objects.create_superuser(
            email="platform.super@example.com",
            password="Password123!",
            first_name="Platform",
            last_name="Superuser",
        )

    def _authenticate(self, user):
        refresh = RefreshToken.for_user(user)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {refresh.access_token}")

    def test_anonymous_request_rejected_with_401(self):
        """Unauthenticated requests must return 401."""
        response = self.client.get(self.status_url)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

        response_su = self.client.get(self.superuser_check_url)
        self.assertEqual(response_su.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_regular_tenant_user_rejected_with_403(self):
        """Authenticated tenant members must be denied with 403."""
        self._authenticate(self.regular_user)

        response = self.client.get(self.status_url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

        response_su = self.client.get(self.superuser_check_url)
        self.assertEqual(response_su.status_code, status.HTTP_403_FORBIDDEN)

    def test_tenant_owner_rejected_with_403(self):
        """Organization Owner without platform staff authority must receive 403."""
        self._authenticate(self.owner_user)

        response = self.client.get(self.status_url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

        response_su = self.client.get(self.superuser_check_url)
        self.assertEqual(response_su.status_code, status.HTTP_403_FORBIDDEN)

    def test_platform_staff_can_access_status_but_not_superuser_check(self):
        """Platform staff succeeds on auth-status (200) and fails on superuser-check (403)."""
        self._authenticate(self.staff_user)

        response = self.client.get(self.status_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["email"], "platform.staff@example.com")
        self.assertTrue(response.data["is_staff"])
        self.assertFalse(response.data["is_superuser"])

        response_su = self.client.get(self.superuser_check_url)
        self.assertEqual(response_su.status_code, status.HTTP_403_FORBIDDEN)

    def test_platform_superuser_can_access_both_endpoints(self):
        """Platform superuser succeeds on both endpoints with 200."""
        self._authenticate(self.superuser)

        response = self.client.get(self.status_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["email"], "platform.super@example.com")
        self.assertTrue(response.data["is_staff"])
        self.assertTrue(response.data["is_superuser"])

        response_su = self.client.get(self.superuser_check_url)
        self.assertEqual(response_su.status_code, status.HTTP_200_OK)
        self.assertEqual(response_su.data["email"], "platform.super@example.com")
        self.assertTrue(response_su.data["is_superuser"])
