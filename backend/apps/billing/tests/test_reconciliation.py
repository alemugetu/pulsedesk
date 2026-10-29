"""
Tests for Payment Verification, Administrative Approval/Rejection, and Reconciliation.
Startup Capability 04 — Phase 04D: Payment Verification & Reconciliation.
"""

from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from audit_logs.models import AuditAction, AuditLog
from billing.models import (
    Invoice,
    PaymentMethodConfig,
    PaymentMethodType,
    PaymentTransactionStatus,
)
from billing.services import BillingService
from organizations.models import Membership, MembershipStatus, Organization
from subscriptions.models import BillingCycle, Plan, Subscription

User = get_user_model()


class PaymentReconciliationTests(TestCase):
    def setUp(self):
        self.client = APIClient()

        # Users
        self.platform_staff = User.objects.create_user(
            email="staff.billing@pulsedesk.test",
            password="StaffPassword123!",
            is_staff=True,
        )

        self.tenant_user = User.objects.create_user(
            email="tenant.owner@acme.test",
            password="TenantPassword123!",
            is_staff=False,
        )

        # Organization
        self.organization = Organization.objects.create(
            name="Acme Corporation",
            slug="acme-corp",
        )
        Membership.objects.create(
            organization=self.organization,
            user=self.tenant_user,
            status=MembershipStatus.ACTIVE,
        )

        # Plan
        self.plan = Plan.objects.create(
            code="growth-recon",
            name="Growth Recon Plan",
            price_monthly=Decimal("2500.00"),
            price_yearly=Decimal("25000.00"),
            currency="ETB",
            status="ACTIVE",
        )

        # Payment Method Config
        self.cbe_method = PaymentMethodConfig.objects.create(
            code="cbe-recon",
            name="Commercial Bank of Ethiopia",
            method_type=PaymentMethodType.BANK_TRANSFER,
            account_name="PulseDesk PLC",
            account_number="1000987654321",
            instructions="Deposit to CBE 1000987654321",
            is_active=True,
            display_order=1,
        )

        # Pending Payment Transaction
        self.pending_tx = BillingService.initiate_transaction(
            organization=self.organization,
            plan=self.plan,
            billing_cycle=BillingCycle.MONTHLY,
            payment_method_type=PaymentMethodType.BANK_TRANSFER,
            payment_method_config=self.cbe_method,
            initiated_by=self.tenant_user,
        )
        self.pending_tx.bank_reference = "FT261019RECON"
        dummy_file = SimpleUploadedFile(
            "slip.pdf", b"%PDF-1.4 test slip content", content_type="application/pdf"
        )
        self.pending_tx.receipt_file = dummy_file
        self.pending_tx.receipt_original_name = "slip.pdf"
        self.pending_tx.receipt_content_type = "application/pdf"
        self.pending_tx.receipt_size = 25
        self.pending_tx.save()

    def test_platform_staff_can_approve_pending_payment(self):
        """Platform staff approving pending payment transitions it to SUCCESSFUL and activates subscription."""
        self.client.force_authenticate(user=self.platform_staff)
        url = f"/api/v1/platform/billing/transactions/{self.pending_tx.id}/approve/"

        response = self.client.post(
            url, {"notes": "Verified receipt and CBE online banking credit."}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        self.pending_tx.refresh_from_db()
        self.assertEqual(self.pending_tx.status, PaymentTransactionStatus.SUCCESSFUL)
        self.assertEqual(self.pending_tx.verified_by, self.platform_staff)
        self.assertIsNotNone(self.pending_tx.paid_at)
        self.assertIn("Admin Verification Notes", self.pending_tx.notes)

        # Formal invoice created
        invoice = Invoice.objects.filter(transaction=self.pending_tx).first()
        self.assertIsNotNone(invoice)
        self.assertEqual(invoice.amount, Decimal("2500.00"))

        # Tenant subscription activated
        subscription = Subscription.objects.filter(organization=self.organization).first()
        self.assertIsNotNone(subscription)
        self.assertEqual(subscription.plan, self.plan)
        self.assertEqual(subscription.status, "ACTIVE")

        # Audit log verification
        audit = AuditLog.objects.filter(
            organization=self.organization,
            action=AuditAction.PAYMENT_APPROVED,
        ).first()
        self.assertIsNotNone(audit)
        self.assertEqual(audit.actor, self.platform_staff)

    def test_tenant_owner_cannot_approve_payment_403(self):
        """Non-staff tenant owners receive 403 Forbidden when calling platform approval endpoint."""
        self.client.force_authenticate(user=self.tenant_user)
        url = f"/api/v1/platform/billing/transactions/{self.pending_tx.id}/approve/"

        response = self.client.post(url, {"notes": "Self approval attempt"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

        self.pending_tx.refresh_from_db()
        self.assertEqual(self.pending_tx.status, PaymentTransactionStatus.PENDING)

    def test_platform_staff_can_reject_pending_payment(self):
        """Platform staff rejecting pending payment transitions to REJECTED and does not activate subscription."""
        self.client.force_authenticate(user=self.platform_staff)
        url = f"/api/v1/platform/billing/transactions/{self.pending_tx.id}/reject/"

        response = self.client.post(
            url,
            {
                "rejection_reason": "Deposit slip unreadable and funds not found on statement.",
                "notes": "Attempted contact with payer.",
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        self.pending_tx.refresh_from_db()
        self.assertEqual(self.pending_tx.status, PaymentTransactionStatus.REJECTED)
        self.assertEqual(
            self.pending_tx.failure_reason,
            "Deposit slip unreadable and funds not found on statement.",
        )

        # Subscription should NOT exist or be active
        sub = Subscription.objects.filter(organization=self.organization, status="ACTIVE").first()
        self.assertIsNone(sub)

        # Audit log verification
        audit = AuditLog.objects.filter(
            organization=self.organization,
            action=AuditAction.PAYMENT_REJECTED,
        ).first()
        self.assertIsNotNone(audit)
        self.assertEqual(audit.actor, self.platform_staff)

    def test_rejection_requires_non_empty_reason(self):
        """Rejecting payment without a reason returns 400."""
        self.client.force_authenticate(user=self.platform_staff)
        url = f"/api/v1/platform/billing/transactions/{self.pending_tx.id}/reject/"

        response = self.client.post(url, {"rejection_reason": ""}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_cannot_approve_already_settled_payment(self):
        """Attempting to approve an already SUCCESSFUL transaction returns 400."""
        self.client.force_authenticate(user=self.platform_staff)

        # First approval
        url = f"/api/v1/platform/billing/transactions/{self.pending_tx.id}/approve/"
        res1 = self.client.post(url, {"notes": "First approval"}, format="json")
        self.assertEqual(res1.status_code, status.HTTP_200_OK)

        # Second approval attempt
        res2 = self.client.post(url, {"notes": "Second approval"}, format="json")
        self.assertEqual(res2.status_code, status.HTTP_400_BAD_REQUEST)

    def test_duplicate_bank_reference_protection(self):
        """Duplicate bank reference prevents approving a second transaction with the same reference."""
        self.client.force_authenticate(user=self.platform_staff)

        # Approve first transaction with reference FT261019RECON
        url1 = f"/api/v1/platform/billing/transactions/{self.pending_tx.id}/approve/"
        res1 = self.client.post(url1, {}, format="json")
        self.assertEqual(res1.status_code, status.HTTP_200_OK)

        # Create second organization and transaction with duplicate reference
        org2 = Organization.objects.create(name="Beta Corp", slug="beta-corp")
        tx2 = BillingService.initiate_transaction(
            organization=org2,
            plan=self.plan,
            payment_method_type=PaymentMethodType.BANK_TRANSFER,
            payment_method_config=self.cbe_method,
        )
        tx2.bank_reference = "FT261019RECON"  # same reference
        tx2.save()

        # Attempt to approve tx2
        url2 = f"/api/v1/platform/billing/transactions/{tx2.id}/approve/"
        res2 = self.client.post(url2, {}, format="json")
        self.assertEqual(res2.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("Duplicate payment detected", str(res2.data))

    def test_platform_staff_can_stream_receipt_file(self):
        """Platform staff can download/stream attached receipt slip."""
        self.client.force_authenticate(user=self.platform_staff)
        url = f"/api/v1/platform/billing/transactions/{self.pending_tx.id}/receipt/"

        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response["Content-Type"], "application/pdf")

    def test_platform_reconciliation_summary(self):
        """Platform reconciliation endpoint returns revenue and channel counts."""
        self.client.force_authenticate(user=self.platform_staff)

        # Approve the pending transaction
        approve_url = f"/api/v1/platform/billing/transactions/{self.pending_tx.id}/approve/"
        self.client.post(approve_url, {}, format="json")

        # Query reconciliation summary
        summary_url = "/api/v1/platform/billing/reconciliation/"
        response = self.client.get(summary_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        data = response.data
        self.assertEqual(data["total_revenue"], 2500.0)
        self.assertEqual(data["successful_count"], 1)
        self.assertEqual(data["currency"], "ETB")
        self.assertIsInstance(data["channels"], list)
