"""Tests for platform selectors."""

from django.contrib.auth import get_user_model
from django.test import TestCase

from platform_admin.selectors import (
    get_platform_auth_context,
    is_platform_staff,
    is_platform_superuser,
)

User = get_user_model()


class PlatformSelectorsTest(TestCase):
    """Test suite for platform authority selectors."""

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

    def test_is_platform_staff(self):
        """Test is_platform_staff logic."""
        self.assertFalse(is_platform_staff(None))
        self.assertFalse(is_platform_staff(self.regular_user))
        self.assertTrue(is_platform_staff(self.staff_user))
        self.assertTrue(is_platform_staff(self.superuser))

        self.staff_user.is_active = False
        self.staff_user.save()
        self.assertFalse(is_platform_staff(self.staff_user))

    def test_is_platform_superuser(self):
        """Test is_platform_superuser logic."""
        self.assertFalse(is_platform_superuser(None))
        self.assertFalse(is_platform_superuser(self.regular_user))
        self.assertFalse(is_platform_superuser(self.staff_user))
        self.assertTrue(is_platform_superuser(self.superuser))

        self.superuser.is_active = False
        self.superuser.save()
        self.assertFalse(is_platform_superuser(self.superuser))

    def test_get_platform_auth_context(self):
        """Test clean context extraction."""
        ctx = get_platform_auth_context(self.staff_user)
        self.assertEqual(ctx["user_id"], str(self.staff_user.id))
        self.assertEqual(ctx["email"], "staff@example.com")
        self.assertTrue(ctx["is_staff"])
        self.assertFalse(ctx["is_superuser"])
        self.assertNotIn("password", ctx)
