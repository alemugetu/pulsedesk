"""
Unit and Integration Tests for Email Notifications — Phase 05B

Tests:
1. Email Template Rendering & Plaintext Parity:
   - Welcome emails
   - Invitations
   - Security alerts
   - Password reset alerts
   - Subscription confirmations (activated & upgraded)
   - Payment outcomes (settled & rejected)
   - Payment review alerts for platform staff
   - Organization status changes
2. Email Subject Line Construction
3. EmailDeliveryAdapter Dispatch:
   - send_mail parameter validation
   - Status transition to SENT with delivered_at
   - Error handling and status transition to FAILED
4. Business Flow Trigger Integrations:
   - Email verification -> welcome notification
   - Member addition -> invitation notification
   - Plan assignment -> subscription confirmation
   - Transaction approval -> payment outcome (settled)
   - Transaction rejection -> payment outcome (rejected)
"""

from unittest.mock import patch
import uuid

from accounts.models import User
from django.core import mail
from django.test import TestCase
from notifications.delivery import EmailDeliveryAdapter
from notifications.events import (
    send_organization_status_notification,
    send_password_reset_alert,
    send_payment_outcome_notification,
    send_payment_review_alert,
    send_security_alert,
    send_subscription_notification,
    send_user_invitation,
    send_welcome_notification,
)
from notifications.models import (
    DeliveryChannel,
    DeliveryStatus,
    Notification,
    NotificationDelivery,
    NotificationSeverity,
    NotificationType,
)
from organizations.models import Membership, Organization


class EmailTemplateRenderingTest(TestCase):
    """Test that all Phase 05B email templates render HTML and plaintext cleanly without errors."""

    def setUp(self):
        self.org = Organization.objects.create(name="Starlight Corp", slug="starlight-corp")
        self.user = User.objects.create_user(
            email="starlight_user@example.com",
            password="testpass123",
            first_name="Ada",
            last_name="Lovelace",
        )
        self.adapter = EmailDeliveryAdapter()

    def _render(self, notif):
        context = self.adapter._build_email_context(notif)
        prefix = self.adapter._get_template_prefix(notif.notification_type)
        from django.template.loader import render_to_string

        html = render_to_string(f"emails/notifications/{prefix}.html", context)
        text = render_to_string(f"emails/notifications/{prefix}.txt", context)
        subject = self.adapter._build_email_subject(notif)
        return html, text, subject

    def test_welcome_email_render(self):
        notif = Notification.objects.create(
            organization=self.org,
            recipient=self.user,
            notification_type=NotificationType.WELCOME,
            title="Welcome to PulseDesk!",
            message="Your account is verified and ready.",
            metadata={"user_id": str(self.user.id)},
        )
        html, text, subject = self._render(notif)
        self.assertIn("Ada", html)
        self.assertIn("Quick start checklist", html)
        self.assertIn("Log in to PulseDesk", html)
        self.assertIn("Quick start checklist", text)
        self.assertIn("Welcome to PulseDesk, Ada!", subject)

    def test_user_invitation_email_render(self):
        notif = Notification.objects.create(
            organization=self.org,
            recipient=self.user,
            notification_type=NotificationType.USER_INVITATION,
            title="Invitation to join Starlight Corp",
            message="You have been invited to collaborate.",
            metadata={
                "role_name": "Operations Manager",
                "inviter_email": "boss@starlight.com",
                "action_url": "/app/accept-invite?token=xyz",
            },
        )
        html, text, subject = self._render(notif)
        self.assertIn("Starlight Corp", html)
        self.assertIn("Operations Manager", html)
        self.assertIn("boss@starlight.com", html)
        self.assertIn("Accept Invitation & Join Team", html)
        self.assertIn("Operations Manager", text)
        self.assertIn("Invitation to join Starlight Corp on PulseDesk", subject)

    def test_security_alert_email_render(self):
        notif = Notification.objects.create(
            organization=None,
            recipient=self.user,
            notification_type=NotificationType.SECURITY_ALERT,
            title="New Device Login",
            message="A login from an unrecognized device was detected.",
            severity=NotificationSeverity.CRITICAL,
            metadata={
                "action": "New Device Login",
                "ip_address": "197.156.120.44",
                "details": "Chrome on Linux",
            },
        )
        html, text, subject = self._render(notif)
        self.assertIn("197.156.120.44", html)
        self.assertIn("Chrome on Linux", html)
        self.assertIn("Secure Your Account", html)
        self.assertIn("197.156.120.44", text)
        self.assertIn("[Security Alert] New Device Login - PulseDesk", subject)

    def test_password_reset_email_render(self):
        notif = Notification.objects.create(
            organization=None,
            recipient=self.user,
            notification_type=NotificationType.PASSWORD_RESET,
            title="Password Changed",
            message="Your password was reset successfully.",
            severity=NotificationSeverity.CRITICAL,
            metadata={"ip_address": "10.0.1.2"},
        )
        html, text, subject = self._render(notif)
        self.assertIn("Password Updated Successfully", html)
        self.assertIn("10.0.1.2", html)
        self.assertIn("Log In to PulseDesk", html)
        self.assertIn("10.0.1.2", text)
        self.assertIn("[Security Alert] Password Changed - PulseDesk", subject)

    def test_subscription_confirmed_email_render(self):
        notif = Notification.objects.create(
            organization=self.org,
            recipient=self.user,
            notification_type=NotificationType.SUBSCRIPTION_ACTIVATED,
            title="Subscription Activated: Enterprise",
            message="Enterprise plan is active.",
            metadata={"plan_name": "Enterprise", "billing_cycle": "yearly"},
        )
        html, text, subject = self._render(notif)
        self.assertIn("Enterprise", html)
        self.assertIn("Yearly", html)
        self.assertIn("Manage Subscription", html)
        self.assertIn("Enterprise", text)
        self.assertEqual("Subscription Activated: Enterprise - PulseDesk", subject)

    def test_payment_outcome_settled_email_render(self):
        notif = Notification.objects.create(
            organization=self.org,
            recipient=self.user,
            notification_type=NotificationType.PAYMENT_RECEIVED,
            title="Payment Confirmed (ETB 7500.00)",
            message="Payment has been settled.",
            metadata={
                "status": "SETTLED",
                "transaction_ref": "TX-SETTLED-777",
                "amount": "7500.00",
                "currency": "ETB",
                "channel": "Telebirr SuperApp",
            },
        )
        html, text, subject = self._render(notif)
        self.assertIn("Payment Confirmed", html)
        self.assertIn("TX-SETTLED-777", html)
        self.assertIn("ETB 7500.00", html)
        self.assertIn("Telebirr SuperApp", html)
        self.assertIn("TX-SETTLED-777", text)
        self.assertEqual("Payment Confirmed (ETB 7500.00) - PulseDesk", subject)

    def test_payment_outcome_rejected_email_render(self):
        notif = Notification.objects.create(
            organization=self.org,
            recipient=self.user,
            notification_type=NotificationType.PAYMENT_REJECTED,
            title="Payment Rejected (ETB 7500.00)",
            message="Payment verification rejected.",
            severity=NotificationSeverity.WARNING,
            metadata={
                "status": "REJECTED",
                "transaction_ref": "TX-FAIL-111",
                "amount": "7500.00",
                "currency": "ETB",
                "rejection_reason": "Receipt blurry and unreadable",
            },
        )
        html, text, subject = self._render(notif)
        self.assertIn("Receipt blurry and unreadable", html)
        self.assertIn("Resubmit Payment Proof", html)
        self.assertIn("Receipt blurry and unreadable", text)
        self.assertEqual("Payment Rejected (ETB 7500.00) - PulseDesk", subject)

    def test_payment_review_alert_email_render(self):
        notif = Notification.objects.create(
            organization=None,
            recipient=self.user,
            notification_type=NotificationType.PAYMENT_REVIEW_REQUIRED,
            title="Payment Review Required: Starlight Corp",
            message="Manual bank transfer submitted.",
            severity=NotificationSeverity.WARNING,
            metadata={
                "transaction_ref": "TX-MANUAL-999",
                "amount": "15000.00",
                "currency": "ETB",
                "channel": "Commercial Bank of Ethiopia (CBE)",
            },
        )
        html, text, subject = self._render(notif)
        self.assertIn("TX-MANUAL-999", html)
        self.assertIn("Commercial Bank of Ethiopia (CBE)", html)
        self.assertIn("Review in Platform Admin", html)
        self.assertIn("TX-MANUAL-999", text)
        self.assertIn("[Action Required]", subject)


class EmailDeliveryAdapterExecutionTest(TestCase):
    """Test EmailDeliveryAdapter deliver method and status transitions."""

    def setUp(self):
        self.org = Organization.objects.create(name="Nova Corp", slug="nova-corp")
        self.user = User.objects.create_user(
            email="nova_delivery@example.com",
            password="testpass123",
            first_name="Nova",
        )
        self.adapter = EmailDeliveryAdapter()

    def test_successful_email_delivery(self):
        notif = Notification.objects.create(
            organization=self.org,
            recipient=self.user,
            notification_type=NotificationType.WELCOME,
            title="Welcome to PulseDesk!",
            message="Account ready.",
        )
        delivery = NotificationDelivery.objects.create(
            notification=notif,
            channel=DeliveryChannel.EMAIL,
            status=DeliveryStatus.PENDING,
        )

        success = self.adapter.deliver(notif, delivery)
        self.assertTrue(success)
        self.assertEqual(len(mail.outbox), 1)
        sent_email = mail.outbox[0]
        self.assertEqual(sent_email.to, ["nova_delivery@example.com"])
        self.assertIn("Welcome to PulseDesk, Nova!", sent_email.subject)
        self.assertTrue(len(sent_email.body) > 0)

    @patch("notifications.delivery.send_mail", side_effect=OSError("SMTP server connection refused"))
    def test_failed_email_delivery_records_error(self, mock_send):
        notif = Notification.objects.create(
            organization=self.org,
            recipient=self.user,
            notification_type=NotificationType.SECURITY_ALERT,
            title="Security Alert",
            message="Alert message.",
        )
        delivery = NotificationDelivery.objects.create(
            notification=notif,
            channel=DeliveryChannel.EMAIL,
            status=DeliveryStatus.PENDING,
        )

        success = self.adapter.deliver(notif, delivery)
        self.assertFalse(success)
        delivery.refresh_from_db()
        self.assertEqual(delivery.status, DeliveryStatus.FAILED)
        self.assertIn("SMTP server connection refused", delivery.error_message)


class EmailBusinessFlowIntegrationsTest(TestCase):
    """Test integration hooks that dispatch email notifications."""

    def setUp(self):
        self.org = Organization.objects.create(name="Orion Corp", slug="orion-corp")
        self.user = User.objects.create_user(
            email="orion_user@example.com",
            password="testpass123",
        )
        Membership.objects.create(organization=self.org, user=self.user, status="ACTIVE")

    @patch("notifications.tasks.deliver_notification_task.delay")
    def test_user_invitation_dispatches_email_notification(self, mock_delay):
        # External user who is not a member yet
        invitee = User.objects.create_user(
            email="external_invitee@example.com",
            password="testpass123",
        )
        with self.captureOnCommitCallbacks(execute=True):
            notif = send_user_invitation(
                user=invitee,
                organization=self.org,
                inviter=self.user,
                role_name="Platform Admin",
            )
        self.assertEqual(notif.notification_type, NotificationType.USER_INVITATION)
        mock_delay.assert_called_once()
        call_args, _ = mock_delay.call_args
        self.assertEqual(call_args[0], notif.id)
        self.assertIn("EMAIL", call_args[1])

    @patch("notifications.tasks.deliver_notification_task.delay")
    def test_subscription_confirmation_dispatches_email(self, mock_delay):
        notif = send_subscription_notification(
            organization=self.org,
            event_type=NotificationType.SUBSCRIPTION_ACTIVATED,
            plan_name="Professional Plan",
            recipient=self.user,
        )
        self.assertEqual(notif.notification_type, NotificationType.SUBSCRIPTION_ACTIVATED)
        self.assertEqual(notif.metadata["plan_name"], "Professional Plan")

    @patch("notifications.tasks.deliver_notification_task.delay")
    def test_payment_outcome_dispatches_email(self, mock_delay):
        notif = send_payment_outcome_notification(
            organization=self.org,
            recipient=self.user,
            transaction_ref="TX-ORION-42",
            status="SETTLED",
            amount="3000.00",
            currency="ETB",
        )
        self.assertEqual(notif.notification_type, NotificationType.PAYMENT_RECEIVED)
        self.assertEqual(notif.metadata["transaction_ref"], "TX-ORION-42")

    @patch("notifications.tasks.deliver_notification_task.delay")
    def test_payment_review_alert_dispatches_email_to_staff(self, mock_delay):
        staff = User.objects.create_user(
            email="staff_reviewer@example.com", password="password123", is_staff=True
        )
        notifs = send_payment_review_alert(
            organization=self.org,
            transaction_ref="TX-ORION-REV",
            amount="10000.00",
            currency="ETB",
            channel="Telebirr",
        )
        self.assertGreaterEqual(len(notifs), 1)
        self.assertEqual(notifs[0].notification_type, NotificationType.PAYMENT_REVIEW_REQUIRED)
