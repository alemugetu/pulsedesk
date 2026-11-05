"""
Business services for subscription and plan management.
Startup Capability 03 — Platform Subscription & Plan Tier Management (Phase 03A).
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta
from decimal import Decimal
from typing import Any

from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone

from audit_logs.models import AuditAction
from audit_logs.services import AuditLogService
from organizations.models import Membership, MembershipStatus, Organization
from subscriptions.models import (
    BillingCycle,
    Plan,
    PlanStatus,
    Subscription,
    SubscriptionStatus,
)

logger = logging.getLogger(__name__)


class PlanService:
    """Service handling commercial subscription plan catalog lifecycle."""

    @staticmethod
    def list_plans(
        status_filter: str | None = None,
        search: str | None = None,
        include_archived: bool = False,
    ):
        """Query platform subscription plans with optional status and search filtering."""
        queryset = Plan.objects.all()

        if status_filter:
            queryset = queryset.filter(status=status_filter.upper())
        elif not include_archived:
            queryset = queryset.exclude(status=PlanStatus.ARCHIVED)

        if search:
            queryset = queryset.filter(name__icontains=search)

        return queryset.order_by("price_monthly", "name")

    @staticmethod
    def get_plan_by_id(plan_id: str) -> Plan:
        """Retrieve a plan by its UUID or raise ValidationError."""
        try:
            return Plan.objects.get(id=plan_id)
        except (Plan.DoesNotExist, ValueError):
            raise ValidationError(f"Subscription plan '{plan_id}' does not exist.")

    @staticmethod
    def get_plan_by_code(code: str) -> Plan:
        """Retrieve a plan by its slug code or raise ValidationError."""
        try:
            return Plan.objects.get(code=code.lower())
        except Plan.DoesNotExist:
            raise ValidationError(f"Subscription plan code '{code}' does not exist.")

    @staticmethod
    def get_default_plan() -> Plan | None:
        """Retrieve the designated default signup plan if configured."""
        return (
            Plan.objects.filter(status=PlanStatus.ACTIVE, is_default=True).first()
            or Plan.objects.filter(status=PlanStatus.ACTIVE).first()
        )

    @classmethod
    @transaction.atomic
    def create_plan(cls, data: dict[str, Any], operator=None) -> Plan:
        """Create a new subscription plan with uniqueness and defaults enforcement."""
        code = str(data.get("code", "")).strip().lower()
        if not code:
            raise ValidationError("Plan code is required.")

        if Plan.objects.filter(code=code).exists():
            raise ValidationError(f"A plan with code '{code}' already exists.")

        is_default = bool(data.get("is_default", False))
        if is_default:
            Plan.objects.filter(is_default=True).update(is_default=False)

        plan = Plan.objects.create(
            code=code,
            name=data.get("name", "").strip(),
            description=data.get("description", "").strip(),
            status=data.get("status", PlanStatus.ACTIVE),
            price_monthly=Decimal(str(data.get("price_monthly", 0.00))),
            price_yearly=Decimal(str(data.get("price_yearly", 0.00))),
            currency=str(data.get("currency", "ETB")).upper().strip(),
            trial_days=int(data.get("trial_days", 14)),
            is_default=is_default,
            max_agents=int(data.get("max_agents", 5)),
            max_teams=int(data.get("max_teams", 2)),
            feature_flags=data.get("feature_flags") or {},
            features_list=data.get("features_list") or [],
        )

        logger.info(
            "Subscription plan '%s' (%s) created by operator=%s",
            plan.name,
            plan.code,
            getattr(operator, "email", "system"),
        )
        return plan

    @classmethod
    @transaction.atomic
    def update_plan(cls, plan_id: str, data: dict[str, Any], operator=None) -> Plan:
        """Update an existing plan tier. Plan code remains immutable for stability."""
        plan = cls.get_plan_by_id(plan_id)

        if plan.status == PlanStatus.ARCHIVED and data.get("status") != PlanStatus.ARCHIVED:
            raise ValidationError("Archived plans cannot be reopened. Create a new plan instead.")

        if "is_default" in data and data["is_default"] and not plan.is_default:
            Plan.objects.filter(is_default=True).exclude(id=plan.id).update(is_default=False)
            plan.is_default = True

        for field in [
            "name",
            "description",
            "price_monthly",
            "price_yearly",
            "currency",
            "trial_days",
            "max_agents",
            "max_teams",
            "feature_flags",
            "features_list",
        ]:
            if field in data:
                val = data[field]
                if field in ["price_monthly", "price_yearly"]:
                    val = Decimal(str(val))
                elif field in ["trial_days", "max_agents", "max_teams"]:
                    val = int(val)
                elif field == "currency":
                    val = str(val).upper().strip()
                setattr(plan, field, val)

        if "status" in data:
            new_status = data["status"]
            if new_status in PlanStatus.values:
                plan.status = new_status

        plan.save()
        logger.info(
            "Subscription plan '%s' updated by operator=%s",
            plan.code,
            getattr(operator, "email", "system"),
        )
        return plan

    @classmethod
    def transition_plan_status(cls, plan_id: str, new_status: str, operator=None) -> Plan:
        """Transition plan operational state between ACTIVE, INACTIVE, ARCHIVED."""
        plan = cls.get_plan_by_id(plan_id)
        new_status = new_status.upper()

        if new_status not in PlanStatus.values:
            raise ValidationError(f"Invalid plan status '{new_status}'.")

        if plan.status == PlanStatus.ARCHIVED and new_status != PlanStatus.ARCHIVED:
            raise ValidationError("Cannot reactivate an archived plan.")

        plan.status = new_status
        plan.save(update_fields=["status", "updated_at"])

        logger.info(
            "Subscription plan '%s' status transitioned to %s by operator=%s",
            plan.code,
            new_status,
            getattr(operator, "email", "system"),
        )
        return plan


class SubscriptionService:
    """Service handling tenant organization subscription assignment and lifecycle."""

    @staticmethod
    def get_subscription_for_organization(organization_id: str) -> Subscription | None:
        """Retrieve the active subscription for an organization or None."""
        return (
            Subscription.objects.select_related("plan", "organization")
            .filter(organization_id=organization_id)
            .first()
        )

    @staticmethod
    def validate_plan_capacity(organization: Organization, plan: Plan) -> None:
        """
        Ensure existing organization member count does not violate the target plan limits.

        Raises:
            ValidationError: If active member count exceeds plan.max_agents.
        """
        if plan.max_agents > 0:
            active_members_count = Membership.objects.filter(
                organization=organization,
                status=MembershipStatus.ACTIVE,
            ).count()

            if active_members_count > plan.max_agents:
                raise ValidationError(
                    f"Plan '{plan.name}' permits at most {plan.max_agents} agent seats. "
                    f"Organization currently has {active_members_count} active members. "
                    "Reduce active seats before assigning this plan."
                )

    @classmethod
    @transaction.atomic
    def assign_plan(
        cls,
        organization: Organization,
        plan: Plan,
        billing_cycle: str = BillingCycle.MONTHLY,
        trial_days: int | None = None,
        reason: str | None = None,
        operator=None,
        request=None,
    ) -> Subscription:
        """
        Assign or override a plan tier for an organization.
        Handles date calculation, capacity validation, and audit recording.
        """
        if plan.status != PlanStatus.ACTIVE:
            raise ValidationError(f"Plan '{plan.name}' is not currently active.")

        cls.validate_plan_capacity(organization, plan)

        now = timezone.now()
        existing_sub = cls.get_subscription_for_organization(str(organization.id))
        is_new = existing_sub is None

        # Determine trial or active status
        effective_trial_days = plan.trial_days if trial_days is None else trial_days

        # Check if plan is permanently free (e.g. Starter tier)
        is_free_plan = (plan.code or "").lower() == "starter" or (
            plan.price_monthly == Decimal("0.00")
            and plan.price_yearly == Decimal("0.00")
            and effective_trial_days == 0
        )
        trial_start: datetime | None = None
        trial_end: datetime | None = None

        if is_free_plan:
            # Starter free tier is permanently ACTIVE by default, never trialing or expiring
            sub_status = SubscriptionStatus.ACTIVE
            trial_start = None
            trial_end = None
            period_start = now
            period_end = None
        elif is_new and effective_trial_days > 0:
            sub_status = SubscriptionStatus.TRIALING
            trial_start = now
            trial_end = now + timedelta(days=effective_trial_days)
            period_start = now
            period_end = trial_end
        else:
            sub_status = SubscriptionStatus.ACTIVE
            if existing_sub:
                trial_start = existing_sub.trial_start
                trial_end = existing_sub.trial_end
            period_start = now
            days_in_cycle = 365 if billing_cycle == BillingCycle.YEARLY else 30
            period_end = now + timedelta(days=days_in_cycle)

        old_plan_name = existing_sub.plan.name if existing_sub else None

        subscription, _ = Subscription.objects.update_or_create(
            organization=organization,
            defaults={
                "plan": plan,
                "status": sub_status,
                "billing_cycle": billing_cycle,
                "trial_start": trial_start,
                "trial_end": trial_end,
                "current_period_start": period_start,
                "current_period_end": period_end,
                "cancel_at_period_end": False,
                "canceled_at": None,
            },
        )

        # Audit logging
        action = AuditAction.PLAN_ASSIGNED if is_new else AuditAction.PLAN_CHANGED
        changes: dict[str, Any] = {
            "plan_id": str(plan.id),
            "plan_code": plan.code,
            "plan_name": plan.name,
            "previous_plan": old_plan_name,
            "billing_cycle": billing_cycle,
            "status": sub_status,
            "max_agents": plan.max_agents,
        }
        if reason:
            changes["reason"] = reason

        AuditLogService.log(
            organization=organization,
            action=action,
            resource_type="subscription",
            resource_id=str(subscription.id),
            actor=operator,
            changes=changes,
            request=request,
        )

        logger.info(
            "Assigned plan '%s' to organization '%s' (status=%s, operator=%s)",
            plan.code,
            organization.name,
            sub_status,
            getattr(operator, "email", "system"),
        )

        try:
            from notifications.events import send_subscription_notification
            from notifications.models import NotificationType

            ntype = (
                NotificationType.SUBSCRIPTION_UPGRADED
                if (not is_new and old_plan_name != plan.name)
                else NotificationType.SUBSCRIPTION_ACTIVATED
            )
            send_subscription_notification(
                organization=organization,
                event_type=ntype,
                plan_name=plan.name,
            )
        except Exception:
            pass

        return subscription

    @classmethod
    @transaction.atomic
    def update_subscription_status(
        cls,
        organization: Organization,
        new_status: str | None = None,
        cancel_at_period_end: bool | None = None,
        reason: str | None = None,
        operator=None,
        request=None,
    ) -> Subscription:
        """
        Transition subscription lifecycle status or configure cancellation at period end.
        """
        subscription = cls.get_subscription_for_organization(str(organization.id))
        if not subscription:
            raise ValidationError(
                f"Organization '{organization.name}' does not have an active subscription."
            )

        updated_fields: list[str] = ["updated_at"]
        changes: dict[str, Any] = {}

        if new_status:
            new_status = new_status.upper()
            if new_status not in SubscriptionStatus.values:
                raise ValidationError(f"Invalid subscription status '{new_status}'.")
            if new_status != subscription.status:
                changes["previous_status"] = subscription.status
                changes["status"] = new_status
                subscription.status = new_status
                updated_fields.append("status")

        if (
            cancel_at_period_end is not None
            and cancel_at_period_end != subscription.cancel_at_period_end
        ):
            changes["cancel_at_period_end"] = cancel_at_period_end
            subscription.cancel_at_period_end = cancel_at_period_end
            updated_fields.append("cancel_at_period_end")
            if cancel_at_period_end:
                subscription.canceled_at = timezone.now()
                updated_fields.append("canceled_at")
            else:
                subscription.canceled_at = None
                updated_fields.append("canceled_at")

        if not changes:
            return subscription

        if reason:
            changes["reason"] = reason

        subscription.save(update_fields=updated_fields)

        AuditLogService.log(
            organization=organization,
            action=AuditAction.PLAN_CHANGED,
            resource_type="subscription",
            resource_id=str(subscription.id),
            actor=operator,
            changes=changes,
            request=request,
        )

        logger.info(
            "Updated subscription status for org '%s' to status=%s, cancel_at_period_end=%s (operator=%s)",
            organization.name,
            subscription.status,
            subscription.cancel_at_period_end,
            getattr(operator, "email", "system"),
        )
        return subscription
