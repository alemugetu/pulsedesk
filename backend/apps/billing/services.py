"""
Business domain services for billing and payment operations.
Startup Capability 04 — Billing & Payment Operations (Phase 04A).
"""

from __future__ import annotations

import logging
import uuid
from datetime import datetime, timedelta
from decimal import Decimal
from typing import Any

from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.utils import timezone

from audit_logs.models import AuditAction
from audit_logs.services import AuditLogService
from billing.models import (
    Invoice,
    InvoiceStatus,
    PaymentMethodConfig,
    PaymentMethodType,
    PaymentTransaction,
    PaymentTransactionStatus,
    PaymentType,
)
from organizations.models import Organization
from subscriptions.models import BillingCycle, Plan, Subscription
from subscriptions.services import SubscriptionService

logger = logging.getLogger(__name__)


class BillingService:
    """Service handling payment transaction lifecycle, invoices, and settlement."""

    @staticmethod
    def generate_tx_ref(organization: Organization | None = None) -> str:
        """
        Generate a unique, recognizable platform transaction reference.
        Format: PD-TX-YYYYMM-<8_HEX_CHARS>
        """
        now = timezone.now()
        prefix = f"PD-TX-{now.strftime('%Y%m')}"
        for _ in range(10):
            token = uuid.uuid4().hex[:8].upper()
            candidate = f"{prefix}-{token}"
            if not PaymentTransaction.objects.filter(tx_ref=candidate).exists():
                return candidate
        # Fallback to full uuid
        return f"{prefix}-{uuid.uuid4().hex[:12].upper()}"

    @staticmethod
    def generate_invoice_number() -> str:
        """
        Generate a unique sequential invoice number.
        Format: INV-YYYYMM-<04d>
        """
        now = timezone.now()
        prefix = f"INV-{now.strftime('%Y%m')}"
        month_count = Invoice.objects.filter(invoice_number__startswith=prefix).count()
        candidate = f"{prefix}-{(month_count + 1):04d}"
        if not Invoice.objects.filter(invoice_number=candidate).exists():
            return candidate

        # Fallback if concurrent inserts occurred
        token = uuid.uuid4().hex[:4].upper()
        return f"{prefix}-{token}"

    @classmethod
    @transaction.atomic
    def initiate_transaction(
        cls,
        organization: Organization,
        plan: Plan,
        billing_cycle: str = BillingCycle.MONTHLY,
        payment_method_type: str = PaymentMethodType.CHAPA,
        payment_method_config: PaymentMethodConfig | None = None,
        initiated_by=None,
        idempotency_key: str | None = None,
        metadata: dict[str, Any] | None = None,
        request=None,
    ) -> PaymentTransaction:
        """
        Initiate a payment transaction record in PENDING status.
        Prevents duplicate records via idempotency_key when supplied.
        """
        if idempotency_key:
            existing = PaymentTransaction.objects.filter(
                idempotency_key=idempotency_key,
                organization=organization,
            ).first()
            if existing:
                logger.info(
                    "Idempotency hit for key %s (tx_ref=%s)",
                    idempotency_key,
                    existing.tx_ref,
                )
                return existing

        # Calculate charge amount
        if billing_cycle == BillingCycle.YEARLY:
            amount = plan.price_yearly
        else:
            amount = plan.price_monthly

        if (
            amount <= Decimal("0.00")
            or (plan.price_monthly == Decimal("0.00") and plan.price_yearly == Decimal("0.00"))
            or (plan.code or "").lower() == "starter"
        ):
            raise ValidationError("Free subscription plans do not require payment transactions.")

        # In case payment_method_config is provided, ensure method_type matches and is active
        if payment_method_config:
            if not payment_method_config.is_active:
                raise ValidationError(
                    f"Payment method '{payment_method_config.name}' is inactive and cannot accept payments."
                )
            if payment_method_config.method_type != payment_method_type:
                payment_method_type = payment_method_config.method_type

        # Infer payment classification
        current_sub = SubscriptionService.get_subscription_for_organization(str(organization.id))
        if current_sub and current_sub.is_active_or_trialing:
            if current_sub.plan_id == plan.id:
                payment_type = PaymentType.SUBSCRIPTION_RENEWAL
            else:
                payment_type = PaymentType.SUBSCRIPTION_UPGRADE
        else:
            payment_type = PaymentType.SUBSCRIPTION_NEW

        tx_ref = cls.generate_tx_ref(organization)
        meta = metadata.copy() if metadata else {}

        try:
            tx = PaymentTransaction.objects.create(
                tx_ref=tx_ref,
                idempotency_key=idempotency_key,
                organization=organization,
                subscription=current_sub,
                plan=plan,
                billing_cycle=billing_cycle,
                payment_type=payment_type,
                payment_method_type=payment_method_type,
                payment_method_config=payment_method_config,
                amount=amount,
                currency=plan.currency,
                status=PaymentTransactionStatus.PENDING,
                initiated_by=initiated_by,
                metadata=meta,
            )
        except IntegrityError:
            if idempotency_key:
                existing = PaymentTransaction.objects.filter(
                    idempotency_key=idempotency_key,
                    organization=organization,
                ).first()
                if existing:
                    logger.info(
                        "Idempotency hit after concurrent insert for key %s (tx_ref=%s)",
                        idempotency_key,
                        existing.tx_ref,
                    )
                    return existing
            raise

        # Audit recording
        AuditLogService.log(
            organization=organization,
            action=AuditAction.PAYMENT_INITIATED,
            resource_type="billing.PaymentTransaction",
            resource_id=str(tx.id),
            actor=initiated_by,
            changes={
                "tx_ref": tx.tx_ref,
                "amount": str(tx.amount),
                "currency": tx.currency,
                "plan": plan.name,
                "billing_cycle": billing_cycle,
                "payment_method_type": payment_method_type,
            },
            request=request,
        )

        logger.info(
            "Payment initiated: tx_ref=%s org=%s amount=%s %s",
            tx.tx_ref,
            organization.name,
            tx.amount,
            tx.currency,
        )
        return tx

    @classmethod
    @transaction.atomic
    def transition_status(
        cls,
        transaction_obj: PaymentTransaction,
        new_status: str,
        actor=None,
        gateway_reference: str = "",
        failure_reason: str = "",
        notes: str = "",
        paid_at: datetime | None = None,
        metadata_update: dict[str, Any] | None = None,
        request=None,
    ) -> PaymentTransaction:
        """
        Transition transaction status with validation guards and audit tracking.
        When new_status is SUCCESSFUL, generates Invoice and safely activates subscription.
        """
        # Concurrency guard: lock transaction row to prevent race conditions during state transitions
        if transaction_obj.pk:
            PaymentTransaction.objects.select_for_update().filter(pk=transaction_obj.pk).values(
                "id"
            ).first()
            transaction_obj.refresh_from_db()

        if transaction_obj.is_settled and new_status != PaymentTransactionStatus.SUCCESSFUL:
            raise ValidationError(
                f"Transaction '{transaction_obj.tx_ref}' is already settled and cannot be modified."
            )

        if (
            transaction_obj.status == new_status
            and new_status == PaymentTransactionStatus.SUCCESSFUL
        ):
            # Already settled, idempotent return
            return transaction_obj

        # Validation on state transitions
        valid_transitions = {
            PaymentTransactionStatus.PENDING: {
                PaymentTransactionStatus.PROCESSING,
                PaymentTransactionStatus.SUCCESSFUL,
                PaymentTransactionStatus.FAILED,
                PaymentTransactionStatus.CANCELLED,
            },
            PaymentTransactionStatus.PROCESSING: {
                PaymentTransactionStatus.SUCCESSFUL,
                PaymentTransactionStatus.FAILED,
                PaymentTransactionStatus.REJECTED,
                PaymentTransactionStatus.CANCELLED,
            },
            PaymentTransactionStatus.FAILED: set(),
            PaymentTransactionStatus.REJECTED: set(),
            PaymentTransactionStatus.CANCELLED: set(),
            PaymentTransactionStatus.SUCCESSFUL: set(),
        }

        allowed = valid_transitions.get(transaction_obj.status, set())
        if new_status not in allowed:
            raise ValidationError(
                f"Cannot transition transaction from '{transaction_obj.status}' to '{new_status}'."
            )

        old_status = transaction_obj.status
        transaction_obj.status = new_status

        if gateway_reference:
            transaction_obj.gateway_reference = gateway_reference
        if failure_reason:
            transaction_obj.failure_reason = failure_reason
        if notes:
            transaction_obj.notes = notes
        if metadata_update:
            transaction_obj.metadata.update(metadata_update)

        if new_status == PaymentTransactionStatus.SUCCESSFUL:
            now = timezone.now()
            transaction_obj.paid_at = paid_at or now
            transaction_obj.verified_by = actor
            transaction_obj.verified_at = now

            # Ensure Invoice exists
            cls.create_invoice_for_transaction(transaction_obj)

            # Activate/renew subscription via strict verification invariant
            cls.activate_subscription_on_verified_payment(
                transaction_obj, actor=actor, request=request
            )

            # Audit success
            AuditLogService.log(
                organization=transaction_obj.organization,
                action=AuditAction.PAYMENT_COMPLETED,
                resource_type="billing.PaymentTransaction",
                resource_id=str(transaction_obj.id),
                actor=actor,
                changes={
                    "tx_ref": transaction_obj.tx_ref,
                    "previous_status": old_status,
                    "new_status": new_status,
                    "paid_at": transaction_obj.paid_at.isoformat(),
                    "gateway_reference": transaction_obj.gateway_reference,
                },
                request=request,
            )

        elif new_status in {PaymentTransactionStatus.FAILED, PaymentTransactionStatus.REJECTED}:
            AuditLogService.log(
                organization=transaction_obj.organization,
                action=AuditAction.PAYMENT_FAILED,
                resource_type="billing.PaymentTransaction",
                resource_id=str(transaction_obj.id),
                actor=actor,
                changes={
                    "tx_ref": transaction_obj.tx_ref,
                    "previous_status": old_status,
                    "new_status": new_status,
                    "failure_reason": transaction_obj.failure_reason,
                },
                request=request,
            )

        transaction_obj.save()
        return transaction_obj

    @classmethod
    def create_invoice_for_transaction(cls, transaction_obj: PaymentTransaction) -> Invoice:
        """Create or retrieve formal invoice for a settled transaction."""
        if hasattr(transaction_obj, "invoice") and transaction_obj.invoice:
            return transaction_obj.invoice

        inv = Invoice.objects.filter(transaction=transaction_obj).first()
        if inv:
            return inv

        invoice_number = cls.generate_invoice_number()
        period_start = transaction_obj.paid_at or timezone.now()
        days_in_period = 365 if transaction_obj.billing_cycle == BillingCycle.YEARLY else 30
        period_end = period_start + timedelta(days=days_in_period)

        invoice = Invoice.objects.create(
            invoice_number=invoice_number,
            organization=transaction_obj.organization,
            transaction=transaction_obj,
            amount=transaction_obj.amount,
            currency=transaction_obj.currency,
            status=InvoiceStatus.PAID,
            billing_cycle=transaction_obj.billing_cycle,
            plan_name=transaction_obj.plan.name,
            period_start=period_start,
            period_end=period_end,
            issued_at=period_start,
            paid_at=period_start,
            metadata={"tx_ref": transaction_obj.tx_ref},
        )
        return invoice

    @classmethod
    def activate_subscription_on_verified_payment(
        cls,
        transaction_obj: PaymentTransaction,
        actor=None,
        request=None,
    ) -> Subscription:
        """
        Activate or renew tenant subscription strictly after payment verification.
        Protected against duplicate activation via metadata tracking and status checks.
        """
        if transaction_obj.status != PaymentTransactionStatus.SUCCESSFUL:
            raise ValidationError(
                f"Cannot activate subscription for unverified transaction '{transaction_obj.tx_ref}'."
            )

        # Anti-duplicate activation guard (Rule 7)
        if transaction_obj.metadata.get("subscription_activated") is True:
            logger.info(
                "Subscription already activated for tx_ref=%s; skipping duplicate activation.",
                transaction_obj.tx_ref,
            )
            if transaction_obj.subscription:
                return transaction_obj.subscription
            sub = SubscriptionService.get_subscription_for_organization(
                str(transaction_obj.organization.id)
            )
            if sub:
                return sub

        subscription = SubscriptionService.assign_plan(
            organization=transaction_obj.organization,
            plan=transaction_obj.plan,
            billing_cycle=transaction_obj.billing_cycle,
            trial_days=0,  # Paid activation has 0 trial days
            reason=f"Verified payment {transaction_obj.tx_ref}",
            operator=actor,
            request=request,
        )

        transaction_obj.subscription = subscription
        transaction_obj.metadata["subscription_activated"] = True
        transaction_obj.metadata["activated_at"] = timezone.now().isoformat()
        transaction_obj.save(update_fields=["subscription", "metadata", "updated_at"])

        logger.info(
            "Subscription activated successfully for org=%s plan=%s tx_ref=%s",
            transaction_obj.organization.name,
            transaction_obj.plan.code,
            transaction_obj.tx_ref,
        )
        return subscription


class PaymentMethodConfigService:
    """Service handling platform-administered payment method channels."""

    @staticmethod
    def list_active_configs():
        """Retrieve all currently active payment methods ordered for customer checkout."""
        return PaymentMethodConfig.objects.filter(is_active=True).order_by("display_order", "name")

    @staticmethod
    def list_all_configs():
        """Retrieve all payment method configurations for platform administrators."""
        return PaymentMethodConfig.objects.all().order_by("display_order", "name")

    @staticmethod
    def get_config_by_id(config_id: str) -> PaymentMethodConfig:
        try:
            return PaymentMethodConfig.objects.get(id=config_id)
        except (PaymentMethodConfig.DoesNotExist, ValueError):
            raise ValidationError(f"Payment method configuration '{config_id}' does not exist.")

    @classmethod
    @transaction.atomic
    def create_config(
        cls,
        code: str,
        name: str,
        method_type: str,
        account_name: str = "",
        account_number: str = "",
        instructions: str = "",
        is_active: bool = True,
        display_order: int = 0,
        metadata: dict[str, Any] | None = None,
        operator=None,
        request=None,
    ) -> PaymentMethodConfig:
        """Create a new payment method channel or bank account."""
        code = code.lower().strip()
        if PaymentMethodConfig.objects.filter(code=code).exists():
            raise ValidationError(f"Payment method with code '{code}' already exists.")

        config = PaymentMethodConfig.objects.create(
            code=code,
            name=name,
            method_type=method_type,
            account_name=account_name,
            account_number=account_number,
            instructions=instructions,
            is_active=is_active,
            display_order=display_order,
            metadata=metadata or {},
        )

        logger.info("Payment method config created: code=%s operator=%s", code, operator)
        return config

    @classmethod
    @transaction.atomic
    def update_config(
        cls,
        config_id: str,
        data: dict[str, Any],
        operator=None,
        request=None,
    ) -> PaymentMethodConfig:
        """Update existing payment method config details dynamically without code deployments."""
        config = cls.get_config_by_id(config_id)

        updatable = [
            "name",
            "method_type",
            "account_name",
            "account_number",
            "instructions",
            "is_active",
            "display_order",
            "metadata",
        ]
        changes = {}
        for field in updatable:
            if field in data:
                old_val = getattr(config, field)
                new_val = data[field]
                if old_val != new_val:
                    changes[field] = {"old": old_val, "new": new_val}
                    setattr(config, field, new_val)

        if changes:
            config.save()
            logger.info("Payment method config '%s' updated: changes=%s", config.code, changes)

        return config
