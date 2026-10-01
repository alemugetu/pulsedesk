"""Tests for platform organization selectors."""

from django.contrib.auth import get_user_model
from django.test import TestCase
from organizations.models import OrganizationStatus
from organizations.services import OrganizationService
from platform_admin.selectors import (
    get_platform_organization_detail,
    get_platform_organization_metrics,
    get_platform_organization_owner,
    list_platform_organizations,
)
from rest_framework.exceptions import NotFound

User = get_user_model()


class PlatformOrganizationSelectorsTest(TestCase):
    """Test suite for platform organization selectors and queries."""

    def setUp(self):
        self.owner1 = User.objects.create_user(
            email="owner1@example.com",
            password="Password123!",
            first_name="Alpha",
            last_name="Owner",
        )
        self.owner2 = User.objects.create_user(
            email="owner2@example.com",
            password="Password123!",
            first_name="Beta",
            last_name="Owner",
        )

        self.org1 = OrganizationService.create_organization(self.owner1, "Alpha Tech")
        self.org2 = OrganizationService.create_organization(
            self.owner2, "Beta Solutions"
        )
        self.org3 = OrganizationService.create_organization(self.owner1, "Gamma Corp")
        self.org3.status = OrganizationStatus.SUSPENDED
        self.org3.save()

    def test_list_platform_organizations_returns_all(self):
        """Selector must return all organizations across tenants."""
        qs = list_platform_organizations()
        self.assertEqual(qs.count(), 3)

    def test_list_platform_organizations_search_name(self):
        """Selector must filter by organization name."""
        qs = list_platform_organizations(search="Alpha")
        self.assertEqual(qs.count(), 1)
        self.assertEqual(qs.first().name, "Alpha Tech")

    def test_list_platform_organizations_search_slug(self):
        """Selector must filter by organization slug."""
        qs = list_platform_organizations(search="beta-solutions")
        self.assertEqual(qs.count(), 1)
        self.assertEqual(qs.first().name, "Beta Solutions")

    def test_list_platform_organizations_filter_status(self):
        """Selector must filter by status."""
        active_qs = list_platform_organizations(status="ACTIVE")
        self.assertEqual(active_qs.count(), 2)

        suspended_qs = list_platform_organizations(status="SUSPENDED")
        self.assertEqual(suspended_qs.count(), 1)
        self.assertEqual(suspended_qs.first().name, "Gamma Corp")

    def test_get_platform_organization_owner(self):
        """Owner selector should return user summary with role organization-owner."""
        owner_data = get_platform_organization_owner(self.org1)
        self.assertIsNotNone(owner_data)
        self.assertEqual(owner_data["email"], "owner1@example.com")
        self.assertEqual(owner_data["full_name"], "Alpha Owner")

    def test_get_platform_organization_detail(self):
        """Detail selector must return detailed dictionary."""
        detail = get_platform_organization_detail(self.org1.id)
        self.assertEqual(detail["id"], str(self.org1.id))
        self.assertEqual(detail["name"], "Alpha Tech")
        self.assertEqual(detail["status"], OrganizationStatus.ACTIVE)
        self.assertIn("owner", detail)
        self.assertIn("members_count", detail)
        self.assertIn("incidents_count", detail)
        self.assertIn("recent_audit_logs", detail)

    def test_get_platform_organization_detail_not_found(self):
        """Non-existent UUID must raise NotFound."""
        import uuid

        with self.assertRaises(NotFound):
            get_platform_organization_detail(uuid.uuid4())

    def test_get_platform_organization_metrics(self):
        """Metrics selector must return accurate counts."""
        metrics = get_platform_organization_metrics()
        self.assertEqual(metrics["total"], 3)
        self.assertEqual(metrics["active"], 2)
        self.assertEqual(metrics["suspended"], 1)
        self.assertEqual(metrics["archived"], 0)
