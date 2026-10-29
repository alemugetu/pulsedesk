"""
Tests for Platform Administration Notification Controls & Delivery Management (Phase 05D).
"""

from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from notifications.models import (
    DeliveryChannel,
    DeliveryStatus,
    Notification,
    NotificationDelivery,
    NotificationPreference,
    NotificationSeverity,
    NotificationType,
)
from organizations.models import Membership, Organization

User = get_user_model()


class PlatformNotificationAdminTests(TestCase):
    def setUp(self):
        self.client = APIClient()

        # Users
        self.staff_user = User.objects.create_user(
            email="staff.admin@pulsedesk.test",
            password="StrongPassword123!",
            is_staff=True,
            is_active=True,
        )
        self.regular_user = User.objects.create_user(
            email="regular.user@pulsedesk.test",
            password="StrongPassword123!",
            is_staff=False,
            is_active=True,
        )

        # Organization
        self.org = Organization.objects.create(
            name="Platform Test Org",
            slug="platform-test-org",
        )
        Membership.objects.create(
            organization=self.org,
            user=self.regular_user,
            status="ACTIVE",
        )

        # Create notifications and deliveries
        self.notif_1 = Notification.objects.create(
            recipient=self.regular_user,
            organization=self.org,
            notification_type=NotificationType.WELCOME,
            title="Welcome to PulseDesk",
            message="Your account is ready.",
            severity=NotificationSeverity.INFO,
        )
        self.delivery_email = NotificationDelivery.objects.create(
            notification=self.notif_1,
            channel=DeliveryChannel.EMAIL,
            status=DeliveryStatus.SENT,
        )
        self.delivery_inapp = NotificationDelivery.objects.create(
            notification=self.notif_1,
            channel=DeliveryChannel.IN_APP,
            status=DeliveryStatus.SENT,
        )

        self.notif_failed = Notification.objects.create(
            recipient=self.regular_user,
            organization=self.org,
            notification_type=NotificationType.PAYMENT_REJECTED,
            title="Payment Failed",
            message="Bank transfer could not be verified.",
            severity=NotificationSeverity.WARNING,
        )
        self.delivery_failed = NotificationDelivery.objects.create(
            notification=self.notif_failed,
            channel=DeliveryChannel.EMAIL,
            status=DeliveryStatus.FAILED,
            error_message="SMTP connection timeout",
        )

    def test_delivery_list_requires_platform_staff(self):
        # Regular user denied
        self.client.force_authenticate(user=self.regular_user)
        response = self.client.get("/api/v1/platform/notifications/deliveries/")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

        # Staff user allowed
        self.client.force_authenticate(user=self.staff_user)
        response = self.client.get("/api/v1/platform/notifications/deliveries/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 3)

    def test_delivery_list_filtering(self):
        self.client.force_authenticate(user=self.staff_user)

        # Filter by status FAILED
        response = self.client.get("/api/v1/platform/notifications/deliveries/?status=FAILED")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["id"], str(self.delivery_failed.id))

        # Filter by channel IN_APP
        response = self.client.get("/api/v1/platform/notifications/deliveries/?channel=IN_APP")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["id"], str(self.delivery_inapp.id))

        # Search by recipient email
        response = self.client.get("/api/v1/platform/notifications/deliveries/?search=regular.user")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 3)

    def test_delivery_metrics(self):
        self.client.force_authenticate(user=self.staff_user)
        response = self.client.get("/api/v1/platform/notifications/deliveries/metrics/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        self.assertEqual(response.data["total_deliveries"], 3)
        self.assertEqual(response.data["sent_count"], 2)
        self.assertEqual(response.data["failed_count"], 1)
        self.assertEqual(response.data["pending_count"], 0)
        self.assertAlmostEqual(response.data["success_rate_percent"], 66.67, places=1)
        self.assertEqual(response.data["email_total"], 2)
        self.assertEqual(response.data["in_app_total"], 1)

    @patch("notifications.platform_views.retry_single_delivery_task")
    def test_retry_single_delivery(self, mock_retry):
        mock_retry.return_value = True
        self.client.force_authenticate(user=self.staff_user)

        response = self.client.post(
            "/api/v1/platform/notifications/deliveries/retry/",
            {"delivery_id": str(self.delivery_failed.id)},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data["success"])
        mock_retry.assert_called_once_with(str(self.delivery_failed.id))

    @patch("notifications.platform_views.retry_failed_deliveries")
    def test_retry_all_failed_deliveries(self, mock_retry_all):
        mock_retry_all.return_value = 1
        self.client.force_authenticate(user=self.staff_user)

        response = self.client.post(
            "/api/v1/platform/notifications/deliveries/retry/",
            {},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["retried_count"], 1)
        mock_retry_all.assert_called_once()

    def test_template_list_catalog(self):
        self.client.force_authenticate(user=self.staff_user)
        response = self.client.get("/api/v1/platform/notifications/templates/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(len(response.data) >= 10)
        types = [t["notification_type"] for t in response.data]
        self.assertIn("WELCOME", types)
        self.assertIn("PAYMENT_RECEIVED", types)
        self.assertIn("SLA_BREACH", types)

    def test_template_preview(self):
        self.client.force_authenticate(user=self.staff_user)
        response = self.client.post(
            "/api/v1/platform/notifications/templates/preview/",
            {
                "notification_type": "WELCOME",
                "custom_context": {"name": "Test Engineer"},
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("Welcome to PulseDesk, Test Engineer!", response.data["subject"])
        self.assertTrue(len(response.data["html_content"]) > 0)
        self.assertTrue(len(response.data["text_content"]) > 0)

    @patch("notifications.services.NotificationService.notify")
    def test_template_test_send(self, mock_notify):
        mock_notify.return_value = self.notif_1
        self.client.force_authenticate(user=self.staff_user)

        response = self.client.post(
            "/api/v1/platform/notifications/templates/test-send/",
            {
                "notification_type": "SECURITY_ALERT",
                "target_email": self.staff_user.email,
                "channels": ["EMAIL", "IN_APP"],
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("notification_id", response.data)
        mock_notify.assert_called_once()

    @patch("notifications.services.NotificationService.notify")
    def test_platform_broadcast(self, mock_notify):
        mock_notify.return_value = self.notif_1
        self.client.force_authenticate(user=self.staff_user)

        response = self.client.post(
            "/api/v1/platform/notifications/broadcast/",
            {
                "title": "Scheduled Platform Upgrade",
                "message": "PulseDesk will undergo scheduled maintenance.",
                "severity": "WARNING",
                "send_email": True,
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["recipients_count"], 2)  # staff + regular
        self.assertEqual(mock_notify.call_count, 2)

    def test_user_current_preferences_endpoint(self):
        self.client.force_authenticate(user=self.regular_user)

        # GET current preferences for active org
        response = self.client.get(
            f"/api/v1/notifications/preferences/current/?organization_id={self.org.id}"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data["email_enabled"])
        self.assertTrue(response.data["in_app_enabled"])

        # PATCH current preferences to disable email
        response = self.client.patch(
            "/api/v1/notifications/preferences/current/",
            {
                "organization_id": str(self.org.id),
                "email_enabled": False,
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.data["email_enabled"])
        self.assertTrue(response.data["in_app_enabled"])

        # Verify persisted in database
        pref = NotificationPreference.objects.get(organization=self.org, user=self.regular_user)
        self.assertFalse(pref.email_enabled)
        self.assertTrue(pref.in_app_enabled)
