"""
Unit and integration tests for EntitlementService and tenant quota enforcement.
Startup Capability 03 — Phase 03C: Tenant Entitlement Enforcement.
"""

from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from organizations.models import (
    Membership,
    MembershipStatus,
    Organization,
    OrganizationStatus,
    Role,
)
from organizations.services import OrganizationService, RBACService
from sla.services import SLAPolicyService
from subscriptions.entitlements import EntitlementService
from subscriptions.exceptions import EntitlementLimitExceeded, FeatureNotEntitled
from subscriptions.models import BillingCycle, Plan
from subscriptions.services import SubscriptionService

User = get_user_model()


class EntitlementServiceTest(TestCase):
    """Test suite for central EntitlementService methods and assertions."""

    def setUp(self):
        self.owner = User.objects.create_user(
            email="owner@testcorp.com",
            password="Password123!",
        )
        self.org = Organization.objects.create(
            name="Test Corp",
            slug="test-corp",
            status=OrganizationStatus.ACTIVE,
        )
        RBACService.seed_system_roles(self.org)
        self.owner_role = Role.objects.get(
            organization=self.org,
            slug="organization-owner",
        )
        Membership.objects.create(
            user=self.owner,
            organization=self.org,
            role=self.owner_role,
            status=MembershipStatus.ACTIVE,
        )

        # Starter Plan: 2 seats, no custom SLA, no report exports
        self.starter_plan = Plan.objects.create(
            code="starter-test",
            name="Starter Test",
            max_agents=2,
            max_teams=1,
            price_monthly=Decimal("10.00"),
            price_yearly=Decimal("100.00"),
            currency="ETB",
            trial_days=14,
            feature_flags={
                "custom_sla": False,
                "export_reports": False,
            },
        )

        # Pro Plan: 10 seats, custom SLA enabled, report exports enabled
        self.pro_plan = Plan.objects.create(
            code="pro-test",
            name="Pro Test",
            max_agents=10,
            max_teams=5,
            price_monthly=Decimal("50.00"),
            price_yearly=Decimal("500.00"),
            currency="ETB",
            trial_days=14,
            feature_flags={
                "custom_sla": True,
                "export_reports": True,
            },
        )

        SubscriptionService.assign_plan(
            organization=self.org,
            plan=self.starter_plan,
            billing_cycle=BillingCycle.MONTHLY,
            operator=self.owner,
        )

    def test_get_entitlements_structure(self):
        entitlements = EntitlementService.get_entitlements(self.org)
        self.assertEqual(entitlements["organization_id"], str(self.org.id))
        self.assertEqual(entitlements["plan"]["code"], "starter-test")
        self.assertTrue(entitlements["is_active"])
        self.assertEqual(entitlements["seats"]["current"], 1)
        self.assertEqual(entitlements["seats"]["limit"], 2)
        self.assertEqual(entitlements["seats"]["remaining"], 1)
        self.assertFalse(entitlements["seats"]["is_limit_reached"])
        self.assertFalse(entitlements["features"]["custom_sla"])
        self.assertFalse(entitlements["features"]["export_reports"])

    def test_seat_limit_prevents_adding_members_when_full(self):
        # 1 active member currently (owner). Adding 1 more should fill the quota of 2.
        user2 = User.objects.create_user(
            email="user2@testcorp.com",
            password="Password123!",
        )
        actor_membership = self.org.memberships.get(user=self.owner)
        m2 = OrganizationService.add_member(
            organization=self.org,
            user=user2,
            actor_membership=actor_membership,
        )
        self.assertEqual(m2.status, MembershipStatus.ACTIVE)

        # Active seats is now 2/2. Adding user3 must raise EntitlementLimitExceeded.
        user3 = User.objects.create_user(
            email="user3@testcorp.com",
            password="Password123!",
        )
        with self.assertRaises(EntitlementLimitExceeded) as ctx:
            OrganizationService.add_member(
                organization=self.org,
                user=user3,
                actor_membership=actor_membership,
            )
        self.assertEqual(ctx.exception.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(ctx.exception.detail["code"], "SEAT_LIMIT_EXCEEDED")
        self.assertEqual(int(ctx.exception.detail["limit"]), 2)
        self.assertEqual(int(ctx.exception.detail["current_count"]), 2)

    def test_seat_limit_prevents_reactivating_member_when_full(self):
        actor_membership = self.org.memberships.get(user=self.owner)

        # Add user2
        user2 = User.objects.create_user(
            email="user2@testcorp.com",
            password="Password123!",
        )
        m2 = OrganizationService.add_member(
            organization=self.org,
            user=user2,
            actor_membership=actor_membership,
        )

        # Suspend user2 so active seats drops to 1
        OrganizationService.update_member_status(
            membership=m2,
            status=MembershipStatus.SUSPENDED,
            actor_membership=actor_membership,
        )
        self.assertEqual(m2.status, MembershipStatus.SUSPENDED)

        # Add user3 into the available seat (now active seats = 2)
        user3 = User.objects.create_user(
            email="user3@testcorp.com",
            password="Password123!",
        )
        OrganizationService.add_member(
            organization=self.org,
            user=user3,
            actor_membership=actor_membership,
        )

        # Attempting to reactivate user2 while at capacity (2 active) must fail
        with self.assertRaises(EntitlementLimitExceeded) as ctx:
            OrganizationService.update_member_status(
                membership=m2,
                status=MembershipStatus.ACTIVE,
                actor_membership=actor_membership,
            )
        self.assertEqual(ctx.exception.detail["code"], "SEAT_LIMIT_EXCEEDED")

    def test_feature_gate_custom_sla_rejected_on_starter_plan(self):
        actor_membership = self.org.memberships.get(user=self.owner)

        # Starter plan has custom_sla: False -> Must raise FeatureNotEntitled
        with self.assertRaises(FeatureNotEntitled) as ctx:
            SLAPolicyService.create_sla_policy(
                organization=self.org,
                actor_membership=actor_membership,
                name="Gold SLA",
            )
        self.assertEqual(ctx.exception.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(ctx.exception.detail["code"], "FEATURE_NOT_INCLUDED")
        self.assertEqual(ctx.exception.detail["feature"], "custom_sla")

    def test_feature_gate_custom_sla_allowed_after_upgrade_to_pro(self):
        actor_membership = self.org.memberships.get(user=self.owner)

        # Upgrade organization to Pro Plan
        SubscriptionService.assign_plan(
            organization=self.org,
            plan=self.pro_plan,
            billing_cycle=BillingCycle.MONTHLY,
            operator=self.owner,
        )

        # Now creating SLA policy succeeds
        policy = SLAPolicyService.create_sla_policy(
            organization=self.org,
            actor_membership=actor_membership,
            name="Platinum Enterprise SLA",
        )
        self.assertIsNotNone(policy)
        self.assertEqual(policy.name, "Platinum Enterprise SLA")


class TenantSubscriptionAPITest(TestCase):
    """Integration test suite for GET /api/v1/organizations/<id>/subscription/."""

    def setUp(self):
        self.client = APIClient()
        self.owner = User.objects.create_user(
            email="tenant.owner@pulse.test",
            password="Password123!",
        )
        self.outsider = User.objects.create_user(
            email="outsider@pulse.test",
            password="Password123!",
        )
        self.org = Organization.objects.create(
            name="Acme Systems",
            slug="acme-systems",
            status=OrganizationStatus.ACTIVE,
        )
        RBACService.seed_system_roles(self.org)
        self.owner_role = Role.objects.get(
            organization=self.org,
            slug="organization-owner",
        )
        Membership.objects.create(
            user=self.owner,
            organization=self.org,
            role=self.owner_role,
            status=MembershipStatus.ACTIVE,
        )

        self.plan = Plan.objects.create(
            code="standard",
            name="Standard Plan",
            max_agents=5,
            max_teams=2,
            price_monthly=Decimal("25.00"),
            price_yearly=Decimal("250.00"),
            currency="ETB",
            trial_days=14,
            feature_flags={
                "custom_sla": True,
                "export_reports": False,
            },
        )
        SubscriptionService.assign_plan(
            organization=self.org,
            plan=self.plan,
            billing_cycle=BillingCycle.MONTHLY,
            operator=self.owner,
        )

        self.url = f"/api/v1/organizations/{self.org.id}/subscription/"

    def test_unauthenticated_request_returns_401(self):
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_non_member_request_returns_404(self):
        self.client.force_authenticate(user=self.outsider)
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_member_request_returns_200_with_entitlements(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        data = response.json()
        self.assertEqual(data["organization_id"], str(self.org.id))
        self.assertEqual(data["plan"]["code"], "standard")
        self.assertTrue(data["is_active"])
        self.assertEqual(data["seats"]["current"], 1)
        self.assertEqual(data["seats"]["limit"], 5)
        self.assertEqual(data["seats"]["remaining"], 4)
        self.assertFalse(data["seats"]["is_limit_reached"])
        self.assertTrue(data["features"]["custom_sla"])
        self.assertFalse(data["features"]["export_reports"])
