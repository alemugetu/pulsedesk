"""
Subscription domain and plan tier models for PulseDesk.
Startup Capability 03 — Platform Subscription & Plan Tier Management (Phase 03A).
"""

from typing import ClassVar

from django.db import models
from django.utils import timezone

from common.models import BaseModel
from organizations.models import Organization


class PlanStatus(models.TextChoices):
    ACTIVE = "ACTIVE", "Active"
    INACTIVE = "INACTIVE", "Inactive"
    ARCHIVED = "ARCHIVED", "Archived"


class Plan(BaseModel):
    """
    Commercial subscription tier catalog definition.

    Defines service level, pricing, seat constraints, and feature flags.
    """

    code = models.SlugField(
        max_length=50,
        unique=True,
        help_text="Unique machine-readable plan slug identifier (e.g. starter, professional).",
    )
    name = models.CharField(max_length=100)
    description = models.TextField(blank=True, default="")
    status = models.CharField(
        max_length=20,
        choices=PlanStatus.choices,
        default=PlanStatus.ACTIVE,
        help_text="Operational status: Active (available), Inactive (hidden), Archived (retired).",
    )
    price_monthly = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0.00,
        help_text="Recurring charge per month.",
    )
    price_yearly = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0.00,
        help_text="Recurring charge per year.",
    )
    currency = models.CharField(
        max_length=10,
        default="ETB",
        help_text="Billing currency code (e.g. ETB, USD).",
    )
    trial_days = models.PositiveIntegerField(
        default=14,
        help_text="Free trial duration in days for newly provisioned subscriptions; 0 for no trial.",
    )
    is_default = models.BooleanField(
        default=False,
        help_text="Designated default plan for new tenant organizations upon self-serve onboarding.",
    )

    # Entitlement & Capacity Limits
    max_agents = models.PositiveIntegerField(
        default=5,
        help_text="Maximum allowed active agent/member accounts. 0 denotes unlimited.",
    )
    max_teams = models.PositiveIntegerField(
        default=2,
        help_text="Maximum allowed departmental teams. 0 denotes unlimited.",
    )
    feature_flags = models.JSONField(
        default=dict,
        blank=True,
        help_text="Granular feature entitlements dict (e.g. {'custom_sla': true, 'export_reports': true}).",
    )
    features_list = models.JSONField(
        default=list,
        blank=True,
        help_text="User-facing feature capability bullet points for marketing display and plan comparison.",
    )

    class Meta:
        db_table = "subscription_plans"
        verbose_name = "Subscription Plan"
        verbose_name_plural = "Subscription Plans"
        ordering: ClassVar = ["price_monthly", "name"]
        indexes: ClassVar = [
            models.Index(fields=["code"]),
            models.Index(fields=["status"]),
            models.Index(fields=["is_default"]),
        ]

    def __str__(self) -> str:
        return f"{self.name} ({self.code})"


class SubscriptionStatus(models.TextChoices):
    TRIALING = "TRIALING", "Trialing"
    ACTIVE = "ACTIVE", "Active"
    PAST_DUE = "PAST_DUE", "Past Due"
    CANCELED = "CANCELED", "Canceled"
    EXPIRED = "EXPIRED", "Expired"


class BillingCycle(models.TextChoices):
    MONTHLY = "MONTHLY", "Monthly"
    YEARLY = "YEARLY", "Yearly"


class Subscription(BaseModel):
    """
    Tenant organization subscription state and lifecycle.

    Establishes the binding between a customer Organization and its active Plan tier.
    """

    organization = models.OneToOneField(
        Organization,
        on_delete=models.CASCADE,
        related_name="subscription",
        help_text="The tenant organization holding this subscription.",
    )
    plan = models.ForeignKey(
        Plan,
        on_delete=models.PROTECT,
        related_name="subscriptions",
        help_text="The assigned plan tier governing entitlements and capacity limits.",
    )
    status = models.CharField(
        max_length=20,
        choices=SubscriptionStatus.choices,
        default=SubscriptionStatus.TRIALING,
        help_text="Lifecycle state of the subscription.",
    )
    billing_cycle = models.CharField(
        max_length=20,
        choices=BillingCycle.choices,
        default=BillingCycle.MONTHLY,
    )
    trial_start = models.DateTimeField(null=True, blank=True)
    trial_end = models.DateTimeField(null=True, blank=True)
    current_period_start = models.DateTimeField(null=True, blank=True)
    current_period_end = models.DateTimeField(null=True, blank=True)
    cancel_at_period_end = models.BooleanField(
        default=False,
        help_text="Flag indicating whether cancellation takes effect when the current period concludes.",
    )
    canceled_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "organization_subscriptions"
        verbose_name = "Organization Subscription"
        verbose_name_plural = "Organization Subscriptions"
        indexes: ClassVar = [
            models.Index(fields=["status"]),
            models.Index(fields=["current_period_end"]),
            models.Index(fields=["trial_end"]),
        ]

    def __str__(self) -> str:
        return f"{self.organization.name} -> {self.plan.name} ({self.status})"

    @property
    def is_active_or_trialing(self) -> bool:
        """Return True if the subscription is actively operational."""
        if self.status == SubscriptionStatus.TRIALING:
            return self.is_trial_active
        return self.status == SubscriptionStatus.ACTIVE

    @property
    def is_trial_active(self) -> bool:
        """Return True if currently in a valid trial period."""
        if self.status != SubscriptionStatus.TRIALING or not self.trial_end:
            return False
        return timezone.now() < self.trial_end

    @property
    def days_remaining_in_trial(self) -> int:
        """Return the integer count of whole days remaining in trial."""
        if not self.is_trial_active or not self.trial_end:
            return 0
        diff = self.trial_end - timezone.now()
        return max(0, diff.days)
