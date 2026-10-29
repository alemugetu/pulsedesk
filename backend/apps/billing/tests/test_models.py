"""Unit tests for Billing & Payment domain models."""

from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone

from billing.models import (
    Invoice,
    InvoiceStatus,
    PaymentMethodConfig,
    PaymentMethodType,
    PaymentTransaction,
    PaymentTransactionStatus,
    PaymentType,
)
from organizations.models import Organization
from subscriptions.models import BillingCycle, Plan

User = get_user_model()


class BillingModelsTest(TestCase):
    """Test suite verifying Billing models constraints, properties, and relationships."""

    def setUp(self):
        self.user = User.objects.create_user(
            email="billing.user@example.com",
            password="Password123!",
        )
        self.org = Organization.objects.create(name="Acme Corp", slug="acme-corp")
        self.plan = Plan.objects.create(
            code="starter-test",
            name="Starter Test",
            price_monthly=500.00,
            price_yearly=5000.00,
            currency="ETB",
        )
        self.method_config = PaymentMethodConfig.objects.create(
            code="cbe-test",
            name="Commercial Bank of Ethiopia",
            method_type=PaymentMethodType.BANK_TRANSFER,
            account_name="PulseDesk PLC",
            account_number="1000111222",
            is_active=True,
        )

    def test_payment_method_config_creation(self):
        self.assertEqual(
            str(self.method_config), "Commercial Bank of Ethiopia (Bank Transfer) [Active]"
        )
        self.assertTrue(self.method_config.is_active)
        self.assertEqual(self.method_config.account_number, "1000111222")

    def test_payment_transaction_creation_and_properties(self):
        tx = PaymentTransaction.objects.create(
            tx_ref="PD-TX-202610-TEST01",
            organization=self.org,
            plan=self.plan,
            billing_cycle=BillingCycle.MONTHLY,
            payment_type=PaymentType.SUBSCRIPTION_NEW,
            payment_method_type=PaymentMethodType.BANK_TRANSFER,
            payment_method_config=self.method_config,
            amount=Decimal("500.00"),
            currency="ETB",
            status=PaymentTransactionStatus.PENDING,
            initiated_by=self.user,
        )

        self.assertFalse(tx.is_settled)
        self.assertFalse(tx.is_terminal)
        self.assertIn("PD-TX-202610-TEST01", str(tx))

        tx.status = PaymentTransactionStatus.SUCCESSFUL
        tx.paid_at = timezone.now()
        tx.save()

        self.assertTrue(tx.is_settled)
        self.assertTrue(tx.is_terminal)

    def test_invoice_creation_and_relationship(self):
        tx = PaymentTransaction.objects.create(
            tx_ref="PD-TX-202610-TEST02",
            organization=self.org,
            plan=self.plan,
            billing_cycle=BillingCycle.YEARLY,
            payment_type=PaymentType.SUBSCRIPTION_NEW,
            payment_method_type=PaymentMethodType.CHAPA,
            amount=Decimal("5000.00"),
            currency="ETB",
            status=PaymentTransactionStatus.SUCCESSFUL,
            paid_at=timezone.now(),
        )

        invoice = Invoice.objects.create(
            invoice_number="INV-202610-0001",
            organization=self.org,
            transaction=tx,
            amount=Decimal("5000.00"),
            currency="ETB",
            status=InvoiceStatus.PAID,
            billing_cycle=BillingCycle.YEARLY,
            plan_name="Starter Test",
            paid_at=timezone.now(),
        )

        self.assertEqual(tx.invoice, invoice)
        self.assertEqual(invoice.transaction, tx)
        self.assertIn("INV-202610-0001", str(invoice))
