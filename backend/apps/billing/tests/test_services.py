"""Unit tests for BillingService and PaymentMethodConfigService."""

from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.test import TestCase

from audit_logs.models import AuditAction, AuditLog
from billing.models import (
    Invoice,
    PaymentMethodConfig,
    PaymentMethodType,
    PaymentTransaction,
    PaymentTransactionStatus,
    PaymentType,
)
from billing.services import BillingService, PaymentMethodConfigService
from organizations.models import Organization
from subscriptions.models import BillingCycle, Plan, Subscription, SubscriptionStatus

User = get_user_model()


class BillingServiceTest(TestCase):
    """Test suite for BillingService core business logic and invariants."""

    def setUp(self):
        self.user = User.objects.create_user(
            email="billing.tester@pulsedesk.test",
            password="Password123!",
        )
        self.staff_user = User.objects.create_user(
            email="staff.tester@pulsedesk.test",
            password="Password123!",
            is_staff=True,
        )
        self.org = Organization.objects.create(name="Beta Corp", slug="beta-corp")
        self.plan = Plan.objects.create(
            code="pro-tier",
            name="Professional Tier",
            price_monthly=1200.00,
            price_yearly=12000.00,
            currency="ETB",
            status="ACTIVE",
        )
        self.method_config = PaymentMethodConfig.objects.create(
            code="awash-bank",
            name="Awash Bank",
            method_type=PaymentMethodType.BANK_TRANSFER,
            account_name="PulseDesk PLC",
            account_number="0132000000",
            is_active=True,
        )

    def test_initiate_transaction_monthly(self):
        tx = BillingService.initiate_transaction(
            organization=self.org,
            plan=self.plan,
            billing_cycle=BillingCycle.MONTHLY,
            payment_method_type=PaymentMethodType.BANK_TRANSFER,
            payment_method_config=self.method_config,
            initiated_by=self.user,
        )

        self.assertTrue(tx.tx_ref.startswith("PD-TX-"))
        self.assertEqual(tx.amount, Decimal("1200.00"))
        self.assertEqual(tx.currency, "ETB")
        self.assertEqual(tx.status, PaymentTransactionStatus.PENDING)
        self.assertEqual(tx.payment_type, PaymentType.SUBSCRIPTION_NEW)

        # Audit log verification
        audit = AuditLog.objects.filter(
            organization=self.org,
            action=AuditAction.PAYMENT_INITIATED,
            resource_id=str(tx.id),
        ).first()
        self.assertIsNotNone(audit)
        self.assertEqual(audit.actor, self.user)

    def test_initiate_transaction_yearly(self):
        tx = BillingService.initiate_transaction(
            organization=self.org,
            plan=self.plan,
            billing_cycle=BillingCycle.YEARLY,
            payment_method_type=PaymentMethodType.CHAPA,
            initiated_by=self.user,
        )

        self.assertEqual(tx.amount, Decimal("12000.00"))
        self.assertEqual(tx.billing_cycle, BillingCycle.YEARLY)

    def test_idempotency_key_prevents_duplicate_transactions(self):
        idempotency_token = "idempotency-key-abc-123"

        tx1 = BillingService.initiate_transaction(
            organization=self.org,
            plan=self.plan,
            billing_cycle=BillingCycle.MONTHLY,
            payment_method_type=PaymentMethodType.CHAPA,
            idempotency_key=idempotency_token,
            initiated_by=self.user,
        )

        tx2 = BillingService.initiate_transaction(
            organization=self.org,
            plan=self.plan,
            billing_cycle=BillingCycle.MONTHLY,
            payment_method_type=PaymentMethodType.CHAPA,
            idempotency_key=idempotency_token,
            initiated_by=self.user,
        )

        self.assertEqual(tx1.id, tx2.id)
        self.assertEqual(tx1.tx_ref, tx2.tx_ref)
        self.assertEqual(
            PaymentTransaction.objects.filter(idempotency_key=idempotency_token).count(),
            1,
        )

    def test_transition_status_successful_activates_subscription_and_creates_invoice(self):
        tx = BillingService.initiate_transaction(
            organization=self.org,
            plan=self.plan,
            billing_cycle=BillingCycle.MONTHLY,
            payment_method_type=PaymentMethodType.BANK_TRANSFER,
            payment_method_config=self.method_config,
            initiated_by=self.user,
        )

        # Transition to PROCESSING
        tx = BillingService.transition_status(
            transaction_obj=tx,
            new_status=PaymentTransactionStatus.PROCESSING,
            notes="Customer submitted bank receipt",
        )
        self.assertEqual(tx.status, PaymentTransactionStatus.PROCESSING)

        # Transition to SUCCESSFUL by platform staff
        tx = BillingService.transition_status(
            transaction_obj=tx,
            new_status=PaymentTransactionStatus.SUCCESSFUL,
            actor=self.staff_user,
            gateway_reference="BANK-REF-998877",
            notes="Slip confirmed at bank branch",
        )

        self.assertEqual(tx.status, PaymentTransactionStatus.SUCCESSFUL)
        self.assertIsNotNone(tx.paid_at)
        self.assertEqual(tx.verified_by, self.staff_user)

        # Verify Invoice was created
        invoice = Invoice.objects.filter(transaction=tx).first()
        self.assertIsNotNone(invoice)
        self.assertEqual(invoice.amount, Decimal("1200.00"))
        self.assertTrue(invoice.invoice_number.startswith("INV-"))

        # Verify Subscription was activated (Rule 1)
        sub = Subscription.objects.filter(organization=self.org).first()
        self.assertIsNotNone(sub)
        self.assertEqual(sub.plan, self.plan)
        self.assertEqual(sub.status, SubscriptionStatus.ACTIVE)
        self.assertIsNotNone(sub.current_period_start)
        self.assertIsNotNone(sub.current_period_end)

        # Verify AuditLog
        audit = AuditLog.objects.filter(
            organization=self.org,
            action=AuditAction.PAYMENT_COMPLETED,
            resource_id=str(tx.id),
        ).first()
        self.assertIsNotNone(audit)

    def test_anti_duplicate_subscription_activation(self):
        """Rule 7: Repeated callbacks or approval requests must not renew or activate subscription twice."""
        tx = BillingService.initiate_transaction(
            organization=self.org,
            plan=self.plan,
            billing_cycle=BillingCycle.MONTHLY,
            payment_method_type=PaymentMethodType.CHAPA,
            initiated_by=self.user,
        )
        BillingService.transition_status(
            transaction_obj=tx,
            new_status=PaymentTransactionStatus.SUCCESSFUL,
            actor=self.staff_user,
        )

        sub_before = Subscription.objects.get(organization=self.org)
        period_end_before = sub_before.current_period_end

        # Calling activate again should skip duplicate activation
        sub_after = BillingService.activate_subscription_on_verified_payment(
            transaction_obj=tx, actor=self.staff_user
        )
        self.assertEqual(sub_after.id, sub_before.id)
        self.assertEqual(sub_after.current_period_end, period_end_before)

    def test_cannot_activate_unverified_payment(self):
        """Rule 1: Never activate or renew a subscription based solely on unverified transaction."""
        tx = BillingService.initiate_transaction(
            organization=self.org,
            plan=self.plan,
            billing_cycle=BillingCycle.MONTHLY,
            payment_method_type=PaymentMethodType.CHAPA,
            initiated_by=self.user,
        )
        with self.assertRaises(ValidationError) as ctx:
            BillingService.activate_subscription_on_verified_payment(tx)
        self.assertIn("unverified transaction", str(ctx.exception))

    def test_invalid_status_transition_raises_error(self):
        tx = BillingService.initiate_transaction(
            organization=self.org,
            plan=self.plan,
            billing_cycle=BillingCycle.MONTHLY,
            payment_method_type=PaymentMethodType.CHAPA,
            initiated_by=self.user,
        )
        # Cannot jump from PENDING directly to REJECTED (REJECTED only applies to receipt review in PROCESSING)
        with self.assertRaises(ValidationError):
            BillingService.transition_status(
                transaction_obj=tx,
                new_status=PaymentTransactionStatus.REJECTED,
            )

    def test_cannot_initiate_transaction_for_free_plan(self):
        """Free subscription plans do not require payments or transaction records."""
        free_plan = Plan.objects.create(
            code="free-starter",
            name="Free Starter",
            price_monthly=Decimal("0.00"),
            price_yearly=Decimal("0.00"),
            currency="ETB",
            status="ACTIVE",
        )
        with self.assertRaises(ValidationError) as ctx:
            BillingService.initiate_transaction(
                organization=self.org,
                plan=free_plan,
                billing_cycle=BillingCycle.MONTHLY,
                payment_method_type=PaymentMethodType.CHAPA,
                initiated_by=self.user,
            )
        self.assertIn(
            "Free subscription plans do not require payment transactions", str(ctx.exception)
        )


class PaymentMethodConfigServiceTest(TestCase):
    """Test suite for PaymentMethodConfigService."""

    def test_create_and_update_config(self):
        config = PaymentMethodConfigService.create_config(
            code="cbe-corp",
            name="Commercial Bank of Ethiopia",
            method_type=PaymentMethodType.BANK_TRANSFER,
            account_name="PulseDesk Software PLC",
            account_number="1000999888",
            instructions="Deposit to 1000999888",
            is_active=True,
        )
        self.assertEqual(config.code, "cbe-corp")

        # Duplicate code rejected
        with self.assertRaises(ValidationError):
            PaymentMethodConfigService.create_config(
                code="cbe-corp",
                name="Duplicate CBE",
                method_type=PaymentMethodType.BANK_TRANSFER,
            )

        # Update config
        updated = PaymentMethodConfigService.update_config(
            config_id=str(config.id),
            data={"account_number": "1000777666", "is_active": False},
        )
        self.assertEqual(updated.account_number, "1000777666")
        self.assertFalse(updated.is_active)
