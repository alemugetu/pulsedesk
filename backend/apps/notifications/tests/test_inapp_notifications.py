"""
Tests for In-App Notifications — Phase 05C

Validates:
- Notification center listing and ordering
- Category filtering (operational, billing, security, system)
- Text search filtering across title and message
- Unread count scoping (global vs per-organization)
- mark_all_read bulk update with read_at timestamp and organization scoping
- Realtime event publishing to user and organization channel groups
"""

from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from notifications.models import (
    Notification,
    NotificationSeverity,
    NotificationType,
)
from notifications.services import NotificationService
from organizations.models import Membership, Organization
from rest_framework_simplejwt.tokens import RefreshToken

User = get_user_model()


class InAppNotificationsApiTest(TestCase):
    """Test in-app notification endpoints, filtering, and bulk operations."""

    def setUp(self):
        self.client = APIClient()
        self.org1 = Organization.objects.create(name="Primary Corp", slug="primary-corp")
        self.org2 = Organization.objects.create(name="Secondary Corp", slug="secondary-corp")

        self.user = User.objects.create_user(
            email="inapp_user@example.com",
            password="testpass123",
        )
        self.other_user = User.objects.create_user(
            email="other_inapp_user@example.com",
            password="testpass123",
        )

        Membership.objects.create(organization=self.org1, user=self.user, status="ACTIVE")
        Membership.objects.create(organization=self.org2, user=self.user, status="ACTIVE")
        Membership.objects.create(organization=self.org1, user=self.other_user, status="ACTIVE")

        # Create notifications across categories
        # 1. Operational (org1)
        self.n_op1 = Notification.objects.create(
            organization=self.org1,
            recipient=self.user,
            notification_type=NotificationType.SLA_BREACH,
            title="SLA Breached: Critical Database Deadlock",
            message="Database query latency exceeded 30s threshold.",
            severity=NotificationSeverity.CRITICAL,
            is_read=False,
        )
        self.n_op2 = Notification.objects.create(
            organization=self.org1,
            recipient=self.user,
            notification_type=NotificationType.ESCALATION_TRIGGERED,
            title="Escalated: Auth service degraded",
            message="Incident escalated to tier 2 on-call engineers.",
            severity=NotificationSeverity.WARNING,
            is_read=True,
            read_at=timezone.now(),
        )

        # 2. Billing (org1)
        self.n_bill = Notification.objects.create(
            organization=self.org1,
            recipient=self.user,
            notification_type=NotificationType.PAYMENT_RECEIVED,
            title="Payment Received: ETB 5,000",
            message="Your payment for Professional plan has been verified.",
            severity=NotificationSeverity.INFO,
            is_read=False,
        )

        # 3. Security (org2)
        self.n_sec = Notification.objects.create(
            organization=self.org2,
            recipient=self.user,
            notification_type=NotificationType.SECURITY_ALERT,
            title="Security Alert: Password Changed",
            message="Your password was successfully updated from 192.168.1.1.",
            severity=NotificationSeverity.CRITICAL,
            is_read=False,
        )

        # 4. System Announcement (Platform-level: organization=None)
        self.n_sys = Notification.objects.create(
            organization=None,
            recipient=self.user,
            notification_type=NotificationType.SYSTEM_ANNOUNCEMENT,
            title="Scheduled Maintenance Notice",
            message="Maintenance window scheduled for Sunday at 02:00 UTC.",
            severity=NotificationSeverity.INFO,
            is_read=False,
        )

        # Notification for other_user (must NEVER leak)
        self.n_foreign = Notification.objects.create(
            organization=self.org1,
            recipient=self.other_user,
            notification_type=NotificationType.SLA_WARNING,
            title="Foreign user notification",
            message="Private message for another recipient.",
            severity=NotificationSeverity.WARNING,
            is_read=False,
        )

        # Authenticate client
        refresh = RefreshToken.for_user(self.user)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {refresh.access_token}")

    def test_list_notifications_enforces_user_isolation(self):
        """User only retrieves notifications belonging to their recipient ID."""
        response = self.client.get("/api/v1/notifications/")
        self.assertEqual(response.status_code, 200)

        results = (
            response.data if isinstance(response.data, list) else response.data.get("results", [])
        )
        notif_ids = [n["id"] for n in results]

        self.assertIn(str(self.n_op1.id), notif_ids)
        self.assertIn(str(self.n_op2.id), notif_ids)
        self.assertIn(str(self.n_bill.id), notif_ids)
        self.assertIn(str(self.n_sec.id), notif_ids)
        self.assertIn(str(self.n_sys.id), notif_ids)
        self.assertNotIn(str(self.n_foreign.id), notif_ids)

    def _get_results(self, response):
        """Helper to extract list results whether paginated or unpaginated."""
        if isinstance(response.data, dict) and "results" in response.data:
            return response.data["results"]
        return response.data

    def test_filter_notifications_by_category(self):
        """Category filter returns only matching notification types."""
        # Operational
        res_op = self.client.get("/api/v1/notifications/?category=operational")
        self.assertEqual(res_op.status_code, 200)
        items_op = self._get_results(res_op)
        types_op = {n["notification_type"] for n in items_op}
        self.assertEqual(
            types_op, {NotificationType.SLA_BREACH, NotificationType.ESCALATION_TRIGGERED}
        )

        # Billing
        res_bill = self.client.get("/api/v1/notifications/?category=billing")
        self.assertEqual(res_bill.status_code, 200)
        items_bill = self._get_results(res_bill)
        types_bill = {n["notification_type"] for n in items_bill}
        self.assertEqual(types_bill, {NotificationType.PAYMENT_RECEIVED})

        # Security
        res_sec = self.client.get("/api/v1/notifications/?category=security")
        self.assertEqual(res_sec.status_code, 200)
        items_sec = self._get_results(res_sec)
        types_sec = {n["notification_type"] for n in items_sec}
        self.assertEqual(types_sec, {NotificationType.SECURITY_ALERT})

        # System
        res_sys = self.client.get("/api/v1/notifications/?category=system")
        self.assertEqual(res_sys.status_code, 200)
        items_sys = self._get_results(res_sys)
        types_sys = {n["notification_type"] for n in items_sys}
        self.assertEqual(types_sys, {NotificationType.SYSTEM_ANNOUNCEMENT})

    def test_filter_notifications_by_search_text(self):
        """Search query filters across both title and message."""
        res = self.client.get("/api/v1/notifications/?search=Deadlock")
        self.assertEqual(res.status_code, 200)
        items = self._get_results(res)
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["id"], str(self.n_op1.id))

        res_msg = self.client.get("/api/v1/notifications/?search=Sunday")
        self.assertEqual(res_msg.status_code, 200)
        items_msg = self._get_results(res_msg)
        self.assertEqual(len(items_msg), 1)
        self.assertEqual(items_msg[0]["id"], str(self.n_sys.id))

    def test_unread_count_endpoint_global_and_organization_scoped(self):
        """unread_count correctly counts unread notifications globally and scoped by org."""
        # Global unread count (n_op1, n_bill, n_sec, n_sys = 4 unread)
        res_global = self.client.get("/api/v1/notifications/unread_count/")
        self.assertEqual(res_global.status_code, 200)
        self.assertEqual(res_global.data["unread_count"], 4)

        # Scoped to org1 (n_op1, n_bill = 2 unread)
        res_org1 = self.client.get(
            f"/api/v1/notifications/unread_count/?organization_id={self.org1.id}"
        )
        self.assertEqual(res_org1.status_code, 200)
        self.assertEqual(res_org1.data["unread_count"], 2)

        # Scoped to org2 (n_sec = 1 unread)
        res_org2 = self.client.get(
            f"/api/v1/notifications/unread_count/?organization_id={self.org2.id}"
        )
        self.assertEqual(res_org2.status_code, 200)
        self.assertEqual(res_org2.data["unread_count"], 1)

        # Scoped to platform level (n_sys = 1 unread)
        res_platform = self.client.get(
            "/api/v1/notifications/unread_count/?organization_id=platform"
        )
        self.assertEqual(res_platform.status_code, 200)
        self.assertEqual(res_platform.data["unread_count"], 1)

    def test_mark_all_read_sets_read_at_timestamp(self):
        """mark_all_read marks all unread notifications as read and records read_at."""
        res = self.client.post("/api/v1/notifications/mark_all_read/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["count"], 4)

        for n in [self.n_op1, self.n_bill, self.n_sec, self.n_sys]:
            n.refresh_from_db()
            self.assertTrue(n.is_read)
            self.assertIsNotNone(n.read_at)

        # Foreign user's notification remains unread
        self.n_foreign.refresh_from_db()
        self.assertFalse(self.n_foreign.is_read)

    def test_mark_all_read_scoped_by_organization(self):
        """mark_all_read can be scoped to a single organization."""
        res = self.client.post(
            "/api/v1/notifications/mark_all_read/",
            {"organization_id": str(self.org1.id)},
            format="json",
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["count"], 2)

        self.n_op1.refresh_from_db()
        self.n_bill.refresh_from_db()
        self.assertTrue(self.n_op1.is_read)
        self.assertTrue(self.n_bill.is_read)

        # org2 and platform notifications remain unread
        self.n_sec.refresh_from_db()
        self.n_sys.refresh_from_db()
        self.assertFalse(self.n_sec.is_read)
        self.assertFalse(self.n_sys.is_read)


class InAppRealtimeDeliveryTest(TestCase):
    """Test realtime event dispatching to user and organization channel groups."""

    def setUp(self):
        self.org = Organization.objects.create(name="Realtime Org", slug="realtime-org")
        self.user = User.objects.create_user(
            email="realtime_user@example.com",
            password="testpass123",
        )
        Membership.objects.create(organization=self.org, user=self.user, status="ACTIVE")
        self.service = NotificationService()

    @patch("realtime.services.RealtimeEventService._publish_event_sync")
    def test_create_notification_publishes_to_user_and_org_groups(self, mock_publish_sync):
        """When notification is created, realtime event is sent to user and org groups."""
        with self.captureOnCommitCallbacks(execute=True):
            notif = self.service.create_notification(
                organization=self.org,
                recipient=self.user,
                notification_type=NotificationType.SUBSCRIPTION_ACTIVATED,
                title="Subscription Active",
                message="Your plan is active.",
                severity=NotificationSeverity.INFO,
            )

        # RealtimeEventService._publish_event_sync should be called for user group and org group
        self.assertGreaterEqual(mock_publish_sync.call_count, 1)

        group_names = [call.args[0] for call in mock_publish_sync.call_args_list]
        self.assertIn(f"user_{self.user.id}", group_names)
        self.assertIn(f"operations_org_{self.org.id}", group_names)

        # Check payload envelope
        envelope = mock_publish_sync.call_args_list[0].args[1]
        self.assertEqual(envelope["event"], "notification.created")
        self.assertEqual(envelope["data"]["notification_id"], str(notif.id))
        self.assertEqual(
            envelope["data"]["notification_type"], NotificationType.SUBSCRIPTION_ACTIVATED
        )
        self.assertEqual(envelope["data"]["title"], "Subscription Active")
