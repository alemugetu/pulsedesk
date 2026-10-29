"""
Comprehensive unit & integration tests for Manual Payment Methods & Receipt Slips.
Startup Capability 04 — Phase 04C: Manual Payment Methods.

Validates:
1. Manual payment initiation (CBE, Awash, BOA, Telebirr) in PENDING status.
2. Rule 1 invariant: Manual payments NEVER activate subscription upon initiation or slip upload.
3. Receipt upload validation (file extensions, mime types, max size 10MB).
4. Secure receipt streaming & download endpoint with tenant isolation.
5. Inability to alter receipts on finalized/settled transactions.
6. Tenant isolation and permission enforcement.
"""

from __future__ import annotations

from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework import status
from rest_framework.test import APITestCase

from audit_logs.models import AuditAction, AuditLog
from billing.models import (
    PaymentMethodConfig,
    PaymentMethodType,
    PaymentTransaction,
    PaymentTransactionStatus,
)
from organizations.models import Membership, MembershipStatus, Organization
from subscriptions.models import BillingCycle, Plan, Subscription, SubscriptionStatus

User = get_user_model()


class ManualPaymentTests(APITestCase):
    """Test suite for Phase 04C Manual Payment Methods & Receipt Slips."""

    def setUp(self):
        # Users
        self.tenant_owner = User.objects.create_user(
            email="tenant.owner@pulse.test",
            password="StrongPassword123!",
            first_name="Tenant",
            last_name="Owner",
        )
        self.other_tenant_user = User.objects.create_user(
            email="other.user@pulse.test",
            password="StrongPassword123!",
            first_name="Other",
            last_name="Tenant",
        )

        # Organizations
        self.org = Organization.objects.create(
            name="Alpha Corp",
            slug="alpha-corp",
        )
        self.other_org = Organization.objects.create(
            name="Beta LLC",
            slug="beta-llc",
        )

        # Memberships
        Membership.objects.create(
            user=self.tenant_owner,
            organization=self.org,
            status=MembershipStatus.ACTIVE,
        )
        Membership.objects.create(
            user=self.other_tenant_user,
            organization=self.other_org,
            status=MembershipStatus.ACTIVE,
        )

        # Subscription Plan
        self.plan = Plan.objects.create(
            name="Business Plan",
            code="business",
            price_monthly=Decimal("2500.00"),
            price_yearly=Decimal("25000.00"),
            currency="ETB",
            max_agents=15,
            status="ACTIVE",
        )

        # Payment Methods
        self.cbe_method = PaymentMethodConfig.objects.create(
            code="cbe-test",
            name="Commercial Bank of Ethiopia",
            method_type=PaymentMethodType.BANK_TRANSFER,
            account_name="PulseDesk PLC",
            account_number="1000987654321",
            instructions="Deposit to CBE account 1000987654321.",
            is_active=True,
            display_order=1,
        )
        self.telebirr_method = PaymentMethodConfig.objects.create(
            code="telebirr-test",
            name="Telebirr Merchant",
            method_type=PaymentMethodType.TELEBIRR,
            account_name="PulseDesk PLC",
            account_number="0911223344",
            instructions="Pay via Telebirr merchant 0911223344.",
            is_active=True,
            display_order=2,
        )

    def test_initiate_manual_bank_transfer_without_receipt(self):
        """Tenant initiates a manual CBE bank transfer in PENDING status."""
        self.client.force_authenticate(user=self.tenant_owner)
        url = f"/api/v1/organizations/{self.org.id}/billing/manual/initiate/"

        payload = {
            "plan_id": str(self.plan.id),
            "billing_cycle": BillingCycle.MONTHLY,
            "payment_method_config_id": str(self.cbe_method.id),
            "bank_reference": "FT2610ABC123",
            "notes": "Paid by cash deposit at Bole branch",
        }

        response = self.client.post(url, payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

        data = response.data
        self.assertEqual(data["status"], PaymentTransactionStatus.PENDING)
        self.assertEqual(data["payment_method_type"], PaymentMethodType.BANK_TRANSFER)
        self.assertEqual(data["bank_reference"], "FT2610ABC123")
        self.assertEqual(data["notes"], "Paid by cash deposit at Bole branch")
        self.assertAlmostEqual(float(data["amount"]), 2500.00)
        self.assertIsNone(data["receipt_url"])

        # Invariant check: Subscription must NOT be active
        sub = Subscription.objects.filter(organization=self.org).first()
        if sub:
            self.assertNotEqual(sub.status, SubscriptionStatus.ACTIVE)

    def test_initiate_manual_telebirr_payment_with_receipt_slip(self):
        """Tenant initiates manual Telebirr payment with attached PNG receipt slip."""
        self.client.force_authenticate(user=self.tenant_owner)
        url = f"/api/v1/organizations/{self.org.id}/billing/manual/initiate/"

        fake_image = SimpleUploadedFile(
            name="telebirr_screenshot.png",
            content=b"\x89PNG\r\n\x1a\n" + b"fake PNG content for test receipt",
            content_type="image/png",
        )

        payload = {
            "plan_id": str(self.plan.id),
            "billing_cycle": BillingCycle.YEARLY,
            "payment_method_config_id": str(self.telebirr_method.id),
            "bank_reference": "TB-TXN-98765",
            "notes": "Telebirr transfer via app",
            "receipt_file": fake_image,
        }

        response = self.client.post(url, payload, format="multipart")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

        data = response.data
        self.assertEqual(data["status"], PaymentTransactionStatus.PENDING)
        self.assertEqual(data["payment_method_type"], PaymentMethodType.TELEBIRR)
        self.assertEqual(data["bank_reference"], "TB-TXN-98765")
        self.assertAlmostEqual(float(data["amount"]), 25000.00)
        self.assertIsNotNone(data["receipt_url"])
        self.assertEqual(data["receipt_original_name"], "telebirr_screenshot.png")
        self.assertEqual(data["receipt_content_type"], "image/png")
        self.assertGreater(data["receipt_size"], 0)

        # Audit log verified
        audit = AuditLog.objects.filter(
            organization=self.org,
            action=AuditAction.PAYMENT_RECEIPT_UPLOADED,
        ).first()
        self.assertIsNotNone(audit)
        self.assertEqual(audit.changes["filename"], "telebirr_screenshot.png")

    def test_attach_receipt_to_existing_pending_transaction(self):
        """Upload proof-of-payment receipt slip to an existing PENDING transaction."""
        self.client.force_authenticate(user=self.tenant_owner)

        # Create initial pending transaction
        tx = PaymentTransaction.objects.create(
            tx_ref="PD-TX-202610-MANUAL01",
            organization=self.org,
            plan=self.plan,
            billing_cycle=BillingCycle.MONTHLY,
            payment_method_type=PaymentMethodType.BANK_TRANSFER,
            payment_method_config=self.cbe_method,
            amount=Decimal("2500.00"),
            currency="ETB",
            status=PaymentTransactionStatus.PENDING,
            initiated_by=self.tenant_owner,
        )

        url = f"/api/v1/organizations/{self.org.id}/billing/transactions/{tx.id}/receipt/"

        receipt_pdf = SimpleUploadedFile(
            name="bank_slip.pdf",
            content=b"%PDF-1.4\nfake pdf content for bank slip proof",
            content_type="application/pdf",
        )

        payload = {
            "receipt_file": receipt_pdf,
            "bank_reference": "SLIP-45678",
            "notes": "Bank teller receipt slip",
        }

        response = self.client.post(url, payload, format="multipart")
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        data = response.data
        self.assertEqual(data["bank_reference"], "SLIP-45678")
        self.assertEqual(data["receipt_original_name"], "bank_slip.pdf")
        self.assertEqual(data["receipt_content_type"], "application/pdf")
        self.assertIsNotNone(data["receipt_url"])

        tx.refresh_from_db()
        self.assertEqual(tx.bank_reference, "SLIP-45678")
        self.assertEqual(tx.receipt_original_name, "bank_slip.pdf")
        self.assertTrue(bool(tx.receipt_file))

    def test_download_attached_receipt(self):
        """Download or stream receipt file via secure authenticated endpoint."""
        self.client.force_authenticate(user=self.tenant_owner)

        fake_image = SimpleUploadedFile(
            name="receipt.jpg",
            content=b"\xff\xd8\xff" + b"fake JPEG binary stream content",
            content_type="image/jpeg",
        )

        tx = PaymentTransaction.objects.create(
            tx_ref="PD-TX-202610-DOWNLOAD",
            organization=self.org,
            plan=self.plan,
            billing_cycle=BillingCycle.MONTHLY,
            payment_method_type=PaymentMethodType.BANK_TRANSFER,
            payment_method_config=self.cbe_method,
            amount=Decimal("2500.00"),
            currency="ETB",
            status=PaymentTransactionStatus.PENDING,
            initiated_by=self.tenant_owner,
            receipt_file=fake_image,
            receipt_original_name="receipt.jpg",
            receipt_content_type="image/jpeg",
        )

        url = f"/api/v1/organizations/{self.org.id}/billing/transactions/{tx.id}/receipt/"
        response = self.client.get(url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response["Content-Type"], "image/jpeg")
        self.assertIn("receipt.jpg", response["Content-Disposition"])

    def test_reject_unsupported_file_extension(self):
        """Reject executable or invalid file formats."""
        self.client.force_authenticate(user=self.tenant_owner)
        url = f"/api/v1/organizations/{self.org.id}/billing/manual/initiate/"

        bad_file = SimpleUploadedFile(
            name="malicious.exe",
            content=b"MZ\x90\x00\x03\x00fake executable binary",
            content_type="application/x-msdownload",
        )

        payload = {
            "plan_id": str(self.plan.id),
            "billing_cycle": BillingCycle.MONTHLY,
            "payment_method_config_id": str(self.cbe_method.id),
            "receipt_file": bad_file,
        }

        response = self.client.post(url, payload, format="multipart")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("Unsupported receipt file type", str(response.data))

    def test_reject_oversized_file(self):
        """Reject files exceeding 10MB limit."""
        self.client.force_authenticate(user=self.tenant_owner)
        url = f"/api/v1/organizations/{self.org.id}/billing/manual/initiate/"

        # Mock large file
        oversized_content = b"0" * (10 * 1024 * 1024 + 1024)  # 10MB + 1KB
        oversized_file = SimpleUploadedFile(
            name="massive.pdf",
            content=oversized_content,
            content_type="application/pdf",
        )

        payload = {
            "plan_id": str(self.plan.id),
            "billing_cycle": BillingCycle.MONTHLY,
            "payment_method_config_id": str(self.cbe_method.id),
            "receipt_file": oversized_file,
        }

        response = self.client.post(url, payload, format="multipart")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("exceeds maximum size limit", str(response.data))

    def test_tenant_isolation_prevents_viewing_other_org_receipt(self):
        """Ensure User in Org B cannot download receipt belonging to Org A."""
        self.client.force_authenticate(user=self.other_tenant_user)

        fake_image = SimpleUploadedFile(
            name="secret_receipt.png",
            content=b"\x89PNG\r\n\x1a\n" + b"Org A secret content",
            content_type="image/png",
        )

        tx = PaymentTransaction.objects.create(
            tx_ref="PD-TX-202610-ORG-A",
            organization=self.org,
            plan=self.plan,
            billing_cycle=BillingCycle.MONTHLY,
            payment_method_type=PaymentMethodType.BANK_TRANSFER,
            payment_method_config=self.cbe_method,
            amount=Decimal("2500.00"),
            currency="ETB",
            status=PaymentTransactionStatus.PENDING,
            initiated_by=self.tenant_owner,
            receipt_file=fake_image,
            receipt_original_name="secret_receipt.png",
            receipt_content_type="image/png",
        )

        # Other user tries to access Org A's receipt endpoint
        url = f"/api/v1/organizations/{self.org.id}/billing/transactions/{tx.id}/receipt/"
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_cannot_modify_receipt_on_terminal_transaction(self):
        """Reject receipt upload when transaction has already been REJECTED or FAILED."""
        self.client.force_authenticate(user=self.tenant_owner)

        tx = PaymentTransaction.objects.create(
            tx_ref="PD-TX-202610-TERMINAL",
            organization=self.org,
            plan=self.plan,
            billing_cycle=BillingCycle.MONTHLY,
            payment_method_type=PaymentMethodType.BANK_TRANSFER,
            payment_method_config=self.cbe_method,
            amount=Decimal("2500.00"),
            currency="ETB",
            status=PaymentTransactionStatus.REJECTED,
            initiated_by=self.tenant_owner,
        )

        url = f"/api/v1/organizations/{self.org.id}/billing/transactions/{tx.id}/receipt/"
        receipt_pdf = SimpleUploadedFile(
            name="new_slip.pdf",
            content=b"%PDF-1.4\nfake content",
            content_type="application/pdf",
        )

        response = self.client.post(url, {"receipt_file": receipt_pdf}, format="multipart")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("Cannot attach or modify receipt", str(response.data))
