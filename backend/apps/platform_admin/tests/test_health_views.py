"""Tests for platform health diagnostic endpoints (Phase 02A)."""

from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from rest_framework_simplejwt.tokens import RefreshToken

User = get_user_model()


class PlatformHealthViewsTest(APITestCase):
    """Test suite for /api/v1/platform/health/ endpoint security and contract."""

    def setUp(self):
        self.health_url = reverse("platform_admin:health")

        self.regular_user = User.objects.create_user(
            email="tenant.user@example.com",
            password="Password123!",
            first_name="Regular",
            last_name="User",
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
        """Unauthenticated requests must be rejected with 401 Unauthorized."""
        response = self.client.get(self.health_url)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_tenant_user_rejected_with_403(self):
        """Regular tenant users without platform staff authority must be rejected with 403."""
        self._authenticate(self.regular_user)
        response = self.client.get(self.health_url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_platform_staff_can_access_health_diagnostics(self):
        """Platform staff user can successfully retrieve infrastructure health diagnostics."""
        self._authenticate(self.staff_user)
        response = self.client.get(self.health_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        data = response.json()
        self.assertIn("status", data)
        self.assertIn(data["status"], ["healthy", "degraded", "unhealthy"])
        self.assertIn("checked_at", data)
        self.assertIn("duration_ms", data)
        self.assertIn("environment", data)

        # Validate system metadata
        system = data.get("system", {})
        self.assertIn("python_version", system)
        self.assertIn("django_version", system)
        self.assertIn("server_time", system)

        # Validate services dictionary
        services = data.get("services", {})
        for svc in ["database", "redis", "celery", "websockets", "storage"]:
            self.assertIn(svc, services)
            self.assertIn("status", services[svc])

        # Validate history
        self.assertIn("history", data)
        self.assertIsInstance(data["history"], list)

    def test_platform_superuser_can_access_health_diagnostics(self):
        """Platform superuser can successfully retrieve infrastructure health diagnostics."""
        self._authenticate(self.superuser)
        response = self.client.get(self.health_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("services", response.json())

    def test_zero_secrets_or_passwords_in_payload(self):
        """Ensure no sensitive passwords or tokens are leaked in any diagnostic response."""
        self._authenticate(self.staff_user)
        response = self.client.get(self.health_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        raw_content = response.content.decode("utf-8").lower()
        self.assertNotIn("password", raw_content)
        self.assertNotIn("secret", raw_content)
        self.assertNotIn("token", raw_content)
