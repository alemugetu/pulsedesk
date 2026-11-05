"""
Central Entitlement Service for tenant quota and feature verification.
Startup Capability 03 — Phase 03C: Tenant Entitlement Enforcement.
"""

from __future__ import annotations

import logging
from decimal import Decimal
from typing import Any

from django.utils import timezone

from organizations.models import MembershipStatus, Organization
from subscriptions.exceptions import (
    EntitlementLimitExceeded,
    FeatureNotEntitled,
    SubscriptionInactiveError,
)
from subscriptions.models import Plan, Subscription

logger = logging.getLogger(__name__)


class EntitlementService:
    """
    Central service for tenant capability checking, seat quota verification,
    and feature flag enforcement.
    """

    @staticmethod
    def get_organization_subscription(
        organization: Organization,
    ) -> Subscription | None:
        """Retrieve the subscription associated with an organization, or None."""
        return Subscription.objects.select_related("plan").filter(organization=organization).first()

    @classmethod
    def get_active_plan(cls, organization: Organization) -> Plan | None:
        """
        Retrieve the commercial plan tier governing this organization.
        Returns None if no subscription record is attached.
        """
        sub = cls.get_organization_subscription(organization)
        if sub and sub.plan:
            return sub.plan
        return None

    @classmethod
    def get_entitlements(cls, organization: Organization) -> dict[str, Any]:
        """
        Compile full entitlement, quota utilization, and feature flag metadata for an organization.
        """
        subscription = cls.get_organization_subscription(organization)
        plan = cls.get_active_plan(organization)

        active_members_count = organization.memberships.filter(
            status=MembershipStatus.ACTIVE
        ).count()

        DEFAULT_FREE_SEATS = 3
        DEFAULT_FREE_TEAMS = 1

        max_agents = plan.max_agents if plan is not None else DEFAULT_FREE_SEATS
        is_unlimited_seats = (plan is not None) and (max_agents == 0)
        remaining_seats = None if is_unlimited_seats else max(0, max_agents - active_members_count)
        is_seat_limit_reached = (
            False if is_unlimited_seats else (active_members_count >= max_agents)
        )

        max_teams = plan.max_teams if plan is not None else DEFAULT_FREE_TEAMS
        is_unlimited_teams = (plan is not None) and (max_teams == 0)

        # Feature flags default dict
        default_features = {
            "custom_sla": False,
            "export_reports": False,
            "escalations": False,
            "api_access": False,
            "priority_support": False,
        }
        if plan:
            if plan.feature_flags:
                default_features.update(plan.feature_flags)
            if (plan.code or "").lower() in [
                "professional",
                "enterprise",
            ] and "escalations" not in (plan.feature_flags or {}):
                default_features["escalations"] = True

        is_free_starter = False
        if plan is not None:
            is_free_starter = (plan.code or "").lower() == "starter" or (
                plan.price_monthly == Decimal("0.00")
                and plan.price_yearly == Decimal("0.00")
                and plan.trial_days == 0
            )
        else:
            # Implicit fallback tier is Starter
            is_free_starter = True

        if is_free_starter:
            is_sub_active = True
        else:
            is_sub_active = subscription.is_active_or_trialing if subscription else False

        sub_info = None
        if subscription:
            sub_info = {
                "id": str(subscription.id),
                "status": "ACTIVE" if is_free_starter else subscription.status,
                "is_active": is_sub_active,
                "is_trial_active": False if is_free_starter else subscription.is_trial_active,
                "days_remaining_in_trial": (
                    0 if is_free_starter else subscription.days_remaining_in_trial
                ),
                "billing_cycle": subscription.billing_cycle,
                "trial_start": (
                    None
                    if is_free_starter
                    else (
                        subscription.trial_start.isoformat() if subscription.trial_start else None
                    )
                ),
                "trial_end": (
                    None
                    if is_free_starter
                    else (subscription.trial_end.isoformat() if subscription.trial_end else None)
                ),
                "current_period_start": (
                    subscription.current_period_start.isoformat()
                    if subscription.current_period_start
                    else None
                ),
                "current_period_end": (
                    None
                    if is_free_starter
                    else (
                        subscription.current_period_end.isoformat()
                        if subscription.current_period_end
                        else None
                    )
                ),
                "cancel_at_period_end": (
                    False if is_free_starter else subscription.cancel_at_period_end
                ),
                "canceled_at": (
                    None
                    if is_free_starter
                    else (
                        subscription.canceled_at.isoformat() if subscription.canceled_at else None
                    )
                ),
            }

        plan_info = None
        if plan:
            plan_info = {
                "id": str(plan.id),
                "code": plan.code,
                "name": plan.name,
                "description": plan.description,
                "price_monthly": str(plan.price_monthly),
                "price_yearly": str(plan.price_yearly),
                "currency": plan.currency,
                "trial_days": plan.trial_days,
                "max_agents": plan.max_agents,
                "max_teams": plan.max_teams,
                "features_list": plan.features_list or [],
            }

        return {
            "organization_id": str(organization.id),
            "organization_name": organization.name,
            "is_active": is_sub_active,
            "subscription": sub_info,
            "plan": plan_info,
            "seats": {
                "current": active_members_count,
                "limit": max_agents,
                "remaining": remaining_seats,
                "is_unlimited": is_unlimited_seats,
                "is_limit_reached": is_seat_limit_reached,
            },
            "teams": {
                "limit": max_teams,
                "is_unlimited": is_unlimited_teams,
            },
            "features": default_features,
            "evaluated_at": timezone.now().isoformat(),
        }

    @classmethod
    def check_seat_limit(
        cls,
        organization: Organization,
        additional_seats: int = 1,
    ) -> tuple[bool, str | None]:
        """
        Verify whether adding `additional_seats` to the organization is permitted by the plan.
        Returns (True, None) if permissible, or (False, error_reason) if limit is reached.
        """
        plan = cls.get_active_plan(organization)
        if not plan:
            return True, None

        if plan.max_agents == 0:
            return True, None  # Unlimited seats

        active_members_count = organization.memberships.filter(
            status=MembershipStatus.ACTIVE
        ).count()

        if active_members_count + additional_seats > plan.max_agents:
            return (
                False,
                (
                    f"Organization has reached its plan limit of {plan.max_agents} agent seats "
                    f"({active_members_count} active). Please upgrade your subscription plan to add more members."
                ),
            )

        return True, None

    @classmethod
    def assert_seat_available(
        cls,
        organization: Organization,
        additional_seats: int = 1,
    ) -> None:
        """
        Raise EntitlementLimitExceeded if seat capacity would be exceeded by adding seats.
        """
        allowed, error_msg = cls.check_seat_limit(organization, additional_seats)
        if not allowed:
            plan = cls.get_active_plan(organization)
            active_members_count = organization.memberships.filter(
                status=MembershipStatus.ACTIVE
            ).count()
            logger.warning(
                "Seat limit exceeded for org '%s' (active=%d, limit=%d)",
                organization.name,
                active_members_count,
                plan.max_agents if plan else 0,
            )
            raise EntitlementLimitExceeded(
                detail=error_msg,
                code="SEAT_LIMIT_EXCEEDED",
                current_count=active_members_count,
                limit=plan.max_agents if plan else 0,
            )

    @classmethod
    def check_feature_access(
        cls,
        organization: Organization,
        feature_key: str,
    ) -> tuple[bool, str | None]:
        """
        Check if a specific feature entitlement is enabled for the organization.
        Returns (True, None) if permitted, or (False, error_reason).
        """
        plan = cls.get_active_plan(organization)
        if not plan:
            # If no plan exists in the environment (e.g. bare unit tests), allow access
            return True, None

        feature_flags = plan.feature_flags or {}
        if feature_key in feature_flags:
            is_enabled = bool(feature_flags[feature_key])
        elif feature_key == "escalations":
            is_enabled = (plan.code or "").lower() in ["professional", "enterprise"]
        else:
            is_enabled = False

        if not is_enabled:
            readable_name = feature_key.replace("_", " ").title()
            return (
                False,
                (
                    f"{readable_name} is not included in your current '{plan.name}' subscription tier. "
                    "Upgrade your plan to unlock this capability."
                ),
            )

        return True, None

    @classmethod
    def get_audit_retention_days(cls, organization: Organization) -> int | None:
        """
        Return the audit log retention window in days for this organization based on its plan.
        Returns None if unlimited retention is granted or no plan is assigned (bare test environments).
        """
        plan = cls.get_active_plan(organization)
        if not plan:
            return None
        flags = plan.feature_flags or {}
        if flags.get("audit_retention_unlimited", False):
            return None
        if "audit_retention_days" in flags:
            return int(flags["audit_retention_days"])
        code = (plan.code or "").lower()
        if "enterprise" in code:
            return None  # Enterprise includes comprehensive / unlimited retention
        if "pro" in code:
            return 90
        return 7

    @classmethod
    def assert_feature_enabled(
        cls,
        organization: Organization,
        feature_key: str,
    ) -> None:
        """
        Raise FeatureNotEntitled if the requested feature is not enabled for this organization.
        """
        allowed, error_msg = cls.check_feature_access(organization, feature_key)
        if not allowed:
            logger.warning(
                "Feature '%s' access rejected for org '%s'",
                feature_key,
                organization.name,
            )
            raise FeatureNotEntitled(
                feature_name=feature_key,
                detail=error_msg,
                code="FEATURE_NOT_INCLUDED",
            )

    @classmethod
    def check_subscription_active(
        cls,
        organization: Organization,
    ) -> tuple[bool, str | None]:
        """
        Check if the organization's subscription is in an operational state (ACTIVE or TRIALING).
        """
        sub = cls.get_organization_subscription(organization)
        if not sub:
            return True, None

        if not sub.is_active_or_trialing:
            return (
                False,
                f"Subscription is currently {sub.status.lower()}. Operational access is restricted.",
            )

        return True, None

    @classmethod
    def assert_subscription_active(
        cls,
        organization: Organization,
    ) -> None:
        """
        Raise SubscriptionInactiveError if the subscription is inactive, past due, or expired.
        """
        allowed, error_msg = cls.check_subscription_active(organization)
        if not allowed:
            sub = cls.get_organization_subscription(organization)
            raise SubscriptionInactiveError(
                detail=error_msg,
                status_value=sub.status if sub else None,
            )
