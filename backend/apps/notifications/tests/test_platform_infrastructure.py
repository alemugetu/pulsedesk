"""
Unit and Integration Tests for Platform Notifications & Infrastructure — Phase 05A

Tests:
1. Notification Domain:
   - Platform-scoped notifications (organization=None)
   - Metadata JSONField payloads
   - Expanded NotificationType choices (welcome, security, billing, subscription, status changes)
   - NotificationPreference global vs organization scoping
   - Critical & security overrides in is_channel_enabled
2. Service Layer:
   - create_notification with optional organization
   - notify_platform_admins broadcasting
   - notify_organization_admins broadcasting
   - _determine_channels with security and critical overrides
3. Event Dispatcher:
   - dispatch_notification_event
   - send_welcome_notification
   - send_security_alert
   - send_password_reset_alert
   - send_subscription_notification
   - send_payment_outcome_notification
   - send_payment_review_alert
   - send_organization_status_notification
4. Delivery & Retry:
   - NotificationDelivery status transitions (PENDING, SENT, FAILED)
   - retry_single_delivery_task
   - retry_failed_deliveries batch task
5. API Serialization & Filtering:
   - Organization filter (specific org vs platform)
   - Metadata inclusion in list and detail responses
   - Preference views
"""

from unittest.mock import patch
import uuid

from accounts.models import User
from django.test import TestCase
from django.utils import timezone
from notifications.events import (
    NotificationEvent,
    dispatch_notification_event,
    send_organization_status_notification,
    send_password_reset_alert,
    send_payment_outcome_notification,
    send_payment_review_alert,
    send_security_alert,
    send_subscription_notification,
    send_welcome_notification,
)
from notifications.models import (
    DeliveryChannel,
    DeliveryStatus,
    Notification,
    NotificationDelivery,
    NotificationPreference,
    NotificationSeverity,
    NotificationType,
)
from notifications.services import NotificationService
from notifications.tasks import retry_failed_deliveries, retry_single_delivery_task
from organizations.models import Membership, Organization
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken


class PlatformNotificationDomainTest(TestCase):
    """Test platform-level notifications domain and models."""

    def setUp(self):
        self.org = Organization.objects.create(name="Acme Corp", slug="acme-corp")
        self.user = User.objects.create_user(
            email="tenant_user@example.com", password="password123"
        )
        self.admin_user = User.objects.create_user(
            email="platform_admin@example.com",
            password="password123",
            is_staff=True,
            is_superuser=True,
        )
        Membership.objects.create(organization=self.org, user=self.user, status="ACTIVE")

    def test_create_platform_level_notification(self):
        """Platform notifications can have organization=None."""
        notif = Notification.objects.create(
            organization=None,
            recipient=self.admin_user,
            notification_type=NotificationType.SYSTEM_ANNOUNCEMENT,
            title="System Maintenance",
            message="Scheduled maintenance in 2 hours.",
            severity=NotificationSeverity.INFO,
            metadata={"maintenance_window_minutes": 120},
        )
        self.assertIsNone(notif.organization)
        self.assertEqual(notif.recipient, self.admin_user)
        self.assertEqual(notif.metadata["maintenance_window_minutes"], 120)

    def test_expanded_notification_types_persisted(self):
        """Verify new notification type choices persist cleanly."""
        types_to_test = [
            NotificationType.WELCOME,
            NotificationType.USER_INVITATION,
            NotificationType.PASSWORD_RESET,
            NotificationType.SECURITY_ALERT,
            NotificationType.SUBSCRIPTION_ACTIVATED,
            NotificationType.SUBSCRIPTION_UPGRADED,
            NotificationType.PAYMENT_RECEIVED,
            NotificationType.PAYMENT_REJECTED,
            NotificationType.PAYMENT_REVIEW_REQUIRED,
            NotificationType.ORGANIZATION_STATUS_CHANGED,
            NotificationType.SYSTEM_ANNOUNCEMENT,
        ]
        for ntype in types_to_test:
            notif = Notification.objects.create(
                organization=self.org,
                recipient=self.user,
                notification_type=ntype,
                title=f"Test {ntype}",
                message=f"Testing {ntype}",
            )
            self.assertEqual(notif.notification_type, ntype)

    def test_global_and_organization_preferences(self):
        """Users can have a global preference and distinct organization preferences."""
        # Global preference
        global_pref, created1 = NotificationPreference.get_or_create(None, self.user)
        self.assertTrue(created1)
        self.assertIsNone(global_pref.organization)
        self.assertTrue(global_pref.email_enabled)

        # Organization preference
        org_pref, created2 = NotificationPreference.get_or_create(self.org, self.user)
        self.assertTrue(created2)
        self.assertEqual(org_pref.organization, self.org)

        # Mutate org preference
        org_pref.email_enabled = False
        org_pref.save()

        # Re-query
        refetched_org_pref, _ = NotificationPreference.get_or_create(self.org, self.user)
        self.assertFalse(refetched_org_pref.email_enabled)

        refetched_global_pref, _ = NotificationPreference.get_or_create(None, self.user)
        self.assertTrue(refetched_global_pref.email_enabled)

    def test_security_notifications_bypass_disabled_preferences(self):
        """Security alert and password reset always enable channels."""
        pref = NotificationPreference.objects.create(
            organization=None,
            user=self.user,
            email_enabled=False,
            in_app_enabled=False,
        )
        self.assertTrue(pref.is_channel_enabled("EMAIL", NotificationType.SECURITY_ALERT))
        self.assertTrue(pref.is_channel_enabled("IN_APP", NotificationType.PASSWORD_RESET))
        self.assertFalse(pref.is_channel_enabled("EMAIL", NotificationType.WELCOME))


class PlatformNotificationServiceTest(TestCase):
    """Test NotificationService extensions."""

    def setUp(self):
        self.org = Organization.objects.create(name="Beta Corp", slug="beta-corp")
        self.user = User.objects.create_user(
            email="beta_user@example.com", password="password123"
        )
        self.staff1 = User.objects.create_user(
            email="staff1@example.com", password="password123", is_staff=True
        )
        self.staff2 = User.objects.create_user(
            email="staff2@example.com", password="password123", is_superuser=True
        )
        Membership.objects.create(organization=self.org, user=self.user, status="ACTIVE")
        self.service = NotificationService()

    @patch("notifications.tasks.deliver_notification_task.delay")
    def test_notify_platform_admins(self, mock_delay):
        """Verify broadcast to platform staff and superusers."""
        notifs = self.service.notify_platform_admins(
            notification_type=NotificationType.PAYMENT_REVIEW_REQUIRED,
            title="Manual Payment Submitted",
            message="Please review transaction TX-123.",
            severity=NotificationSeverity.WARNING,
            metadata={"tx_ref": "TX-123"},
        )
        self.assertEqual(len(notifs), 2)
        recipients = {n.recipient.email for n in notifs}
        self.assertIn("staff1@example.com", recipients)
        self.assertIn("staff2@example.com", recipients)
        for n in notifs:
            self.assertIsNone(n.organization)
            self.assertEqual(n.metadata["tx_ref"], "TX-123")

    @patch("notifications.tasks.deliver_notification_task.delay")
    def test_notify_organization_admins(self, mock_delay):
        """Verify broadcast to organization administrators."""
        admin_member = User.objects.create_user(email="org_admin@example.com", password="password123")
        Membership.objects.create(organization=self.org, user=admin_member, status="ACTIVE")

        notifs = self.service.notify_organization_admins(
            organization=self.org,
            notification_type=NotificationType.SUBSCRIPTION_ACTIVATED,
            title="Subscription Activated",
            message="Your Starter plan is now active.",
            metadata={"plan": "Starter"},
        )
        self.assertGreaterEqual(len(notifs), 1)
        for n in notifs:
            self.assertEqual(n.organization, self.org)

    def test_security_alert_channels_determined(self):
        """Security alert determines both email and in_app channels even when disabled."""
        pref = NotificationPreference.objects.create(
            organization=self.org,
            user=self.user,
            email_enabled=False,
            in_app_enabled=False,
        )
        channels = self.service._determine_channels(
            pref,
            NotificationType.SECURITY_ALERT,
            NotificationSeverity.CRITICAL,
            force_delivery=False,
        )
        self.assertIn("EMAIL", channels)
        self.assertIn("IN_APP", channels)


class PlatformNotificationEventsTest(TestCase):
    """Test high-level notification event triggers."""

    def setUp(self):
        self.org = Organization.objects.create(name="Gamma Corp", slug="gamma-corp")
        self.user = User.objects.create_user(
            email="gamma_user@example.com", password="password123"
        )
        self.admin = User.objects.create_user(
            email="platform_boss@example.com", password="password123", is_superuser=True
        )
        Membership.objects.create(organization=self.org, user=self.user, status="ACTIVE")

    @patch("notifications.tasks.deliver_notification_task.delay")
    def test_send_welcome_notification(self, mock_delay):
        notif = send_welcome_notification(self.user, self.org)
        self.assertEqual(notif.notification_type, NotificationType.WELCOME)
        self.assertIn("Welcome", notif.title)
        self.assertEqual(notif.recipient, self.user)

    @patch("notifications.tasks.deliver_notification_task.delay")
    def test_send_security_alert(self, mock_delay):
        notif = send_security_alert(self.user, action="Password Changed", ip_address="192.168.1.1")
        self.assertEqual(notif.notification_type, NotificationType.SECURITY_ALERT)
        self.assertEqual(notif.severity, NotificationSeverity.CRITICAL)
        self.assertEqual(notif.metadata["ip_address"], "192.168.1.1")

    @patch("notifications.tasks.deliver_notification_task.delay")
    def test_send_password_reset_alert(self, mock_delay):
        notif = send_password_reset_alert(self.user, ip_address="10.0.0.5")
        self.assertEqual(notif.notification_type, NotificationType.PASSWORD_RESET)
        self.assertEqual(notif.severity, NotificationSeverity.CRITICAL)

    @patch("notifications.tasks.deliver_notification_task.delay")
    def test_send_payment_outcome_notification_settled(self, mock_delay):
        notif = send_payment_outcome_notification(
            organization=self.org,
            recipient=self.user,
            transaction_ref="TX-CONFIRMED-99",
            status="SETTLED",
            amount="5000.00",
            currency="ETB",
        )
        self.assertEqual(notif.notification_type, NotificationType.PAYMENT_RECEIVED)
        self.assertIn("5000.00", notif.title)
        self.assertEqual(notif.metadata["transaction_ref"], "TX-CONFIRMED-99")

    @patch("notifications.tasks.deliver_notification_task.delay")
    def test_send_payment_outcome_notification_rejected(self, mock_delay):
        notif = send_payment_outcome_notification(
            organization=self.org,
            recipient=self.user,
            transaction_ref="TX-REJECT-99",
            status="REJECTED",
            amount="5000.00",
            currency="ETB",
            rejection_reason="Invalid deposit slip",
        )
        self.assertEqual(notif.notification_type, NotificationType.PAYMENT_REJECTED)
        self.assertEqual(notif.severity, NotificationSeverity.WARNING)
        self.assertIn("Invalid deposit slip", notif.message)

    @patch("notifications.tasks.deliver_notification_task.delay")
    def test_send_payment_review_alert(self, mock_delay):
        notifs = send_payment_review_alert(
            organization=self.org,
            transaction_ref="TX-REVIEW-101",
            amount="12000.00",
            currency="ETB",
            channel="CBE Bank",
        )
        self.assertGreaterEqual(len(notifs), 1)
        self.assertEqual(notifs[0].notification_type, NotificationType.PAYMENT_REVIEW_REQUIRED)
        self.assertEqual(notifs[0].metadata["channel"], "CBE Bank")

    @patch("notifications.tasks.deliver_notification_task.delay")
    def test_send_organization_status_notification(self, mock_delay):
        notifs = send_organization_status_notification(
            organization=self.org,
            new_status="SUSPENDED",
            reason="Subscription past due",
        )
        self.assertGreaterEqual(len(notifs), 1)
        self.assertEqual(notifs[0].notification_type, NotificationType.ORGANIZATION_STATUS_CHANGED)
        self.assertEqual(notifs[0].severity, NotificationSeverity.WARNING)


class PlatformNotificationDeliveryAndRetryTest(TestCase):
    """Test delivery records and retry mechanisms."""

    def setUp(self):
        self.org = Organization.objects.create(name="Delta Corp", slug="delta-corp")
        self.user = User.objects.create_user(
            email="delta_user@example.com", password="password123"
        )
        Membership.objects.create(organization=self.org, user=self.user, status="ACTIVE")
        self.notif = Notification.objects.create(
            organization=self.org,
            recipient=self.user,
            notification_type=NotificationType.SYSTEM_ANNOUNCEMENT,
            title="Announcement",
            message="Content",
        )

    def test_delivery_status_transitions(self):
        """Delivery status transitions from PENDING to SENT or FAILED."""
        delivery = NotificationDelivery.objects.create(
            notification=self.notif,
            channel=DeliveryChannel.IN_APP,
            status=DeliveryStatus.PENDING,
        )
        self.assertEqual(delivery.status, DeliveryStatus.PENDING)

        delivery.mark_as_sent()
        delivery.refresh_from_db()
        self.assertEqual(delivery.status, DeliveryStatus.SENT)
        self.assertIsNotNone(delivery.delivered_at)

        delivery.mark_as_failed("SMTP Connection Timeout")
        delivery.refresh_from_db()
        self.assertEqual(delivery.status, DeliveryStatus.FAILED)
        self.assertEqual(delivery.error_message, "SMTP Connection Timeout")

    @patch("notifications.delivery.DeliveryDispatcher.deliver_single")
    def test_retry_single_delivery_task(self, mock_deliver):
        mock_deliver.return_value = True
        delivery = NotificationDelivery.objects.create(
            notification=self.notif,
            channel=DeliveryChannel.EMAIL,
            status=DeliveryStatus.FAILED,
            error_message="Temporary SMTP failure",
            retry_count=1,
        )

        success = retry_single_delivery_task(str(delivery.id))
        self.assertTrue(success)
        delivery.refresh_from_db()
        self.assertEqual(delivery.retry_count, 2)

    @patch("notifications.tasks.deliver_notification_task.delay")
    def test_retry_failed_deliveries_periodic_task(self, mock_delay):
        """retry_failed_deliveries finds failed deliveries and enqueues retry."""
        d1 = NotificationDelivery.objects.create(
            notification=self.notif,
            channel=DeliveryChannel.EMAIL,
            status=DeliveryStatus.FAILED,
            retry_count=0,
        )
        d2_exceeded = NotificationDelivery.objects.create(
            notification=self.notif,
            channel=DeliveryChannel.IN_APP,
            status=DeliveryStatus.FAILED,
            retry_count=3,
        )

        retried_count = retry_failed_deliveries()
        self.assertEqual(retried_count, 1)

        d1.refresh_from_db()
        self.assertEqual(d1.retry_count, 1)
        self.assertEqual(d1.status, DeliveryStatus.PENDING)

        d2_exceeded.refresh_from_db()
        self.assertEqual(d2_exceeded.retry_count, 3)
        self.assertEqual(d2_exceeded.status, DeliveryStatus.FAILED)


class PlatformNotificationAPITest(TestCase):
    """Test API filtering by organization and metadata response."""

    def setUp(self):
        self.client = APIClient()
        self.org1 = Organization.objects.create(name="Org One", slug="org-one")
        self.org2 = Organization.objects.create(name="Org Two", slug="org-two")
        self.user = User.objects.create_user(
            email="api_user@example.com", password="password123"
        )
        self.user.email_verified_at = timezone.now()
        self.user.save()
        Membership.objects.create(organization=self.org1, user=self.user, status="ACTIVE")
        Membership.objects.create(organization=self.org2, user=self.user, status="ACTIVE")

        refresh = RefreshToken.for_user(self.user)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {refresh.access_token}")

        # Org1 notification
        self.n_org1 = Notification.objects.create(
            organization=self.org1,
            recipient=self.user,
            notification_type=NotificationType.PAYMENT_RECEIVED,
            title="Org 1 Payment",
            message="Msg",
            metadata={"invoice": "INV-001"},
        )
        # Platform notification (org=None)
        self.n_platform = Notification.objects.create(
            organization=None,
            recipient=self.user,
            notification_type=NotificationType.SYSTEM_ANNOUNCEMENT,
            title="Global Update",
            message="Platform will update tonight.",
            metadata={"version": "2.0"},
        )

    def test_filter_by_specific_organization(self):
        response = self.client.get(f"/api/v1/notifications/?organization_id={self.org1.id}")
        self.assertEqual(response.status_code, 200)
        results = response.data["results"]
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["id"], str(self.n_org1.id))
        self.assertEqual(results[0]["metadata"]["invoice"], "INV-001")
        self.assertEqual(results[0]["organization_name"], "Org One")

    def test_filter_by_platform_organization(self):
        response = self.client.get("/api/v1/notifications/?organization_id=platform")
        self.assertEqual(response.status_code, 200)
        results = response.data["results"]
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["id"], str(self.n_platform.id))
        self.assertEqual(results[0]["metadata"]["version"], "2.0")
        self.assertIsNone(results[0]["organization_name"])

    def test_notification_preference_crud(self):
        pref = NotificationPreference.objects.create(
            organization=self.org1,
            user=self.user,
            email_enabled=True,
            in_app_enabled=True,
        )
        response = self.client.get(f"/api/v1/notifications/preferences/{pref.id}/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["organization_name"], "Org One")

        update_res = self.client.patch(
            f"/api/v1/notifications/preferences/{pref.id}/",
            {"email_enabled": False},
            format="json",
        )
        self.assertEqual(update_res.status_code, 200)
        pref.refresh_from_db()
        self.assertFalse(pref.email_enabled)
