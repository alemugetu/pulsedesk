"""
Phase 05E — Testing & Production Hardening Test Suite.

Rigorously verifies:
1. Multi-Tenant Isolation (data isolation, query scoping, bulk read scoping)
2. Platform Authorization & RBAC boundaries (staff permissions vs tenant roles)
3. Delivery Idempotency & Duplicate Prevention (unique constraints, safe retries)
4. End-to-End Resilience & Security Overrides (preference bypass, failure isolation)
5. Tenant vs Platform Broadcast Scope Guarantees
"""

from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from notifications.delivery import DeliveryDispatcher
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
from notifications.tasks import retry_failed_deliveries
from organizations.models import Membership, Organization

User = get_user_model()


class ProductionHardeningTests(TestCase):
    def setUp(self):
        self.client = APIClient()

        # Tenants
        self.org_alpha = Organization.objects.create(name="Alpha Corp", slug="alpha-corp")
        self.org_beta = Organization.objects.create(name="Beta LLC", slug="beta-llc")

        # Users
        self.user_alpha = User.objects.create_user(
            email="alice@alpha.test",
            password="StrongPassword123!",
            is_active=True,
            is_staff=False,
        )
        self.user_beta = User.objects.create_user(
            email="bob@beta.test",
            password="StrongPassword123!",
            is_active=True,
            is_staff=False,
        )
        self.platform_staff = User.objects.create_user(
            email="staff@pulsedesk.test",
            password="StrongPassword123!",
            is_active=True,
            is_staff=True,
        )

        # Memberships
        Membership.objects.create(
            organization=self.org_alpha, user=self.user_alpha, status="ACTIVE"
        )
        Membership.objects.create(organization=self.org_beta, user=self.user_beta, status="ACTIVE")

        # Alpha Notifications
        self.notif_alpha_1 = Notification.objects.create(
            organization=self.org_alpha,
            recipient=self.user_alpha,
            notification_type=NotificationType.SLA_WARNING,
            title="Alpha SLA Warning",
            message="Approaching response threshold.",
            severity=NotificationSeverity.WARNING,
            is_read=False,
        )
        self.notif_alpha_2 = Notification.objects.create(
            organization=self.org_alpha,
            recipient=self.user_alpha,
            notification_type=NotificationType.INCIDENT_ASSIGNED,
            title="Alpha Incident Assigned",
            message="Assigned to incident #101.",
            severity=NotificationSeverity.INFO,
            is_read=False,
        )

        # Beta Notifications
        self.notif_beta_1 = Notification.objects.create(
            organization=self.org_beta,
            recipient=self.user_beta,
            notification_type=NotificationType.SLA_BREACH,
            title="Beta SLA Breach",
            message="Resolution deadline exceeded.",
            severity=NotificationSeverity.CRITICAL,
            is_read=False,
        )

    # =========================================================================
    # 1. Multi-Tenant Isolation
    # =========================================================================

    def test_tenant_data_isolation_on_list(self):
        """User Alice can only list her notifications, never Bob's."""
        self.client.force_authenticate(user=self.user_alpha)
        response = self.client.get("/api/v1/notifications/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        titles = [item["title"] for item in response.data["results"]]
        self.assertIn("Alpha SLA Warning", titles)
        self.assertIn("Alpha Incident Assigned", titles)
        self.assertNotIn("Beta SLA Breach", titles)

    def test_tenant_cross_access_prevention_on_detail(self):
        """User Alice cannot retrieve, update, or delete Beta's notification."""
        self.client.force_authenticate(user=self.user_alpha)

        # Retrieve
        res_get = self.client.get(f"/api/v1/notifications/{self.notif_beta_1.id}/")
        self.assertEqual(res_get.status_code, status.HTTP_404_NOT_FOUND)

        # Mark Read
        res_patch = self.client.patch(f"/api/v1/notifications/{self.notif_beta_1.id}/mark_read/")
        self.assertEqual(res_patch.status_code, status.HTTP_404_NOT_FOUND)

        # Delete
        res_del = self.client.delete(f"/api/v1/notifications/{self.notif_beta_1.id}/")
        self.assertEqual(res_del.status_code, status.HTTP_404_NOT_FOUND)

    def test_mark_all_read_tenant_scoping(self):
        """Marking all read for Organization Alpha does not affect other organizations."""
        # Create an Org Beta notification for Alice as well (multi-org member scenario)
        Membership.objects.create(organization=self.org_beta, user=self.user_alpha, status="ACTIVE")
        notif_alpha_user_in_beta = Notification.objects.create(
            organization=self.org_beta,
            recipient=self.user_alpha,
            notification_type=NotificationType.WELCOME,
            title="Welcome to Beta",
            message="Org Beta membership active",
            is_read=False,
        )

        self.client.force_authenticate(user=self.user_alpha)

        # Mark all read ONLY for Alpha
        response = self.client.post(
            "/api/v1/notifications/mark_all_read/",
            {"organization_id": str(self.org_alpha.id)},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 2)

        # Alpha notifications are now read
        self.notif_alpha_1.refresh_from_db()
        self.notif_alpha_2.refresh_from_db()
        self.assertTrue(self.notif_alpha_1.is_read)
        self.assertIsNotNone(self.notif_alpha_1.read_at)
        self.assertTrue(self.notif_alpha_2.is_read)

        # Beta notification for Alice remains unread
        notif_alpha_user_in_beta.refresh_from_db()
        self.assertFalse(notif_alpha_user_in_beta.is_read)
        self.assertIsNone(notif_alpha_user_in_beta.read_at)

    def test_preferences_tenant_isolation(self):
        """Preferences for Org Alpha do not mutate or overwrite Org Beta."""
        pref_alpha, _ = NotificationPreference.get_or_create(self.org_alpha, self.user_alpha)
        pref_beta, _ = NotificationPreference.get_or_create(self.org_beta, self.user_alpha)

        self.client.force_authenticate(user=self.user_alpha)

        # Disable email for Org Alpha
        self.client.patch(
            "/api/v1/notifications/preferences/current/",
            {"organization_id": str(self.org_alpha.id), "email_enabled": False},
            format="json",
        )

        pref_alpha.refresh_from_db()
        pref_beta.refresh_from_db()
        self.assertFalse(pref_alpha.email_enabled)
        self.assertTrue(pref_beta.email_enabled)

    # =========================================================================
    # 2. Platform Authorization & RBAC Boundaries
    # =========================================================================

    def test_unauthenticated_requests_rejected(self):
        """Anonymous access is rejected across endpoints."""
        endpoints = [
            ("GET", "/api/v1/notifications/"),
            ("GET", "/api/v1/notifications/unread_count/"),
            ("GET", "/api/v1/notifications/preferences/current/"),
            ("GET", "/api/v1/platform/notifications/deliveries/"),
            ("GET", "/api/v1/platform/notifications/deliveries/metrics/"),
            ("POST", "/api/v1/platform/notifications/broadcast/"),
        ]
        for method, url in endpoints:
            if method == "GET":
                res = self.client.get(url)
            else:
                res = self.client.post(url, {}, format="json")
            self.assertEqual(
                res.status_code, status.HTTP_401_UNAUTHORIZED, f"Failed for {method} {url}"
            )

    def test_regular_user_cannot_access_platform_admin_endpoints(self):
        """Tenant users cannot access platform delivery controls."""
        self.client.force_authenticate(user=self.user_alpha)
        platform_endpoints = [
            ("GET", "/api/v1/platform/notifications/deliveries/"),
            ("GET", "/api/v1/platform/notifications/deliveries/metrics/"),
            ("POST", "/api/v1/platform/notifications/deliveries/retry/"),
            ("GET", "/api/v1/platform/notifications/templates/"),
            ("POST", "/api/v1/platform/notifications/templates/preview/"),
            ("POST", "/api/v1/platform/notifications/broadcast/"),
        ]
        for method, url in platform_endpoints:
            if method == "GET":
                res = self.client.get(url)
            else:
                res = self.client.post(url, {}, format="json")
            self.assertEqual(
                res.status_code, status.HTTP_403_FORBIDDEN, f"Failed for {method} {url}"
            )

    # =========================================================================
    # 3. Delivery Idempotency & Duplicate Prevention
    # =========================================================================

    def test_delivery_record_idempotency(self):
        """Dispatching delivery multiple times creates only one record per channel."""
        dispatcher = DeliveryDispatcher()

        # First delivery attempt
        with patch.object(dispatcher._adapters["EMAIL"], "deliver", return_value=True):
            results_1 = dispatcher.deliver(self.notif_alpha_1, ["EMAIL", "IN_APP"])
            self.assertTrue(results_1["EMAIL"])
            self.assertTrue(results_1["IN_APP"])

        self.assertEqual(
            NotificationDelivery.objects.filter(notification=self.notif_alpha_1).count(),
            2,
        )

        # Second delivery attempt with duplicate invocation
        with patch.object(dispatcher._adapters["EMAIL"], "deliver") as mock_email_deliver:
            results_2 = dispatcher.deliver(self.notif_alpha_1, ["EMAIL", "IN_APP"])
            self.assertTrue(results_2["EMAIL"])
            self.assertTrue(results_2["IN_APP"])
            # Email delivery should not be called again because it's already SENT
            mock_email_deliver.assert_not_called()

        # Count remains strictly 2
        self.assertEqual(
            NotificationDelivery.objects.filter(notification=self.notif_alpha_1).count(),
            2,
        )

    # =========================================================================
    # 4. End-to-End Resilience & Security Overrides
    # =========================================================================

    def test_security_alerts_override_disabled_preferences(self):
        """Security alerts and password resets are delivered even if user disabled all channels."""
        pref, _ = NotificationPreference.get_or_create(self.org_alpha, self.user_alpha)
        pref.email_enabled = False
        pref.in_app_enabled = False
        pref.save()

        service = NotificationService()

        with patch.object(service, "_enqueue_delivery") as mock_enqueue:
            # 1. Non-security notification: should have NO channels enabled
            with self.captureOnCommitCallbacks(execute=True):
                service.create_notification(
                    organization=self.org_alpha,
                    recipient=self.user_alpha,
                    notification_type=NotificationType.PAYMENT_RECEIVED,
                    title="Payment Received",
                    message="Invoice paid.",
                )
            mock_enqueue.assert_called_with(unittest_any(), [])

            # 2. Security Alert: should OVERRIDE and enable BOTH channels
            with self.captureOnCommitCallbacks(execute=True):
                service.create_notification(
                    organization=self.org_alpha,
                    recipient=self.user_alpha,
                    notification_type=NotificationType.SECURITY_ALERT,
                    title="Security Alert: Suspicious Login",
                    message="New IP detected.",
                )
            mock_enqueue.assert_called_with(unittest_any(), ["IN_APP", "EMAIL"])

    def test_email_failure_does_not_affect_in_app_notification(self):
        """When email channel fails, in-app notification remains fully intact and accessible."""
        dispatcher = DeliveryDispatcher()

        with patch.object(dispatcher._adapters["EMAIL"], "deliver", return_value=False):
            results = dispatcher.deliver(self.notif_alpha_1, ["EMAIL", "IN_APP"])
            self.assertFalse(results["EMAIL"])
            self.assertTrue(results["IN_APP"])

        email_del = NotificationDelivery.objects.get(
            notification=self.notif_alpha_1, channel="EMAIL"
        )
        in_app_del = NotificationDelivery.objects.get(
            notification=self.notif_alpha_1, channel="IN_APP"
        )

        self.assertEqual(email_del.status, DeliveryStatus.FAILED)
        self.assertEqual(in_app_del.status, DeliveryStatus.SENT)

        # Alice can still view and read her notification via API
        self.client.force_authenticate(user=self.user_alpha)
        res = self.client.get(f"/api/v1/notifications/{self.notif_alpha_1.id}/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertFalse(res.data["is_read"])

    def test_bounded_retry_mechanism(self):
        """Deliveries exceeding max retries (3) are not retried indefinitely."""
        deliv = NotificationDelivery.objects.create(
            notification=self.notif_alpha_1,
            channel=DeliveryChannel.EMAIL,
            status=DeliveryStatus.FAILED,
            retry_count=3,  # Already reached max
        )

        with patch("notifications.tasks.deliver_notification_task.delay") as mock_delay:
            retried = retry_failed_deliveries()
            self.assertEqual(retried, 0)
            mock_delay.assert_not_called()

        deliv.refresh_from_db()
        self.assertEqual(deliv.status, DeliveryStatus.FAILED)
        self.assertEqual(deliv.retry_count, 3)

    # =========================================================================
    # 5. Broadcast Tenant Scoping
    # =========================================================================

    def test_tenant_scoped_broadcast_never_leaks(self):
        """Organization-scoped broadcast only creates notifications for members of that organization."""
        self.client.force_authenticate(user=self.platform_staff)

        response = self.client.post(
            "/api/v1/platform/notifications/broadcast/",
            {
                "title": "Alpha Downtime Notice",
                "message": "Scheduled maintenance for Alpha only.",
                "severity": "WARNING",
                "organization_id": str(self.org_alpha.id),
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["recipients_count"], 1)

        # Alice (Alpha) received it
        self.assertTrue(
            Notification.objects.filter(
                organization=self.org_alpha,
                recipient=self.user_alpha,
                title="Alpha Downtime Notice",
            ).exists()
        )

        # Bob (Beta) did NOT receive it
        self.assertFalse(
            Notification.objects.filter(
                recipient=self.user_beta,
                title="Alpha Downtime Notice",
            ).exists()
        )


class unittest_any:
    """Helper to match any argument in mock assertion."""

    def __eq__(self, other):
        return True
