"""Unit tests for Subscription and Plan models."""

from decimal import Decimal
from datetime import timedelta

from django.core.exceptions import ValidationError
from django.db import IntegrityError
from django.test import TestCase
from django.utils import timezone
from organizations.models import Organization
from subscriptions.models import (
    BillingCycle,
    Plan,
    PlanStatus,
    Subscription,
    SubscriptionStatus,
)


class PlanModelTest(TestCase):
    """Test suite for Plan model attributes, constraints, and defaults."""

    def test_create_plan_defaults(self):
        plan = Plan.objects.create(
            code="growth",
            name="Growth Plan",
        )
        self.assertEqual(plan.status, PlanStatus.ACTIVE)
        self.assertEqual(plan.price_monthly, Decimal("0.00"))
        self.assertEqual(plan.price_yearly, Decimal("0.00"))
        self.assertEqual(plan.currency, "ETB")
        self.assertEqual(plan.trial_days, 14)
        self.assertFalse(plan.is_default)
        self.assertEqual(plan.max_agents, 5)
        self.assertEqual(plan.max_teams, 2)
        self.assertEqual(plan.feature_flags, {})
        self.assertEqual(plan.features_list, [])
        self.assertEqual(str(plan), "Growth Plan (growth)")

    def test_unique_code_constraint(self):
        Plan.objects.create(code="custom-tier", name="Custom 1")
        with self.assertRaises(IntegrityError):
            Plan.objects.create(code="custom-tier", name="Custom 2")


class SubscriptionModelTest(TestCase):
    """Test suite for Subscription model lifecycle properties."""

    def setUp(self):
        self.org = Organization.objects.create(name="Acme Inc", slug="acme-inc")
        self.plan = Plan.objects.create(
            code="test-plan",
            name="Test Plan",
            max_agents=10,
            trial_days=14,
        )

    def test_create_subscription(self):
        now = timezone.now()
        sub = Subscription.objects.create(
            organization=self.org,
            plan=self.plan,
            status=SubscriptionStatus.TRIALING,
            trial_start=now,
            trial_end=now + timedelta(days=14),
        )
        self.assertTrue(sub.is_active_or_trialing)
        self.assertTrue(sub.is_trial_active)
        self.assertGreaterEqual(sub.days_remaining_in_trial, 13)

    def test_one_to_one_organization_constraint(self):
        Subscription.objects.create(
            organization=self.org,
            plan=self.plan,
        )
        with self.assertRaises(IntegrityError):
            Subscription.objects.create(
                organization=self.org,
                plan=self.plan,
            )

    def test_expired_trial_property(self):
        past = timezone.now() - timedelta(days=5)
        sub = Subscription.objects.create(
            organization=self.org,
            plan=self.plan,
            status=SubscriptionStatus.TRIALING,
            trial_start=past - timedelta(days=14),
            trial_end=past,
        )
        self.assertFalse(sub.is_trial_active)
        self.assertEqual(sub.days_remaining_in_trial, 0)
