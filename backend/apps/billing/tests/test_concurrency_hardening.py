"""
Concurrency, Idempotency, and Replay Protection Hardening Tests.
Startup Capability 04 — Phase 04E: Billing UI, Testing & Hardening.
"""

import hashlib
import hmac
import json
from decimal import Decimal
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.test import TestCase, override_settings
from rest_framework import status
from rest_framework.test import APIClient

from billing.chapa import ChapaClient
from billing.models import (
    Invoice,
    PaymentMethodConfig,
    PaymentMethodType,
    PaymentTransactionStatus,
)
from billing.reconciliation import PaymentReconciliationService
from billing.services import BillingService
from organizations.models import Membership, MembershipStatus, Organization
from subscriptions.models import BillingCycle, Plan, Subscription

User = get_user_model()


class ConcurrencyIdempotencyHardeningTests(TestCase):
    """Rigorous idempotency, concurrency replay, and state transition test suite."""

    def setUp(self):
        self.client = APIClient()

        # Users
        self.staff_user = User.objects.create_user(
            email="staff.concurrency@pulsedesk.test",
            password="StaffPassword123!",
            is_staff=True,
        )

        self.tenant_user = User.objects.create_user(
            email="tenant.concurrency@pulsedesk.test",
            password="Password123!",
            is_staff=False,
        )

        # Organization
        self.organization = Organization.objects.create(
            name="Concurrency Hardening Org",
            slug="concurrency-org",
        )
        Membership.objects.create(
            organization=self.organization,
            user=self.tenant_user,
            status=MembershipStatus.ACTIVE,
        )

        # Plan
        self.plan = Plan.objects.create(
            code="concurrency-tier",
            name="Concurrency Plan Tier",
            price_monthly=Decimal("2000.00"),
            price_yearly=Decimal("20000.00"),
            currency="ETB",
            status="ACTIVE",
        )

        # Payment Methods
        self.cbe_method = PaymentMethodConfig.objects.create(
            code="cbe-concurrent",
            name="Commercial Bank of Ethiopia",
            method_type=PaymentMethodType.BANK_TRANSFER,
            account_name="PulseDesk Test",
            account_number="1000887766",
            is_active=True,
            display_order=1,
        )
        self.inactive_method = PaymentMethodConfig.objects.create(
            code="disabled-bank",
            name="Disabled Bank",
            method_type=PaymentMethodType.BANK_TRANSFER,
            account_name="PulseDesk Inactive",
            account_number="1000000000",
            is_active=False,
            display_order=99,
        )

    # -------------------------------------------------------------------------
    # Webhook Idempotency & Tamper Protection Tests
    # -------------------------------------------------------------------------

    @override_settings(CHAPA_WEBHOOK_SECRET="test-secret-hardening-1234")
    @patch.object(ChapaClient, "verify_transaction")
    def test_webhook_idempotency_under_duplicate_calls(self, mock_verify):
        """Simulate Chapa dispatching the identical successful webhook 3 times.
        Verify only 1 invoice is created and subscription is not multi-extended."""
        tx = BillingService.initiate_transaction(
            organization=self.organization,
            plan=self.plan,
            billing_cycle=BillingCycle.MONTHLY,
            payment_method_type=PaymentMethodType.CHAPA,
            initiated_by=self.tenant_user,
        )

        mock_verify.return_value = {
            "status": "success",
            "data": {
                "tx_ref": tx.tx_ref,
                "amount": "2000.00",
                "currency": "ETB",
                "status": "success",
                "reference": "CHAPA-CONC-REF-001",
            },
        }

        payload = {
            "event": "charge.success",
            "tx_ref": tx.tx_ref,
            "reference": "CHAPA-CONC-REF-001",
            "amount": "2000.00",
            "currency": "ETB",
            "status": "success",
        }
        body = json.dumps(payload)
        secret = b"test-secret-hardening-1234"
        sig = hmac.new(secret, body.encode(), hashlib.sha256).hexdigest()

        # 1st Webhook delivery
        resp1 = self.client.post(
            "/api/v1/billing/webhooks/chapa/",
            data=body,
            content_type="application/json",
            HTTP_X_CHAPA_SIGNATURE=sig,
        )
        self.assertEqual(resp1.status_code, status.HTTP_200_OK)

        tx.refresh_from_db()
        self.assertEqual(tx.status, PaymentTransactionStatus.SUCCESSFUL)
        self.assertEqual(Invoice.objects.filter(transaction=tx).count(), 1)
        sub = Subscription.objects.get(organization=self.organization)
        self.assertEqual(sub.status, "ACTIVE")
        period_end_initial = sub.current_period_end

        # 2nd Webhook delivery (exact replay)
        resp2 = self.client.post(
            "/api/v1/billing/webhooks/chapa/",
            data=body,
            content_type="application/json",
            HTTP_X_CHAPA_SIGNATURE=sig,
        )
        self.assertEqual(resp2.status_code, status.HTTP_200_OK)

        # 3rd Webhook delivery (exact replay)
        resp3 = self.client.post(
            "/api/v1/billing/webhooks/chapa/",
            data=body,
            content_type="application/json",
            HTTP_X_CHAPA_SIGNATURE=sig,
        )
        self.assertEqual(resp3.status_code, status.HTTP_200_OK)

        # Verify strict invariants: still exactly 1 invoice, subscription period end unchanged
        self.assertEqual(Invoice.objects.filter(transaction=tx).count(), 1)
        sub.refresh_from_db()
        self.assertEqual(sub.current_period_end, period_end_initial)

    @override_settings(CHAPA_WEBHOOK_SECRET="test-secret-hardening-1234")
    def test_webhook_tampered_signature_rejected(self):
        """Tampered or invalid webhook signature is immediately rejected."""
        payload = {"event": "charge.success", "tx_ref": "NONEXISTENT", "status": "success"}
        body = json.dumps(payload)

        # Wrong signature
        response = self.client.post(
            "/api/v1/billing/webhooks/chapa/",
            data=body,
            content_type="application/json",
            HTTP_X_CHAPA_SIGNATURE="invalid_signature_hex",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

        # Missing signature
        response = self.client.post(
            "/api/v1/billing/webhooks/chapa/",
            data=body,
            content_type="application/json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    # -------------------------------------------------------------------------
    # Double Approval & Race Condition Protection
    # -------------------------------------------------------------------------

    def test_double_approval_raises_validation_error(self):
        """Re-approving an already SUCCESSFUL transaction raises ValidationError."""
        tx = BillingService.initiate_transaction(
            organization=self.organization,
            plan=self.plan,
            billing_cycle=BillingCycle.MONTHLY,
            payment_method_type=PaymentMethodType.BANK_TRANSFER,
            payment_method_config=self.cbe_method,
            initiated_by=self.tenant_user,
        )
        tx.bank_reference = "FT-REPLAY-100"
        tx.save()

        # First approval succeeds
        approved_tx = PaymentReconciliationService.approve_transaction(
            transaction_id=str(tx.id),
            operator=self.staff_user,
            notes="First approval",
        )
        self.assertEqual(approved_tx.status, PaymentTransactionStatus.SUCCESSFUL)

        # Second approval attempt must raise ValidationError
        with self.assertRaises(ValidationError) as cm:
            PaymentReconciliationService.approve_transaction(
                transaction_id=str(tx.id),
                operator=self.staff_user,
                notes="Second approval attempt",
            )
        self.assertIn("already settled", str(cm.exception))

    def test_duplicate_bank_reference_across_transactions_blocked(self):
        """Prevent settling two different transactions with identical bank_reference."""
        tx1 = BillingService.initiate_transaction(
            organization=self.organization,
            plan=self.plan,
            billing_cycle=BillingCycle.MONTHLY,
            payment_method_type=PaymentMethodType.BANK_TRANSFER,
            payment_method_config=self.cbe_method,
            initiated_by=self.tenant_user,
        )
        tx1.bank_reference = "FT-DUPLICATE-SLIP-999"
        tx1.save()

        tx2 = BillingService.initiate_transaction(
            organization=self.organization,
            plan=self.plan,
            billing_cycle=BillingCycle.MONTHLY,
            payment_method_type=PaymentMethodType.BANK_TRANSFER,
            payment_method_config=self.cbe_method,
            initiated_by=self.tenant_user,
        )
        tx2.bank_reference = "FT-DUPLICATE-SLIP-999"
        tx2.save()

        # Settle tx1
        PaymentReconciliationService.approve_transaction(
            transaction_id=str(tx1.id),
            operator=self.staff_user,
        )

        # Settle tx2 with same bank_reference must be rejected
        with self.assertRaises(ValidationError) as cm:
            PaymentReconciliationService.approve_transaction(
                transaction_id=str(tx2.id),
                operator=self.staff_user,
            )
        self.assertIn("already been approved", str(cm.exception))

    # -------------------------------------------------------------------------
    # Rejection State Machine Protection
    # -------------------------------------------------------------------------

    def test_cannot_approve_rejected_transaction(self):
        """Approving a REJECTED transaction is disallowed by the state machine."""
        tx = BillingService.initiate_transaction(
            organization=self.organization,
            plan=self.plan,
            billing_cycle=BillingCycle.MONTHLY,
            payment_method_type=PaymentMethodType.BANK_TRANSFER,
            payment_method_config=self.cbe_method,
            initiated_by=self.tenant_user,
        )

        PaymentReconciliationService.reject_transaction(
            transaction_id=str(tx.id),
            operator=self.staff_user,
            rejection_reason="Illegible receipt image",
        )
        tx.refresh_from_db()
        self.assertEqual(tx.status, PaymentTransactionStatus.REJECTED)

        with self.assertRaises(ValidationError):
            PaymentReconciliationService.approve_transaction(
                transaction_id=str(tx.id),
                operator=self.staff_user,
            )

    def test_cannot_re_reject_terminal_transaction(self):
        """Rejecting an already REJECTED transaction raises ValidationError."""
        tx = BillingService.initiate_transaction(
            organization=self.organization,
            plan=self.plan,
            billing_cycle=BillingCycle.MONTHLY,
            payment_method_type=PaymentMethodType.BANK_TRANSFER,
            payment_method_config=self.cbe_method,
            initiated_by=self.tenant_user,
        )

        PaymentReconciliationService.reject_transaction(
            transaction_id=str(tx.id),
            operator=self.staff_user,
            rejection_reason="Duplicate claim",
        )

        with self.assertRaises(ValidationError) as cm:
            PaymentReconciliationService.reject_transaction(
                transaction_id=str(tx.id),
                operator=self.staff_user,
                rejection_reason="Another reject attempt",
            )
        self.assertIn("cannot be rejected", str(cm.exception))

    # -------------------------------------------------------------------------
    # Inactive Payment Method Protection
    # -------------------------------------------------------------------------

    def test_initiating_manual_payment_with_inactive_method_blocked(self):
        """Tenants cannot initiate manual payments using inactive/disabled payment methods."""
        with self.assertRaises(ValidationError) as cm:
            BillingService.initiate_transaction(
                organization=self.organization,
                plan=self.plan,
                billing_cycle=BillingCycle.MONTHLY,
                payment_method_type=PaymentMethodType.BANK_TRANSFER,
                payment_method_config=self.inactive_method,
                initiated_by=self.tenant_user,
            )
        self.assertIn("inactive", str(cm.exception))
