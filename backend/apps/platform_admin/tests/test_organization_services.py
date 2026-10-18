"""Tests for platform organization services and lifecycle transitions."""

from audit_logs.models import AuditLog
from django.contrib.auth import get_user_model
from django.test import TestCase
from organizations.models import OrganizationStatus
from organizations.services import OrganizationService
from platform_admin.constants import (
    AUDIT_ACTION_ORG_ARCHIVED,
    AUDIT_ACTION_ORG_REACTIVATED,
    AUDIT_ACTION_ORG_SUSPENDED,
    AUDIT_ACTION_ORG_UNARCHIVED,
)

from platform_admin.services import PlatformOrganizationService
from rest_framework.exceptions import ValidationError

User = get_user_model()


class PlatformOrganizationServiceTest(TestCase):
    """Test suite for platform organization service lifecycle methods."""

    def setUp(self):
        self.owner = User.objects.create_user(
            email="owner@example.com",
            password="Password123!",
            first_name="Org",
            last_name="Owner",
        )
        self.staff_user = User.objects.create_user(
            email="staff@example.com",
            password="Password123!",
            is_staff=True,
        )
        self.org = OrganizationService.create_organization(self.owner, "Target Corp")

    def test_suspend_active_organization(self):
        """Suspending an active organization changes status and writes audit log."""
        result = PlatformOrganizationService.suspend_organization(
            organization_id=self.org.id,
            user=self.staff_user,
            reason="Violation of terms",
        )
        self.assertEqual(result["status"], OrganizationStatus.SUSPENDED)
        self.org.refresh_from_db()
        self.assertEqual(self.org.status, OrganizationStatus.SUSPENDED)

        # Verify audit log was recorded
        log = AuditLog.objects.filter(
            organization=self.org, action=AUDIT_ACTION_ORG_SUSPENDED
        ).first()
        self.assertIsNotNone(log)
        self.assertEqual(log.actor, self.staff_user)
        self.assertEqual(log.changes["status"]["new"], OrganizationStatus.SUSPENDED)
        self.assertEqual(log.changes["reason"], "Violation of terms")

    def test_cannot_suspend_already_suspended_organization(self):
        """Attempting to suspend an already suspended organization raises ValidationError."""
        self.org.status = OrganizationStatus.SUSPENDED
        self.org.save()

        with self.assertRaises(ValidationError) as ctx:
            PlatformOrganizationService.suspend_organization(
                organization_id=self.org.id,
                user=self.staff_user,
            )
        self.assertIn("already suspended", str(ctx.exception.detail))

    def test_reactivate_suspended_organization(self):
        """Reactivating a suspended organization changes status to ACTIVE."""
        self.org.status = OrganizationStatus.SUSPENDED
        self.org.save()

        result = PlatformOrganizationService.reactivate_organization(
            organization_id=self.org.id,
            user=self.staff_user,
            reason="Issue resolved",
        )
        self.assertEqual(result["status"], OrganizationStatus.ACTIVE)
        self.org.refresh_from_db()
        self.assertEqual(self.org.status, OrganizationStatus.ACTIVE)

        log = AuditLog.objects.filter(
            organization=self.org, action=AUDIT_ACTION_ORG_REACTIVATED
        ).first()
        self.assertIsNotNone(log)
        self.assertEqual(log.actor, self.staff_user)

    def test_cannot_reactivate_active_organization(self):
        """Only suspended organizations can be reactivated."""
        with self.assertRaises(ValidationError) as ctx:
            PlatformOrganizationService.reactivate_organization(
                organization_id=self.org.id,
                user=self.staff_user,
            )
        self.assertIn("Only suspended organizations", str(ctx.exception.detail))

    def test_archive_organization(self):
        """Archiving an organization transitions status to ARCHIVED."""
        result = PlatformOrganizationService.archive_organization(
            organization_id=self.org.id,
            user=self.staff_user,
            reason="Customer churn",
        )
        self.assertEqual(result["status"], OrganizationStatus.ARCHIVED)
        self.org.refresh_from_db()
        self.assertEqual(self.org.status, OrganizationStatus.ARCHIVED)

        log = AuditLog.objects.filter(
            organization=self.org, action=AUDIT_ACTION_ORG_ARCHIVED
        ).first()
        self.assertIsNotNone(log)
        self.assertEqual(log.actor, self.staff_user)

    def test_cannot_archive_already_archived_organization(self):
        """Archiving an already archived organization raises ValidationError."""
        self.org.status = OrganizationStatus.ARCHIVED
        self.org.save()

        with self.assertRaises(ValidationError):
            PlatformOrganizationService.archive_organization(
                organization_id=self.org.id,
                user=self.staff_user,
            )

    def test_unarchive_organization(self):
        """Unarchiving a previously archived organization restores status to ACTIVE."""
        # First archive
        self.org.status = OrganizationStatus.ARCHIVED
        self.org.save()

        result = PlatformOrganizationService.unarchive_organization(
            organization_id=self.org.id,
            user=self.staff_user,
            reason="Contract renewed",
        )
        self.assertEqual(result["status"], OrganizationStatus.ACTIVE)
        self.org.refresh_from_db()
        self.assertEqual(self.org.status, OrganizationStatus.ACTIVE)

        log = AuditLog.objects.filter(
            organization=self.org, action=AUDIT_ACTION_ORG_UNARCHIVED
        ).first()
        self.assertIsNotNone(log)
        self.assertEqual(log.actor, self.staff_user)
        self.assertEqual(log.changes["status"]["old"], OrganizationStatus.ARCHIVED)
        self.assertEqual(log.changes["status"]["new"], OrganizationStatus.ACTIVE)
        self.assertEqual(log.changes["reason"], "Contract renewed")

    def test_cannot_unarchive_non_archived_organization(self):
        """Unarchiving an active or suspended organization raises ValidationError."""
        self.assertEqual(self.org.status, OrganizationStatus.ACTIVE)
        with self.assertRaises(ValidationError) as ctx:
            PlatformOrganizationService.unarchive_organization(
                organization_id=self.org.id,
                user=self.staff_user,
            )
        self.assertIn("Only archived organizations", str(ctx.exception.detail))

