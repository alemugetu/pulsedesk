"""Tests for platform administrator selectors."""

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.exceptions import NotFound

from platform_admin.selectors import (
    get_platform_administrator_detail,
    get_platform_administrator_metrics,
    list_platform_administrators,
)

User = get_user_model()


class PlatformAdministratorSelectorsTest(TestCase):
    """Test suite for administrator selectors and roster queries."""

    def setUp(self):
        self.super1 = User.objects.create_superuser(
            email="super1@example.com",
            password="Password123!",
            first_name="Alpha",
            last_name="Super",
        )
        self.super2 = User.objects.create_superuser(
            email="super2@example.com",
            password="Password123!",
            first_name="Beta",
            last_name="Super",
        )
        self.staff1 = User.objects.create_user(
            email="staff1@example.com",
            password="Password123!",
            first_name="Charlie",
            last_name="Staff",
            is_staff=True,
            is_superuser=False,
        )
        self.inactive_staff = User.objects.create_user(
            email="inactive.staff@example.com",
            password="Password123!",
            first_name="Dan",
            last_name="Inactive",
            is_staff=True,
            is_superuser=False,
            is_active=False,
        )
        self.regular_user = User.objects.create_user(
            email="regular@example.com",
            password="Password123!",
            is_staff=False,
            is_superuser=False,
        )

    def test_list_platform_administrators_excludes_regular_users(self):
        """Selector must only include users with is_staff or is_superuser."""
        qs = list_platform_administrators()
        self.assertEqual(qs.count(), 4)
        emails = list(qs.values_list("email", flat=True))
        self.assertNotIn("regular@example.com", emails)

    def test_list_platform_administrators_search(self):
        """Selector must filter administrators by search term."""
        qs = list_platform_administrators(search="Alpha")
        self.assertEqual(qs.count(), 1)
        self.assertEqual(qs.first().email, "super1@example.com")

        qs = list_platform_administrators(search="staff1@example.com")
        self.assertEqual(qs.count(), 1)

    def test_list_platform_administrators_filter_role(self):
        """Selector must filter by superuser vs staff."""
        super_qs = list_platform_administrators(role="superuser")
        self.assertEqual(super_qs.count(), 2)

        staff_qs = list_platform_administrators(role="staff")
        self.assertEqual(staff_qs.count(), 2)

    def test_list_platform_administrators_filter_active(self):
        """Selector must filter by active status."""
        active_qs = list_platform_administrators(is_active=True)
        self.assertEqual(active_qs.count(), 3)

        inactive_qs = list_platform_administrators(is_active=False)
        self.assertEqual(inactive_qs.count(), 1)
        self.assertEqual(inactive_qs.first().email, "inactive.staff@example.com")

    def test_get_platform_administrator_detail(self):
        """Detail selector returns the administrator user."""
        admin = get_platform_administrator_detail(self.super1.id)
        self.assertEqual(admin.email, "super1@example.com")

    def test_get_platform_administrator_detail_rejects_regular_user(self):
        """Attempting to get detail of a non-admin user raises NotFound."""
        with self.assertRaises(NotFound):
            get_platform_administrator_detail(self.regular_user.id)

    def test_get_platform_administrator_metrics(self):
        """Metrics selector returns accurate administrator counts."""
        metrics = get_platform_administrator_metrics()
        self.assertEqual(metrics["total_admins"], 4)
        self.assertEqual(metrics["superusers"], 2)
        self.assertEqual(metrics["staff"], 2)
        self.assertEqual(metrics["active"], 3)
