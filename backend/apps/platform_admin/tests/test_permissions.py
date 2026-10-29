"""Tests for platform permission classes."""

from django.contrib.auth import get_user_model
from django.test import RequestFactory, TestCase
from rest_framework.views import APIView

from organizations.services import OrganizationService
from platform_admin.permissions import IsPlatformStaff, IsPlatformSuperuser

User = get_user_model()


class PlatformPermissionsTest(TestCase):
    """Test suite for IsPlatformStaff and IsPlatformSuperuser permissions."""

    def setUp(self):
        self.factory = RequestFactory()
        self.view = APIView()
        self.staff_permission = IsPlatformStaff()
        self.superuser_permission = IsPlatformSuperuser()

        # Regular tenant user
        self.regular_user = User.objects.create_user(
            email="tenant.member@example.com",
            password="Password123!",
            first_name="Regular",
            last_name="Member",
        )

        # Platform staff (not superuser)
        self.staff_user = User.objects.create_user(
            email="platform.staff@example.com",
            password="Password123!",
            first_name="Staff",
            last_name="Admin",
            is_staff=True,
            is_superuser=False,
        )

        # Platform superuser
        self.superuser = User.objects.create_superuser(
            email="platform.super@example.com",
            password="Password123!",
            first_name="Super",
            last_name="Admin",
        )

        # Tenant organization owner (has no platform staff authority)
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

    def test_anonymous_user_denied_by_both(self):
        """Anonymous callers must be denied by both permission classes."""
        request = self.factory.get("/api/v1/platform/auth/status/")
        request.user = None

        self.assertFalse(self.staff_permission.has_permission(request, self.view))
        self.assertFalse(self.superuser_permission.has_permission(request, self.view))

    def test_regular_tenant_user_denied_by_both(self):
        """Regular tenant members must be denied by both platform permission classes."""
        request = self.factory.get("/api/v1/platform/auth/status/")
        request.user = self.regular_user

        self.assertFalse(self.staff_permission.has_permission(request, self.view))
        self.assertFalse(self.superuser_permission.has_permission(request, self.view))

    def test_tenant_owner_denied_by_both(self):
        """Organization Owner role must NOT grant platform staff or superuser authority."""
        request = self.factory.get("/api/v1/platform/auth/status/")
        request.user = self.owner_user

        self.assertFalse(self.staff_permission.has_permission(request, self.view))
        self.assertFalse(self.superuser_permission.has_permission(request, self.view))

    def test_inactive_staff_user_denied(self):
        """Inactive staff user must be denied."""
        self.staff_user.is_active = False
        self.staff_user.save(update_fields=["is_active"])

        request = self.factory.get("/api/v1/platform/auth/status/")
        request.user = self.staff_user

        self.assertFalse(self.staff_permission.has_permission(request, self.view))
        self.assertFalse(self.superuser_permission.has_permission(request, self.view))

    def test_platform_staff_allowed_by_staff_denied_by_superuser(self):
        """Platform staff is allowed by IsPlatformStaff, but denied by IsPlatformSuperuser."""
        request = self.factory.get("/api/v1/platform/auth/status/")
        request.user = self.staff_user

        self.assertTrue(self.staff_permission.has_permission(request, self.view))
        self.assertFalse(self.superuser_permission.has_permission(request, self.view))

    def test_platform_superuser_allowed_by_both(self):
        """Platform superuser is allowed by both IsPlatformStaff and IsPlatformSuperuser."""
        request = self.factory.get("/api/v1/platform/auth/status/")
        request.user = self.superuser

        self.assertTrue(self.staff_permission.has_permission(request, self.view))
        self.assertTrue(self.superuser_permission.has_permission(request, self.view))

    def test_dual_role_user_owner_and_staff(self):
        """A user who is both a tenant owner and platform staff has staff authority."""
        self.owner_user.is_staff = True
        self.owner_user.save(update_fields=["is_staff"])

        request = self.factory.get("/api/v1/platform/auth/status/")
        request.user = self.owner_user

        self.assertTrue(self.staff_permission.has_permission(request, self.view))
        self.assertFalse(self.superuser_permission.has_permission(request, self.view))
