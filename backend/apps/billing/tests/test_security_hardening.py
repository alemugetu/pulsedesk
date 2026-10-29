"""
Security and RBAC Hardening Tests for Billing & Payment Operations.
Startup Capability 04 — Phase 04E: Billing UI, Testing & Hardening.
"""

from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from billing.models import (
    PaymentMethodConfig,
    PaymentMethodType,
)
from billing.services import BillingService
from organizations.models import Membership, MembershipStatus, Organization
from subscriptions.models import BillingCycle, Plan

User = get_user_model()


class BillingSecurityHardeningTests(TestCase):
    """Rigorous tenant isolation and RBAC security test suite."""

    def setUp(self):
        self.client = APIClient()

        # Users
        self.platform_staff = User.objects.create_user(
            email="platform.staff@pulsedesk.test",
            password="StaffPassword123!",
            is_staff=True,
        )

        self.user_org_a = User.objects.create_user(
            email="admin@tenant-a.test",
            password="Password123!",
            is_staff=False,
        )

        self.user_org_b = User.objects.create_user(
            email="admin@tenant-b.test",
            password="Password123!",
            is_staff=False,
        )

        self.suspended_user_org_a = User.objects.create_user(
            email="suspended@tenant-a.test",
            password="Password123!",
            is_staff=False,
        )

        # Organizations
        self.org_a = Organization.objects.create(name="Organization Alpha", slug="org-alpha")
        self.org_b = Organization.objects.create(name="Organization Beta", slug="org-beta")

        # Memberships
        Membership.objects.create(
            organization=self.org_a,
            user=self.user_org_a,
            status=MembershipStatus.ACTIVE,
        )
        Membership.objects.create(
            organization=self.org_a,
            user=self.suspended_user_org_a,
            status=MembershipStatus.SUSPENDED,
        )
        Membership.objects.create(
            organization=self.org_b,
            user=self.user_org_b,
            status=MembershipStatus.ACTIVE,
        )

        # Plan
        self.plan = Plan.objects.create(
            code="pro-tier",
            name="Professional Tier",
            price_monthly=Decimal("1500.00"),
            price_yearly=Decimal("15000.00"),
            currency="ETB",
            status="ACTIVE",
        )

        # Bank Method
        self.bank_method = PaymentMethodConfig.objects.create(
            code="cbe-sec",
            name="Commercial Bank of Ethiopia",
            method_type=PaymentMethodType.BANK_TRANSFER,
            account_name="PulseDesk Security Test",
            account_number="1000998877",
            is_active=True,
            display_order=1,
        )

        # Org B Transaction and Slip
        self.tx_b = BillingService.initiate_transaction(
            organization=self.org_b,
            plan=self.plan,
            billing_cycle=BillingCycle.MONTHLY,
            payment_method_type=PaymentMethodType.BANK_TRANSFER,
            payment_method_config=self.bank_method,
            initiated_by=self.user_org_b,
        )
        self.tx_b.bank_reference = "FT-BETA-CONFIDENTIAL"
        dummy_file = SimpleUploadedFile(
            "beta_slip.pdf", b"%PDF-1.4 confidential slip", content_type="application/pdf"
        )
        self.tx_b.receipt_file = dummy_file
        self.tx_b.receipt_original_name = "beta_slip.pdf"
        self.tx_b.receipt_content_type = "application/pdf"
        self.tx_b.receipt_size = 28
        self.tx_b.save()

    # -------------------------------------------------------------------------
    # Tenant Isolation Tests
    # -------------------------------------------------------------------------

    def test_tenant_a_cannot_view_tenant_b_billing_history(self):
        """Organization A user attempting to read Organization B's history receives 404 Not Found (anti-enumeration)."""
        self.client.force_authenticate(user=self.user_org_a)
        url = f"/api/v1/organizations/{self.org_b.id}/billing/history/"
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_tenant_a_cannot_view_tenant_b_transaction_detail(self):
        """Organization A user cannot read detail of Organization B's payment transaction."""
        self.client.force_authenticate(user=self.user_org_a)
        # Attempt via Org B's URL -> 404 (non-member anti-enumeration)
        url_b = f"/api/v1/organizations/{self.org_b.id}/billing/transactions/{self.tx_b.id}/"
        response = self.client.get(url_b)
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

        # Attempt spoofing via Org A's URL with tx_b's ID -> 404 (tx not in Org A)
        url_spoofed = f"/api/v1/organizations/{self.org_a.id}/billing/transactions/{self.tx_b.id}/"
        response = self.client.get(url_spoofed)
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_tenant_a_cannot_upload_receipt_to_tenant_b_transaction(self):
        """Organization A user cannot attach or replace a receipt on Organization B's transaction."""
        self.client.force_authenticate(user=self.user_org_a)
        dummy_file = SimpleUploadedFile(
            "malicious.pdf", b"%PDF-1.4 fake payload", content_type="application/pdf"
        )

        # Via Org B's URL -> 403 (explicit permission denied)
        url = f"/api/v1/organizations/{self.org_b.id}/billing/transactions/{self.tx_b.id}/receipt/"
        response = self.client.post(url, {"receipt_file": dummy_file}, format="multipart")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

        # Spoofed via Org A's URL -> 400 (tx not found in Org A validation)
        url_spoofed = (
            f"/api/v1/organizations/{self.org_a.id}/billing/transactions/{self.tx_b.id}/receipt/"
        )
        response = self.client.post(url_spoofed, {"receipt_file": dummy_file}, format="multipart")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_tenant_a_cannot_download_tenant_b_receipt_slip(self):
        """Organization A user cannot stream or download Organization B's deposit slip."""
        self.client.force_authenticate(user=self.user_org_a)
        url = f"/api/v1/organizations/{self.org_b.id}/billing/transactions/{self.tx_b.id}/receipt/"
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_tenant_a_cannot_view_tenant_b_invoices(self):
        """Organization A user cannot view Organization B's commercial invoices."""
        self.client.force_authenticate(user=self.user_org_a)
        url = f"/api/v1/organizations/{self.org_b.id}/billing/invoices/"
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    # -------------------------------------------------------------------------
    # Platform Endpoint Protection (Tenant Users Must Be Forbidden)
    # -------------------------------------------------------------------------

    def test_tenant_user_forbidden_from_platform_transactions(self):
        """Tenant users cannot access cross-tenant platform billing transactions ledger."""
        self.client.force_authenticate(user=self.user_org_a)
        response = self.client.get("/api/v1/platform/billing/transactions/")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_tenant_user_forbidden_from_platform_transaction_detail(self):
        """Tenant users cannot query single transaction detail on platform admin endpoint."""
        self.client.force_authenticate(user=self.user_org_a)
        response = self.client.get(f"/api/v1/platform/billing/transactions/{self.tx_b.id}/")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_tenant_user_forbidden_from_payment_approval(self):
        """Tenant users cannot trigger payment approval."""
        self.client.force_authenticate(user=self.user_org_a)
        url = f"/api/v1/platform/billing/transactions/{self.tx_b.id}/approve/"
        response = self.client.post(
            url, {"notes": "Unauthorized self-approval attempt."}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_tenant_user_forbidden_from_payment_rejection(self):
        """Tenant users cannot trigger payment rejection."""
        self.client.force_authenticate(user=self.user_org_a)
        url = f"/api/v1/platform/billing/transactions/{self.tx_b.id}/reject/"
        response = self.client.post(
            url, {"rejection_reason": "Malicious reject attempt."}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_tenant_user_forbidden_from_platform_receipt_streaming(self):
        """Tenant users cannot access the platform receipt stream endpoint."""
        self.client.force_authenticate(user=self.user_org_a)
        url = f"/api/v1/platform/billing/transactions/{self.tx_b.id}/receipt/"
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_tenant_user_forbidden_from_platform_reconciliation(self):
        """Tenant users cannot view platform-wide reconciliation metrics."""
        self.client.force_authenticate(user=self.user_org_a)
        response = self.client.get("/api/v1/platform/billing/reconciliation/")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_tenant_user_forbidden_from_platform_payment_methods_crud(self):
        """Tenant users cannot configure or update platform payment methods."""
        self.client.force_authenticate(user=self.user_org_a)
        response = self.client.get("/api/v1/platform/billing/payment-methods/")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

        response = self.client.post(
            "/api/v1/platform/billing/payment-methods/",
            {
                "code": "rogue-bank",
                "name": "Rogue Bank",
                "method_type": "BANK_TRANSFER",
                "account_name": "Attacker",
                "account_number": "999999",
                "is_active": True,
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    # -------------------------------------------------------------------------
    # Tenant RBAC & Suspension Tests
    # -------------------------------------------------------------------------

    def test_suspended_member_cannot_initiate_payment(self):
        """Suspended organization members receive 403 when attempting to initiate payment."""
        self.client.force_authenticate(user=self.suspended_user_org_a)
        url = f"/api/v1/organizations/{self.org_a.id}/billing/initiate/"
        response = self.client.post(
            url,
            {
                "plan_id": str(self.plan.id),
                "billing_cycle": "MONTHLY",
                "payment_method_type": "BANK_TRANSFER",
                "payment_method_config_id": str(self.bank_method.id),
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_suspended_member_cannot_upload_receipt(self):
        """Suspended organization members receive 403 when uploading receipt slip."""
        self.client.force_authenticate(user=self.suspended_user_org_a)
        url = f"/api/v1/organizations/{self.org_a.id}/billing/transactions/{self.tx_b.id}/receipt/"
        dummy_file = SimpleUploadedFile(
            "slip.pdf", b"%PDF-1.4 slip", content_type="application/pdf"
        )
        response = self.client.post(url, {"receipt_file": dummy_file}, format="multipart")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    # -------------------------------------------------------------------------
    # Anonymous Access Tests
    # -------------------------------------------------------------------------

    def test_unauthenticated_requests_are_unauthorized(self):
        """Unauthenticated requests to billing endpoints return 401 Unauthorized."""
        urls = [
            f"/api/v1/organizations/{self.org_a.id}/billing/history/",
            f"/api/v1/organizations/{self.org_a.id}/billing/initiate/",
            f"/api/v1/organizations/{self.org_a.id}/billing/payment-methods/",
            f"/api/v1/organizations/{self.org_a.id}/billing/invoices/",
            "/api/v1/platform/billing/transactions/",
            "/api/v1/platform/billing/reconciliation/",
            "/api/v1/platform/billing/payment-methods/",
        ]
        for url in urls:
            response = self.client.get(url)
            self.assertEqual(
                response.status_code,
                status.HTTP_401_UNAUTHORIZED,
                f"URL {url} did not enforce 401 for anonymous access.",
            )
