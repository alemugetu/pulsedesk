"""Tests for platform services."""

from django.contrib.auth import get_user_model
from django.test import TestCase

from platform_admin.exceptions import (
    PlatformPermissionDenied,
    PlatformSuperuserRequired,
)
from platform_admin.services import PlatformAuthService

User = get_user_model()


class PlatformServicesTest(TestCase):
    """Test suite for platform services."""

    def setUp(self):
        self.regular_user = User.objects.create_user(
            email="regular@example.com",
            password="Password123!",
        )
        self.staff_user = User.objects.create_user(
            email="staff@example.com",
            password="Password123!",
            is_staff=True,
            is_superuser=False,
        )
        self.superuser = User.objects.create_superuser(
            email="super@example.com",
            password="Password123!",
        )

    def test_verify_platform_staff_access_success(self):
        """Staff and superusers pass verify_platform_staff_access."""
        res_staff = PlatformAuthService.verify_platform_staff_access(self.staff_user)
        self.assertTrue(res_staff["is_staff"])
        self.assertFalse(res_staff["is_superuser"])

        res_super = PlatformAuthService.verify_platform_staff_access(self.superuser)
        self.assertTrue(res_super["is_staff"])
        self.assertTrue(res_super["is_superuser"])

    def test_verify_platform_staff_access_denied(self):
        """Regular users raise PlatformPermissionDenied."""
        with self.assertRaises(PlatformPermissionDenied):
            PlatformAuthService.verify_platform_staff_access(self.regular_user)

    def test_verify_platform_superuser_access_success(self):
        """Superuser passes verify_platform_superuser_access."""
        res = PlatformAuthService.verify_platform_superuser_access(self.superuser)
        self.assertTrue(res["is_superuser"])

    def test_verify_platform_superuser_access_denied_for_staff(self):
        """Platform staff raises PlatformSuperuserRequired."""
        with self.assertRaises(PlatformSuperuserRequired):
            PlatformAuthService.verify_platform_superuser_access(self.staff_user)

    def test_verify_platform_superuser_access_denied_for_regular(self):
        """Regular user raises PlatformSuperuserRequired."""
        with self.assertRaises(PlatformSuperuserRequired):
            PlatformAuthService.verify_platform_superuser_access(self.regular_user)
