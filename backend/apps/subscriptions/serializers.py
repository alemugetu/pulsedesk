"""
Serializers for subscription and plan catalog domain.
Startup Capability 03 — Platform Subscription & Plan Tier Management (Phase 03A).
"""

from decimal import Decimal
from typing import ClassVar

from drf_spectacular.utils import extend_schema_field
from organizations.models import Membership, MembershipStatus
from rest_framework import serializers
from subscriptions.models import (
    BillingCycle,
    Plan,
    PlanStatus,
    Subscription,
    SubscriptionStatus,
)


class PlanSerializer(serializers.ModelSerializer):
    """Full representation of a subscription plan catalog item."""

    active_subscriptions_count = serializers.SerializerMethodField()

    class Meta:
        model = Plan
        fields: ClassVar = [
            "id",
            "code",
            "name",
            "description",
            "status",
            "price_monthly",
            "price_yearly",
            "currency",
            "trial_days",
            "is_default",
            "max_agents",
            "max_teams",
            "feature_flags",
            "features_list",
            "active_subscriptions_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields: ClassVar = [
            "id",
            "created_at",
            "updated_at",
            "active_subscriptions_count",
        ]

    @extend_schema_field(serializers.IntegerField)
    def get_active_subscriptions_count(self, obj: Plan) -> int:
        """Count active or trialing organizations subscribed to this plan."""
        if hasattr(obj, "active_subscriptions_count"):
            return obj.active_subscriptions_count
        return obj.subscriptions.filter(
            status__in=[SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING]
        ).count()


class PlanCreateSerializer(serializers.Serializer):
    """Input serializer for creating a new subscription plan."""

    code = serializers.SlugField(max_length=50, required=True)
    name = serializers.CharField(max_length=100, required=True)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    status = serializers.ChoiceField(
        choices=PlanStatus.choices, default=PlanStatus.ACTIVE
    )
    price_monthly = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal("0.00"),
        min_value=Decimal("0.00"),
    )
    price_yearly = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal("0.00"),
        min_value=Decimal("0.00"),
    )
    currency = serializers.CharField(max_length=10, default="ETB")
    trial_days = serializers.IntegerField(default=14, min_value=0)
    is_default = serializers.BooleanField(default=False)
    max_agents = serializers.IntegerField(default=5, min_value=0)
    max_teams = serializers.IntegerField(default=2, min_value=0)
    feature_flags = serializers.DictField(required=False, default=dict)
    features_list = serializers.ListField(
        child=serializers.CharField(), required=False, default=list
    )

    def validate_code(self, value: str) -> str:
        clean_code = value.strip().lower()
        if not clean_code:
            raise serializers.ValidationError("Plan code cannot be empty.")
        if Plan.objects.filter(code=clean_code).exists():
            raise serializers.ValidationError(
                f"Plan code '{clean_code}' already exists."
            )
        return clean_code

    def validate_currency(self, value: str) -> str:
        return value.strip().upper()


class PlanUpdateSerializer(serializers.Serializer):
    """Input serializer for updating an existing subscription plan."""

    name = serializers.CharField(max_length=100, required=False)
    description = serializers.CharField(required=False, allow_blank=True)
    status = serializers.ChoiceField(choices=PlanStatus.choices, required=False)
    price_monthly = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        required=False,
        min_value=Decimal("0.00"),
    )
    price_yearly = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        required=False,
        min_value=Decimal("0.00"),
    )
    currency = serializers.CharField(max_length=10, required=False)
    trial_days = serializers.IntegerField(required=False, min_value=0)
    is_default = serializers.BooleanField(required=False)
    max_agents = serializers.IntegerField(required=False, min_value=0)
    max_teams = serializers.IntegerField(required=False, min_value=0)
    feature_flags = serializers.DictField(required=False)
    features_list = serializers.ListField(child=serializers.CharField(), required=False)

    def validate_currency(self, value: str) -> str:
        return value.strip().upper()


class PlanStatusActionSerializer(serializers.Serializer):
    """Input serializer for transitioning plan status."""

    status = serializers.ChoiceField(choices=PlanStatus.choices, required=True)


class SubscriptionSerializer(serializers.ModelSerializer):
    """Detailed representation of an organization's subscription."""

    organization_id = serializers.UUIDField(source="organization.id", read_only=True)
    organization_name = serializers.CharField(
        source="organization.name", read_only=True
    )
    organization_slug = serializers.CharField(
        source="organization.slug", read_only=True
    )
    plan = PlanSerializer(read_only=True)
    is_trial_active = serializers.BooleanField(read_only=True)
    days_remaining_in_trial = serializers.IntegerField(read_only=True)
    seat_usage = serializers.SerializerMethodField()

    class Meta:
        model = Subscription
        fields: ClassVar = [
            "id",
            "organization_id",
            "organization_name",
            "organization_slug",
            "plan",
            "status",
            "billing_cycle",
            "trial_start",
            "trial_end",
            "is_trial_active",
            "days_remaining_in_trial",
            "current_period_start",
            "current_period_end",
            "cancel_at_period_end",
            "canceled_at",
            "seat_usage",
            "created_at",
            "updated_at",
        ]
        read_only_fields: ClassVar = fields

    @extend_schema_field(serializers.DictField)
    def get_seat_usage(self, obj: Subscription) -> dict:
        """Calculate member capacity and remaining seat availability."""
        active_members_count = Membership.objects.filter(
            organization=obj.organization,
            status=MembershipStatus.ACTIVE,
        ).count()
        max_agents = obj.plan.max_agents
        seats_available = (
            max(0, max_agents - active_members_count) if max_agents > 0 else None
        )
        return {
            "active_members_count": active_members_count,
            "max_agents": max_agents,
            "seats_available": seats_available,
            "is_unlimited": max_agents == 0,
        }


class AssignPlanSerializer(serializers.Serializer):
    """Input serializer for assigning or overriding an organization's subscription plan."""

    plan_id = serializers.UUIDField(required=False, allow_null=True)
    plan_code = serializers.CharField(required=False, allow_blank=True)
    billing_cycle = serializers.ChoiceField(
        choices=BillingCycle.choices, default=BillingCycle.MONTHLY
    )
    trial_days = serializers.IntegerField(required=False, allow_null=True, min_value=0)
    reason = serializers.CharField(
        required=False,
        allow_blank=True,
        default="",
        max_length=500,
        help_text="Optional administrative audit reason for changing the plan.",
    )

    def validate(self, attrs):
        plan_id = attrs.get("plan_id")
        plan_code = attrs.get("plan_code")
        if not plan_id and not plan_code:
            raise serializers.ValidationError(
                "Either plan_id or plan_code must be provided."
            )
        return attrs


class SubscriptionStatusUpdateSerializer(serializers.Serializer):
    """Input serializer for updating an organization's subscription status or cancellation."""

    status = serializers.ChoiceField(choices=SubscriptionStatus.choices, required=False)
    cancel_at_period_end = serializers.BooleanField(required=False)
    reason = serializers.CharField(
        required=False,
        allow_blank=True,
        default="",
        max_length=500,
        help_text="Optional administrative audit reason for updating status.",
    )

    def validate(self, attrs):
        if "status" not in attrs and "cancel_at_period_end" not in attrs:
            raise serializers.ValidationError(
                "Either 'status' or 'cancel_at_period_end' must be specified."
            )
        return attrs


class TenantEntitlementSerializer(serializers.Serializer):
    """Output serializer representing an organization's active entitlements and limits."""

    organization_id = serializers.CharField()
    organization_name = serializers.CharField()
    is_active = serializers.BooleanField()
    subscription = serializers.DictField(allow_null=True)
    plan = serializers.DictField(allow_null=True)
    seats = serializers.DictField()
    teams = serializers.DictField()
    features = serializers.DictField()
    evaluated_at = serializers.CharField()
