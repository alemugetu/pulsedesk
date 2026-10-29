"""Tests for platform administrator services and anti-lockout safety constraints."""

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.exceptions import ValidationError

from platform_admin.constants import (
    ADMIN_LAST_SUPERUSER_ERROR_MSG,
    ADMIN_SELF_DEMOTION_ERROR_MSG,
)
from platform_admin.services import PlatformAdminService

User = get_user_model()


class PlatformAdministratorServiceTest(TestCase):
    """Test suite for administrator lifecycle operations and anti-lockout rules."""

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
            is_staff=True,
            is_superuser=False,
        )
        self.regular_user = User.objects.create_user(
            email="regular@example.com",
            password="Password123!",
            is_staff=False,
            is_superuser=False,
        )

    def test_create_new_administrator(self):
        """Provisioning a new administrator creates user with verified email and staff flag."""
        result = PlatformAdminService.create_or_promote_administrator(
            email="new.staff@example.com",
            first_name="New",
            last_name="Staff",
            is_superuser=False,
            operator_user=self.super1,
        )
        self.assertEqual(result["email"], "new.staff@example.com")
        self.assertTrue(result["is_staff"])
        self.assertFalse(result["is_superuser"])
        self.assertTrue(result["is_active"])

        user = User.objects.get(email="new.staff@example.com")
        self.assertIsNotNone(user.email_verified_at)

    def test_create_new_administrator_with_custom_password(self):
        """Provisioning with a custom password allows checking password."""
        PlatformAdminService.create_or_promote_administrator(
            email="custom.pass@example.com",
            password="MyCustomSecurePassword123!",
            first_name="Custom",
            last_name="Pass",
            is_superuser=False,
            operator_user=self.super1,
        )
        user = User.objects.get(email="custom.pass@example.com")
        self.assertTrue(user.check_password("MyCustomSecurePassword123!"))

    def test_promote_existing_tenant_user_to_admin(self):
        """Promoting an existing tenant user adds staff privileges."""
        result = PlatformAdminService.create_or_promote_administrator(
            email=self.regular_user.email,
            is_superuser=True,
            operator_user=self.super1,
        )
        self.assertTrue(result["is_staff"])
        self.assertTrue(result["is_superuser"])

        self.regular_user.refresh_from_db()
        self.assertTrue(self.regular_user.is_staff)
        self.assertTrue(self.regular_user.is_superuser)

    def test_update_staff_to_superuser(self):
        """Superuser can promote staff to superuser."""
        result = PlatformAdminService.update_administrator_role(
            target_user_id=self.staff1.id,
            is_superuser=True,
            operator_user=self.super1,
        )
        self.assertTrue(result["is_superuser"])
        self.assertTrue(result["is_staff"])

        self.staff1.refresh_from_db()
        self.assertTrue(self.staff1.is_superuser)

    def test_anti_lockout_self_demotion_prevented(self):
        """Superuser cannot demote their own account."""
        with self.assertRaises(ValidationError) as ctx:
            PlatformAdminService.update_administrator_role(
                target_user_id=self.super1.id,
                is_superuser=False,
                operator_user=self.super1,
            )
        self.assertIn(ADMIN_SELF_DEMOTION_ERROR_MSG, str(ctx.exception.detail))

    def test_anti_lockout_self_deactivation_prevented(self):
        """Superuser cannot deactivate their own account."""
        with self.assertRaises(ValidationError) as ctx:
            PlatformAdminService.deactivate_administrator(
                target_user_id=self.super1.id,
                operator_user=self.super1,
            )
        self.assertIn(ADMIN_SELF_DEMOTION_ERROR_MSG, str(ctx.exception.detail))

    def test_anti_lockout_last_superuser_cannot_be_demoted(self):
        """System prevents demoting the last active superuser."""
        # Deactivate super2 first
        self.super2.is_active = False
        self.super2.save()

        # Now super1 is the only active superuser in the system.
        # Even another staff user (if attempted) or admin cannot demote super1.
        other_operator = User.objects.create_superuser(
            email="temp.super@example.com",
            password="Password123!",
        )
        # Deactivate temp.super and super2 to make super1 sole active superuser
        other_operator.is_active = False
        other_operator.save()

        with self.assertRaises(ValidationError) as ctx:
            PlatformAdminService.update_administrator_role(
                target_user_id=self.super1.id,
                is_superuser=False,
                operator_user=self.super2,
            )
        self.assertIn(ADMIN_LAST_SUPERUSER_ERROR_MSG, str(ctx.exception.detail))

    def test_deactivate_administrator(self):
        """Superuser can deactivate a staff member."""
        result = PlatformAdminService.deactivate_administrator(
            target_user_id=self.staff1.id,
            operator_user=self.super1,
            reason="Role reassigned",
        )
        self.assertFalse(result["is_active"])
        self.assertFalse(result["is_staff"])

        self.staff1.refresh_from_db()
        self.assertFalse(self.staff1.is_active)
        self.assertFalse(self.staff1.is_staff)
