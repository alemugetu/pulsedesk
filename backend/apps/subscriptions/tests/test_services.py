"""Unit tests for PlanService and SubscriptionService."""

from decimal import Decimal

from audit_logs.models import AuditAction, AuditLog
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.test import TestCase
from organizations.models import Membership, MembershipStatus, Organization
from subscriptions.models import (
    BillingCycle,
    PlanStatus,
    SubscriptionStatus,
)
from subscriptions.services import PlanService, SubscriptionService

User = get_user_model()


class PlanServiceTest(TestCase):
    """Test suite for PlanService business logic."""

    def setUp(self):
        self.staff_user = User.objects.create_user(
            email="staff@pulsedesk.test",
            password="Password123!",
            is_staff=True,
        )

    def test_create_plan_success(self):
        plan = PlanService.create_plan(
            {
                "code": "starter-custom",
                "name": "Starter Custom",
                "price_monthly": 100.00,
                "max_agents": 5,
                "is_default": True,
            },
            operator=self.staff_user,
        )
        self.assertEqual(plan.code, "starter-custom")
        self.assertEqual(plan.price_monthly, Decimal("100.00"))
        self.assertTrue(plan.is_default)

    def test_create_plan_duplicate_code_fails(self):
        PlanService.create_plan({"code": "duplicate", "name": "Plan 1"})
        with self.assertRaises(ValidationError) as ctx:
            PlanService.create_plan({"code": "duplicate", "name": "Plan 2"})
        self.assertIn("already exists", str(ctx.exception))

    def test_single_default_plan_enforcement(self):
        p1 = PlanService.create_plan(
            {"code": "plan-1", "name": "P1", "is_default": True}
        )
        p2 = PlanService.create_plan(
            {"code": "plan-2", "name": "P2", "is_default": True}
        )
        p1.refresh_from_db()
        self.assertFalse(p1.is_default)
        self.assertTrue(p2.is_default)

    def test_update_plan_fields(self):
        plan = PlanService.create_plan(
            {"code": "tier-a", "name": "Tier A", "max_agents": 5}
        )
        updated = PlanService.update_plan(
            str(plan.id),
            {"name": "Tier A Renovated", "max_agents": 10},
            operator=self.staff_user,
        )
        self.assertEqual(updated.name, "Tier A Renovated")
        self.assertEqual(updated.max_agents, 10)

    def test_archived_plan_cannot_be_reopened(self):
        plan = PlanService.create_plan({"code": "retired", "name": "Retired"})
        PlanService.transition_plan_status(str(plan.id), PlanStatus.ARCHIVED)

        with self.assertRaises(ValidationError):
            PlanService.transition_plan_status(str(plan.id), PlanStatus.ACTIVE)


class SubscriptionServiceTest(TestCase):
    """Test suite for SubscriptionService assignment and seat limits."""

    def setUp(self):
        self.staff_user = User.objects.create_user(
            email="platform.admin@pulsedesk.test",
            password="Password123!",
            is_staff=True,
        )
        self.org = Organization.objects.create(name="Beta Corp", slug="beta-corp")
        self.starter_plan = PlanService.create_plan(
            {
                "code": "starter-svc",
                "name": "Starter",
                "max_agents": 2,
                "trial_days": 14,
            }
        )
        self.enterprise_plan = PlanService.create_plan(
            {
                "code": "enterprise-svc",
                "name": "Enterprise",
                "max_agents": 0,  # unlimited
                "trial_days": 0,
            }
        )

    def test_assign_plan_with_trial_and_audit_log(self):
        sub = SubscriptionService.assign_plan(
            organization=self.org,
            plan=self.starter_plan,
            billing_cycle=BillingCycle.MONTHLY,
            operator=self.staff_user,
        )
        self.assertEqual(sub.plan, self.starter_plan)
        self.assertEqual(sub.status, SubscriptionStatus.TRIALING)
        self.assertIsNotNone(sub.trial_end)

        # Verify audit log was recorded
        audit = AuditLog.objects.filter(
            organization=self.org,
            action=AuditAction.PLAN_ASSIGNED,
        ).first()
        self.assertIsNotNone(audit)
        self.assertEqual(audit.changes.get("plan_code"), "starter-svc")

    def test_capacity_validation_prevents_downgrade(self):
        # Create 3 active members in the org
        for i in range(3):
            u = User.objects.create_user(
                email=f"member{i}@beta.test", password="Password123!"
            )
            Membership.objects.create(
                organization=self.org,
                user=u,
                status=MembershipStatus.ACTIVE,
            )

        # starter_plan allows at most 2 agents -> should raise ValidationError
        with self.assertRaises(ValidationError) as ctx:
            SubscriptionService.assign_plan(
                organization=self.org,
                plan=self.starter_plan,
                operator=self.staff_user,
            )
        self.assertIn("permits at most 2 agent seats", str(ctx.exception))
