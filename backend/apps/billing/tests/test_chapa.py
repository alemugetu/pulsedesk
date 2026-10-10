"""Unit & Integration tests for Chapa Payment Gateway (Startup Capability 04 - Phase 04B)."""

import hashlib
import hmac
import json
from decimal import Decimal
from unittest.mock import MagicMock, patch

from billing.chapa import ChapaAPIError, ChapaClient, ChapaService
from billing.models import (
    PaymentMethodType,
    PaymentTransactionStatus,
)
from billing.services import BillingService
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.test import TestCase, override_settings
from django.urls import reverse
from organizations.models import Membership, MembershipStatus, Organization
from rest_framework import status
from rest_framework.test import APITestCase
from subscriptions.models import BillingCycle, Plan, Subscription, SubscriptionStatus

User = get_user_model()


class ChapaClientTest(TestCase):
    """Unit tests for low-level ChapaClient."""

    def setUp(self):
        self.client = ChapaClient(secret_key="test-secret-key", api_url="https://api.chapa.co/v1")

    @patch("requests.post")
    def test_initialize_transaction_success(self, mock_post):
        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.json.return_value = {
            "status": "success",
            "message": "Hosted link",
            "data": {"checkout_url": "https://checkout.chapa.co/checkout/payment/12345"},
        }
        mock_post.return_value = mock_response

        res = self.client.initialize_transaction(
            amount=Decimal("1500.00"),
            currency="ETB",
            email="test@example.com",
            first_name="John",
            last_name="Doe",
            tx_ref="PD-TX-TEST-01",
            callback_url="https://example.com/callback",
            return_url="https://example.com/return",
        )
        self.assertEqual(res["checkout_url"], "https://checkout.chapa.co/checkout/payment/12345")
        mock_post.assert_called_once()

    @patch("requests.post")
    def test_initialize_transaction_error_raises_chapa_api_error(self, mock_post):
        mock_response = MagicMock()
        mock_response.status_code = 400
        mock_response.json.return_value = {
            "status": "failed",
            "message": "Invalid email address",
        }
        mock_post.return_value = mock_response

        with self.assertRaises(ChapaAPIError) as ctx:
            self.client.initialize_transaction(
                amount="1500.00",
                currency="ETB",
                email="invalid",
                first_name="John",
                last_name="Doe",
                tx_ref="PD-TX-TEST-01",
                callback_url="",
                return_url="",
            )
        self.assertIn("Invalid email address", str(ctx.exception))

    def test_verify_webhook_signature(self):
        secret = "test-webhook-secret"
        payload = b'{"tx_ref":"PD-TX-001","status":"success"}'
        valid_signature = hmac.new(secret.encode(), payload, hashlib.sha256).hexdigest()

        # Valid signature
        self.assertTrue(
            ChapaClient.verify_webhook_signature(payload, valid_signature, secret_key=secret)
        )
        # Invalid signature
        self.assertFalse(
            ChapaClient.verify_webhook_signature(payload, "invalid_sig_123", secret_key=secret)
        )
        # Missing signature
        self.assertFalse(
            ChapaClient.verify_webhook_signature(payload, None, secret_key=secret)
        )


class ChapaServiceTest(TestCase):
    """Unit tests for ChapaService domain logic and verification invariants."""

    def setUp(self):
        self.user = User.objects.create_user(
            email="chapa.user@pulse.test",
            password="Password123!",
            first_name="Alex",
            last_name="Getu",
        )
        self.org = Organization.objects.create(name="Delta Corp", slug="delta-corp")
        self.plan = Plan.objects.create(
            code="pro-tier",
            name="Professional Tier",
            price_monthly=2000.00,
            price_yearly=20000.00,
            currency="ETB",
            status="ACTIVE",
        )
        self.tx = BillingService.initiate_transaction(
            organization=self.org,
            plan=self.plan,
            billing_cycle=BillingCycle.MONTHLY,
            payment_method_type=PaymentMethodType.CHAPA,
            initiated_by=self.user,
        )

    @patch.object(ChapaClient, "initialize_transaction")
    def test_initialize_payment(self, mock_init):
        mock_init.return_value = {
            "checkout_url": "https://checkout.chapa.co/checkout/payment/token-abc"
        }

        checkout_url, tx = ChapaService.initialize_payment(self.tx, user=self.user)
        self.assertEqual(checkout_url, "https://checkout.chapa.co/checkout/payment/token-abc")
        self.assertEqual(tx.metadata["checkout_url"], checkout_url)

    @patch.object(ChapaClient, "verify_transaction")
    def test_verify_and_settle_success_activates_subscription(self, mock_verify):
        mock_verify.return_value = {
            "status": "success",
            "data": {
                "tx_ref": self.tx.tx_ref,
                "amount": "2000.00",
                "currency": "ETB",
                "status": "success",
                "reference": "CHAPA-REF-998811",
                "payment_method": "telebirr",
            },
        }

        settled_tx = ChapaService.verify_and_settle(self.tx.tx_ref, actor=self.user)

        self.assertEqual(settled_tx.status, PaymentTransactionStatus.SUCCESSFUL)
        self.assertEqual(settled_tx.gateway_reference, "CHAPA-REF-998811")
        self.assertIsNotNone(settled_tx.paid_at)

        # Verify subscription was activated (Rule 1)
        sub = Subscription.objects.get(organization=self.org)
        self.assertEqual(sub.status, SubscriptionStatus.ACTIVE)
        self.assertEqual(sub.plan, self.plan)

        # Verify invoice created
        self.assertIsNotNone(settled_tx.invoice)
        self.assertEqual(settled_tx.invoice.amount, Decimal("2000.00"))

    @patch.object(ChapaClient, "verify_transaction")
    def test_verify_amount_mismatch_fails_and_protects_tampering(self, mock_verify):
        mock_verify.return_value = {
            "status": "success",
            "data": {
                "tx_ref": self.tx.tx_ref,
                "amount": "100.00",  # Underpaid! Expected 2000.00
                "currency": "ETB",
                "status": "success",
                "reference": "CHAPA-REF-TAMPER",
            },
        }

        with self.assertRaises(ValidationError) as ctx:
            ChapaService.verify_and_settle(self.tx.tx_ref, actor=self.user)
        self.assertIn("Amount mismatch", str(ctx.exception))

        self.tx.refresh_from_db()
        self.assertEqual(self.tx.status, PaymentTransactionStatus.FAILED)
        self.assertIn("Amount mismatch", self.tx.failure_reason)

        # Ensure subscription was NOT activated
        self.assertFalse(Subscription.objects.filter(organization=self.org).exists())

    @patch.object(ChapaClient, "verify_transaction")
    def test_idempotent_duplicate_verification(self, mock_verify):
        """Rule 7: Repeated callbacks or approval requests must not renew or activate subscription twice."""
        mock_verify.return_value = {
            "status": "success",
            "data": {
                "tx_ref": self.tx.tx_ref,
                "amount": "2000.00",
                "currency": "ETB",
                "status": "success",
                "reference": "CHAPA-REF-1234",
            },
        }

        # First verification
        tx1 = ChapaService.verify_and_settle(self.tx.tx_ref, actor=self.user)
        sub1 = Subscription.objects.get(organization=self.org)
        end_date1 = sub1.current_period_end

        # Second verification
        tx2 = ChapaService.verify_and_settle(self.tx.tx_ref, actor=self.user)
        sub2 = Subscription.objects.get(organization=self.org)

        self.assertEqual(tx1.id, tx2.id)
        self.assertEqual(sub1.id, sub2.id)
        self.assertEqual(end_date1, sub2.current_period_end)
        # Gateway was not queried a second time because transaction was already settled
        mock_verify.assert_called_once()


@override_settings(CHAPA_WEBHOOK_SECRET="test-webhook-secret-key")
class ChapaViewsIntegrationTest(APITestCase):
    """Integration test suite for Chapa API endpoints and webhooks."""

    def setUp(self):
        self.user = User.objects.create_user(
            email="tenant.owner@chapa.test",
            password="Password123!",
        )
        self.other_user = User.objects.create_user(
            email="intruder@other.test",
            password="Password123!",
        )
        self.org = Organization.objects.create(name="Omega Corp", slug="omega-corp")
        Membership.objects.create(
            organization=self.org,
            user=self.user,
            status=MembershipStatus.ACTIVE,
        )

        self.other_org = Organization.objects.create(name="Other Corp", slug="other-corp")
        Membership.objects.create(
            organization=self.other_org,
            user=self.other_user,
            status=MembershipStatus.ACTIVE,
        )

        self.plan = Plan.objects.create(
            code="growth-tier",
            name="Growth Tier",
            price_monthly=3000.00,
            price_yearly=30000.00,
            currency="ETB",
            status="ACTIVE",
        )

        self.init_url = reverse(
            "organizations:tenant_billing:chapa-initialize",
            kwargs={"organization_id": self.org.id},
        )
        self.verify_url = reverse(
            "organizations:tenant_billing:chapa-verify",
            kwargs={"organization_id": self.org.id},
        )
        self.webhook_url = reverse("billing:chapa-webhook")

    @patch.object(ChapaClient, "initialize_transaction")
    def test_tenant_initialize_chapa_checkout(self, mock_init):
        mock_init.return_value = {
            "checkout_url": "https://checkout.chapa.co/checkout/payment/checkout-token-99"
        }

        self.client.force_authenticate(user=self.user)
        payload = {
            "plan_id": str(self.plan.id),
            "billing_cycle": BillingCycle.MONTHLY,
            "idempotency_key": "chapa-idemp-1",
        }
        response = self.client.post(self.init_url, data=payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            response.data["checkout_url"],
            "https://checkout.chapa.co/checkout/payment/checkout-token-99",
        )
        self.assertTrue(response.data["tx_ref"].startswith("PD-TX-"))

    @patch.object(ChapaClient, "verify_transaction")
    def test_tenant_verify_chapa_transaction_success(self, mock_verify):
        tx = BillingService.initiate_transaction(
            organization=self.org,
            plan=self.plan,
            billing_cycle=BillingCycle.MONTHLY,
            payment_method_type=PaymentMethodType.CHAPA,
            initiated_by=self.user,
        )
        mock_verify.return_value = {
            "status": "success",
            "data": {
                "tx_ref": tx.tx_ref,
                "amount": "3000.00",
                "currency": "ETB",
                "status": "success",
                "reference": "CHAPA-REF-SUCCESS",
            },
        }

        self.client.force_authenticate(user=self.user)
        response = self.client.post(
            self.verify_url,
            data={"tx_ref": tx.tx_ref},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["status"], PaymentTransactionStatus.SUCCESSFUL)

        # Verify subscription was activated
        sub = Subscription.objects.get(organization=self.org)
        self.assertEqual(sub.status, SubscriptionStatus.ACTIVE)

    def test_tenant_isolation_cannot_verify_other_org_transaction(self):
        """Rule 5: Tenant isolation prevents verifying or accessing another org's transaction."""
        tx_other = BillingService.initiate_transaction(
            organization=self.other_org,
            plan=self.plan,
            billing_cycle=BillingCycle.MONTHLY,
            payment_method_type=PaymentMethodType.CHAPA,
            initiated_by=self.other_user,
        )

        self.client.force_authenticate(user=self.user)
        # Attempt to verify tx_other in self.org's endpoint
        response = self.client.post(
            self.verify_url,
            data={"tx_ref": tx_other.tx_ref},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    @patch.object(ChapaClient, "verify_transaction")
    def test_chapa_webhook_signed_success(self, mock_verify):
        tx = BillingService.initiate_transaction(
            organization=self.org,
            plan=self.plan,
            billing_cycle=BillingCycle.MONTHLY,
            payment_method_type=PaymentMethodType.CHAPA,
            initiated_by=self.user,
        )
        mock_verify.return_value = {
            "status": "success",
            "data": {
                "tx_ref": tx.tx_ref,
                "amount": "3000.00",
                "currency": "ETB",
                "status": "success",
                "reference": "CHAPA-WEBHOOK-REF",
            },
        }

        webhook_body = json.dumps({"tx_ref": tx.tx_ref, "status": "success"}).encode("utf-8")
        secret = "test-webhook-secret-key"
        valid_signature = hmac.new(secret.encode(), webhook_body, hashlib.sha256).hexdigest()

        response = self.client.post(
            self.webhook_url,
            data=webhook_body,
            content_type="application/json",
            HTTP_X_CHAPA_SIGNATURE=valid_signature,
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["status"], "success")

        tx.refresh_from_db()
        self.assertEqual(tx.status, PaymentTransactionStatus.SUCCESSFUL)

    def test_chapa_webhook_invalid_signature_rejected(self):
        webhook_body = json.dumps({"tx_ref": "PD-TX-FAKE", "status": "success"}).encode("utf-8")

        response = self.client.post(
            self.webhook_url,
            data=webhook_body,
            content_type="application/json",
            HTTP_X_CHAPA_SIGNATURE="invalid_forged_signature",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data["status"], "error")
