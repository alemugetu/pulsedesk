"""Unit tests for PlanService and SubscriptionService."""

from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.test import TestCase

from audit_logs.models import AuditAction, AuditLog
from organizations.models import Membership, MembershipStatus, Organization
from subscriptions.models import (
    BillingCycle,
    Plan,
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
        p1 = PlanService.create_plan({"code": "plan-1", "name": "P1", "is_default": True})
        p2 = PlanService.create_plan({"code": "plan-2", "name": "P2", "is_default": True})
        p1.refresh_from_db()
        self.assertFalse(p1.is_default)
        self.assertTrue(p2.is_default)

    def test_update_plan_fields(self):
        plan = PlanService.create_plan({"code": "tier-a", "name": "Tier A", "max_agents": 5})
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
            u = User.objects.create_user(email=f"member{i}@beta.test", password="Password123!")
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

    def test_assign_plan_with_reason_recorded_in_audit_log(self):
        sub = SubscriptionService.assign_plan(
            organization=self.org,
            plan=self.starter_plan,
            billing_cycle=BillingCycle.MONTHLY,
            reason="Upgraded per enterprise contract SLA amendment",
            operator=self.staff_user,
        )
        self.assertEqual(sub.plan, self.starter_plan)

        audit = AuditLog.objects.filter(
            organization=self.org,
            action=AuditAction.PLAN_ASSIGNED,
        ).first()
        self.assertIsNotNone(audit)
        self.assertEqual(
            audit.changes.get("reason"),
            "Upgraded per enterprise contract SLA amendment",
        )

    def test_update_subscription_status_and_cancellation(self):
        sub = SubscriptionService.assign_plan(
            organization=self.org,
            plan=self.starter_plan,
            billing_cycle=BillingCycle.MONTHLY,
            operator=self.staff_user,
        )
        self.assertEqual(sub.status, SubscriptionStatus.TRIALING)

        updated = SubscriptionService.update_subscription_status(
            organization=self.org,
            new_status=SubscriptionStatus.ACTIVE,
            cancel_at_period_end=True,
            reason="Customer requested cancellation at end of period",
            operator=self.staff_user,
        )
        self.assertEqual(updated.status, SubscriptionStatus.ACTIVE)
        self.assertTrue(updated.cancel_at_period_end)
        self.assertIsNotNone(updated.canceled_at)

        audit = AuditLog.objects.filter(
            organization=self.org,
            action=AuditAction.PLAN_CHANGED,
        ).first()
        self.assertIsNotNone(audit)
        self.assertEqual(audit.changes.get("status"), SubscriptionStatus.ACTIVE)
        self.assertEqual(
            audit.changes.get("reason"),
            "Customer requested cancellation at end of period",
        )

    def test_expire_overdue_trials_task(self):
        from datetime import timedelta

        from django.utils import timezone

        from subscriptions.tasks import expire_overdue_trials

        sub = SubscriptionService.assign_plan(
            organization=self.org,
            plan=self.starter_plan,
            billing_cycle=BillingCycle.MONTHLY,
            operator=self.staff_user,
        )
        self.assertEqual(sub.status, SubscriptionStatus.TRIALING)

        # Set trial_end to past
        past = timezone.now() - timedelta(days=2)
        sub.trial_end = past
        sub.save(update_fields=["trial_end"])

        result = expire_overdue_trials()
        self.assertGreaterEqual(result["expired"], 1)

        sub.refresh_from_db()
        self.assertEqual(sub.status, SubscriptionStatus.EXPIRED)

    def test_starter_free_plan_is_active_by_default_and_never_trialing(self):
        real_starter = Plan.objects.get(code="starter")
        sub = SubscriptionService.assign_plan(
            organization=self.org,
            plan=real_starter,
            operator=self.staff_user,
        )
        self.assertEqual(sub.plan, real_starter)
        self.assertEqual(sub.status, SubscriptionStatus.ACTIVE)
        self.assertIsNone(sub.trial_start)
        self.assertIsNone(sub.trial_end)
        self.assertIsNone(sub.current_period_end)
        self.assertTrue(sub.is_active_or_trialing)
        self.assertFalse(sub.is_trial_active)
