"""Integration tests for tenant and platform billing API endpoints."""

from decimal import Decimal

from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from billing.models import (
    PaymentMethodConfig,
    PaymentMethodType,
    PaymentTransactionStatus,
)
from billing.services import BillingService
from organizations.models import Membership, MembershipStatus, Organization
from subscriptions.models import BillingCycle, Plan

User = get_user_model()


class BillingApiViewsTest(APITestCase):
    """Test suite for tenant billing and platform administrative billing endpoints."""

    def setUp(self):
        # Platform staff user
        self.staff_user = User.objects.create_user(
            email="platform.admin@pulsedesk.test",
            password="Password123!",
            is_staff=True,
        )
        # Tenant 1 user & org
        self.user_org1 = User.objects.create_user(
            email="owner@tenant1.test",
            password="Password123!",
            is_staff=False,
        )
        self.org1 = Organization.objects.create(name="Tenant One", slug="tenant-1")
        Membership.objects.create(
            organization=self.org1,
            user=self.user_org1,
            status=MembershipStatus.ACTIVE,
        )

        # Tenant 2 user & org (for tenant isolation tests)
        self.user_org2 = User.objects.create_user(
            email="owner@tenant2.test",
            password="Password123!",
            is_staff=False,
        )
        self.org2 = Organization.objects.create(name="Tenant Two", slug="tenant-2")
        Membership.objects.create(
            organization=self.org2,
            user=self.user_org2,
            status=MembershipStatus.ACTIVE,
        )

        # Commercial Plan
        self.plan = Plan.objects.create(
            code="growth-tier",
            name="Growth Tier",
            price_monthly=800.00,
            price_yearly=8000.00,
            currency="ETB",
            status="ACTIVE",
        )

        # Payment Methods
        self.active_method = PaymentMethodConfig.objects.create(
            code="cbe-test",
            name="Commercial Bank of Ethiopia",
            method_type=PaymentMethodType.BANK_TRANSFER,
            account_name="PulseDesk PLC",
            account_number="1000123456",
            is_active=True,
            display_order=1,
        )
        self.inactive_method = PaymentMethodConfig.objects.create(
            code="old-bank",
            name="Old Bank",
            method_type=PaymentMethodType.BANK_TRANSFER,
            is_active=False,
            display_order=99,
        )

        # URLs
        self.org1_history_url = reverse(
            "organizations:tenant_billing:history",
            kwargs={"organization_id": self.org1.id},
        )
        self.org1_initiate_url = reverse(
            "organizations:tenant_billing:initiate",
            kwargs={"organization_id": self.org1.id},
        )
        self.org1_methods_url = reverse(
            "organizations:tenant_billing:payment-methods",
            kwargs={"organization_id": self.org1.id},
        )
        self.org1_invoices_url = reverse(
            "organizations:tenant_billing:invoices",
            kwargs={"organization_id": self.org1.id},
        )
        self.platform_txs_url = reverse("platform_admin:platform_billing:transactions")
        self.platform_methods_url = reverse("platform_admin:platform_billing:payment-methods")

    def test_tenant_isolation_org1_cannot_access_org2_billing(self):
        """Rule 5: Organization users can only access their own billing records."""
        self.client.force_authenticate(user=self.user_org1)

        # Org 1 member attempts to access Org 2 billing history
        org2_history_url = reverse(
            "organizations:tenant_billing:history",
            kwargs={"organization_id": self.org2.id},
        )
        response = self.client.get(org2_history_url)
        # Expected 404 (to prevent organization enumeration) or 403
        self.assertIn(response.status_code, [status.HTTP_404_NOT_FOUND, status.HTTP_403_FORBIDDEN])

    def test_tenant_initiate_payment(self):
        self.client.force_authenticate(user=self.user_org1)
        payload = {
            "plan_id": str(self.plan.id),
            "billing_cycle": BillingCycle.MONTHLY,
            "payment_method_type": PaymentMethodType.BANK_TRANSFER,
            "payment_method_config_id": str(self.active_method.id),
            "idempotency_key": "user-checkout-key-1",
        }
        response = self.client.post(self.org1_initiate_url, data=payload, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data["tx_ref"].startswith("PD-TX-"))
        self.assertEqual(Decimal(str(response.data["amount"])), Decimal("800.00"))
        self.assertEqual(response.data["status"], PaymentTransactionStatus.PENDING)

    def test_tenant_billing_history(self):
        # Create a transaction for org 1
        tx1 = BillingService.initiate_transaction(
            organization=self.org1,
            plan=self.plan,
            billing_cycle=BillingCycle.MONTHLY,
            payment_method_type=PaymentMethodType.BANK_TRANSFER,
            initiated_by=self.user_org1,
        )
        # Create a transaction for org 2
        BillingService.initiate_transaction(
            organization=self.org2,
            plan=self.plan,
            billing_cycle=BillingCycle.MONTHLY,
            payment_method_type=PaymentMethodType.BANK_TRANSFER,
            initiated_by=self.user_org2,
        )

        self.client.force_authenticate(user=self.user_org1)
        response = self.client.get(self.org1_history_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        # Org 1 should only see its own 1 transaction, not Org 2's
        self.assertEqual(len(response.data), 1)
        self.assertEqual(response.data[0]["tx_ref"], tx1.tx_ref)

    def test_tenant_active_payment_methods_only(self):
        self.client.force_authenticate(user=self.user_org1)
        response = self.client.get(self.org1_methods_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        codes = [item["code"] for item in response.data]
        self.assertIn("cbe-test", codes)
        self.assertNotIn("old-bank", codes)  # Inactive method must not be visible to tenant

    def test_platform_admin_can_view_all_transactions(self):
        # Transaction in org 1
        tx = BillingService.initiate_transaction(
            organization=self.org1,
            plan=self.plan,
            billing_cycle=BillingCycle.MONTHLY,
            payment_method_type=PaymentMethodType.CHAPA,
            initiated_by=self.user_org1,
        )

        # Platform staff request
        self.client.force_authenticate(user=self.staff_user)
        response = self.client.get(self.platform_txs_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        tx_refs = [t["tx_ref"] for t in response.data]
        self.assertIn(tx.tx_ref, tx_refs)

    def test_non_staff_forbidden_from_platform_billing(self):
        self.client.force_authenticate(user=self.user_org1)
        response = self.client.get(self.platform_txs_url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_platform_admin_create_and_update_payment_method(self):
        self.client.force_authenticate(user=self.staff_user)

        # Create
        create_payload = {
            "code": "telebirr-merchant-test",
            "name": "Telebirr Merchant Account",
            "method_type": "TELEBIRR",
            "account_name": "PulseDesk PLC",
            "account_number": "0912345678",
            "instructions": "Transfer to merchant account 0912345678",
            "is_active": True,
            "display_order": 2,
        }
        res_create = self.client.post(self.platform_methods_url, data=create_payload, format="json")
        self.assertEqual(res_create.status_code, status.HTTP_201_CREATED)
        method_id = res_create.data["id"]

        # Update
        patch_url = reverse(
            "platform_admin:platform_billing:payment-method-detail",
            kwargs={"config_id": method_id},
        )
        res_patch = self.client.patch(
            patch_url,
            data={"account_number": "0987654321", "is_active": False},
            format="json",
        )
        self.assertEqual(res_patch.status_code, status.HTTP_200_OK)
        self.assertEqual(res_patch.data["account_number"], "0987654321")
        self.assertFalse(res_patch.data["is_active"])
