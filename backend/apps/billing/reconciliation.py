"""
Payment Verification, Reconciliation & Administrative Settlement Service.
Startup Capability 04 — Phase 04D: Payment Verification & Reconciliation.
"""

from __future__ import annotations

import logging
from typing import Any

from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import Count, Sum
from django.utils import timezone

from audit_logs.models import AuditAction
from audit_logs.services import AuditLogService
from billing.models import (
    PaymentTransaction,
    PaymentTransactionStatus,
)
from billing.services import BillingService

logger = logging.getLogger(__name__)


class PaymentReconciliationService:
    """
    Platform administrative service for reviewing, approving, rejecting,
    and reconciling commercial payment transactions and bank transfers.
    """

    @classmethod
    @transaction.atomic
    def approve_transaction(
        cls,
        transaction_id: str,
        operator,
        notes: str = "",
        request=None,
    ) -> PaymentTransaction:
        """
        Verify and approve a pending manual payment or transfer.
        Transitions status to SUCCESSFUL, creates formal invoice, and activates subscription.

        Guards:
        - Atomically locks transaction with select_for_update.
        - Prevents re-approval of settled transactions.
        - Checks for duplicate bank reference usage across successful records.
        """
        qs = PaymentTransaction.objects.select_for_update(of=("self",)).select_related(
            "organization", "plan", "subscription", "payment_method_config"
        )
        try:
            tx = qs.get(id=transaction_id)
        except (PaymentTransaction.DoesNotExist, ValueError):
            try:
                tx = qs.get(tx_ref=transaction_id)
            except PaymentTransaction.DoesNotExist:
                raise ValidationError(f"Transaction '{transaction_id}' does not exist.")

        if tx.is_settled:
            raise ValidationError(
                f"Transaction '{tx.tx_ref}' is already settled ({tx.status}) and cannot be approved again."
            )

        if tx.status not in {PaymentTransactionStatus.PENDING, PaymentTransactionStatus.PROCESSING}:
            raise ValidationError(
                f"Transaction '{tx.tx_ref}' is in status '{tx.status}' and cannot be approved."
            )

        # Duplicate reference check
        if tx.bank_reference:
            duplicate_tx = (
                PaymentTransaction.objects.filter(
                    bank_reference__iexact=tx.bank_reference.strip(),
                    status=PaymentTransactionStatus.SUCCESSFUL,
                )
                .exclude(id=tx.id)
                .first()
            )
            if duplicate_tx:
                raise ValidationError(
                    f"Duplicate payment detected: bank reference '{tx.bank_reference}' "
                    f"has already been approved on transaction '{duplicate_tx.tx_ref}'."
                )

        combined_notes = tx.notes
        if notes:
            combined_notes = f"{tx.notes}\n[Admin Verification Notes]: {notes}".strip()

        # Transition status to SUCCESSFUL (which generates invoice and activates subscription)
        settled_tx = BillingService.transition_status(
            transaction_obj=tx,
            new_status=PaymentTransactionStatus.SUCCESSFUL,
            actor=operator,
            notes=combined_notes,
            paid_at=timezone.now(),
            request=request,
        )

        # Record specific administrative approval audit log
        AuditLogService.log(
            organization=settled_tx.organization,
            action=AuditAction.PAYMENT_APPROVED,
            resource_type="billing.PaymentTransaction",
            resource_id=str(settled_tx.id),
            actor=operator,
            changes={
                "tx_ref": settled_tx.tx_ref,
                "amount": str(settled_tx.amount),
                "currency": settled_tx.currency,
                "plan": settled_tx.plan.name,
                "billing_cycle": settled_tx.billing_cycle,
                "channel": settled_tx.payment_method_name,
                "bank_reference": settled_tx.bank_reference,
                "admin_notes": notes,
            },
            request=request,
        )

        logger.info(
            "Payment approved by operator=%s: tx_ref=%s org=%s amount=%s %s",
            getattr(operator, "email", str(operator)),
            settled_tx.tx_ref,
            settled_tx.organization.name,
            settled_tx.amount,
            settled_tx.currency,
        )

        try:
            from notifications.events import send_payment_outcome_notification

            recipient = settled_tx.initiated_by
            if recipient:
                send_payment_outcome_notification(
                    organization=settled_tx.organization,
                    recipient=recipient,
                    transaction_ref=settled_tx.tx_ref,
                    status="SETTLED",
                    amount=settled_tx.amount,
                    currency=settled_tx.currency,
                )
        except Exception:
            pass

        return settled_tx

    @classmethod
    @transaction.atomic
    def reject_transaction(
        cls,
        transaction_id: str,
        operator,
        rejection_reason: str,
        notes: str = "",
        request=None,
    ) -> PaymentTransaction:
        """
        Reject a pending payment (e.g. invalid receipt, unpaid funds, fraudulent slip).
        Transitions status to REJECTED. Does NOT activate subscription.
        """
        if not rejection_reason or not rejection_reason.strip():
            raise ValidationError(
                "A clear rejection reason is required to reject a payment transaction."
            )

        qs = PaymentTransaction.objects.select_for_update(of=("self",)).select_related(
            "organization", "plan", "subscription"
        )
        try:
            tx = qs.get(id=transaction_id)
        except (PaymentTransaction.DoesNotExist, ValueError):
            try:
                tx = qs.get(tx_ref=transaction_id)
            except PaymentTransaction.DoesNotExist:
                raise ValidationError(f"Transaction '{transaction_id}' does not exist.")

        if tx.is_settled:
            raise ValidationError(
                f"Transaction '{tx.tx_ref}' is already settled ({tx.status}) and cannot be rejected."
            )

        if tx.status not in {PaymentTransactionStatus.PENDING, PaymentTransactionStatus.PROCESSING}:
            raise ValidationError(
                f"Transaction '{tx.tx_ref}' is in status '{tx.status}' and cannot be rejected."
            )

        combined_notes = tx.notes
        if notes:
            combined_notes = f"{tx.notes}\n[Admin Rejection Notes]: {notes}".strip()

        if tx.status == PaymentTransactionStatus.PENDING:
            tx = BillingService.transition_status(
                transaction_obj=tx,
                new_status=PaymentTransactionStatus.PROCESSING,
                actor=operator,
                request=request,
            )

        rejected_tx = BillingService.transition_status(
            transaction_obj=tx,
            new_status=PaymentTransactionStatus.REJECTED,
            actor=operator,
            failure_reason=rejection_reason.strip(),
            notes=combined_notes,
            request=request,
        )

        # Record specific administrative rejection audit log
        AuditLogService.log(
            organization=rejected_tx.organization,
            action=AuditAction.PAYMENT_REJECTED,
            resource_type="billing.PaymentTransaction",
            resource_id=str(rejected_tx.id),
            actor=operator,
            changes={
                "tx_ref": rejected_tx.tx_ref,
                "rejection_reason": rejection_reason.strip(),
                "admin_notes": notes,
                "amount": str(rejected_tx.amount),
                "channel": rejected_tx.payment_method_name,
            },
            request=request,
        )

        logger.info(
            "Payment rejected by operator=%s: tx_ref=%s reason=%s",
            getattr(operator, "email", str(operator)),
            rejected_tx.tx_ref,
            rejection_reason,
        )

        try:
            from notifications.events import send_payment_outcome_notification

            recipient = rejected_tx.initiated_by
            if recipient:
                send_payment_outcome_notification(
                    organization=rejected_tx.organization,
                    recipient=recipient,
                    transaction_ref=rejected_tx.tx_ref,
                    status="REJECTED",
                    amount=rejected_tx.amount,
                    currency=rejected_tx.currency,
                    rejection_reason=rejection_reason.strip(),
                )
        except Exception:
            pass

        return rejected_tx

    @classmethod
    def get_reconciliation_summary(
        cls,
        organization_id: str | None = None,
    ) -> dict[str, Any]:
        """
        Compute high-level revenue and settlement reconciliation statistics.
        """
        qs = PaymentTransaction.objects.all()
        if organization_id:
            qs = qs.filter(organization_id=organization_id)

        status_counts = qs.values("status").annotate(count=Count("id"))
        counts_dict = {item["status"]: item["count"] for item in status_counts}

        total_settled_agg = qs.filter(status=PaymentTransactionStatus.SUCCESSFUL).aggregate(
            total_revenue=Sum("amount")
        )
        total_revenue = total_settled_agg["total_revenue"] or 0

        # Channel breakdown
        channel_agg = (
            qs.values("payment_method_type")
            .annotate(
                count=Count("id"),
                revenue=Sum("amount"),
            )
            .order_by("payment_method_type")
        )

        channels = [
            {
                "method_type": c["payment_method_type"],
                "count": c["count"],
                "revenue": float(c["revenue"] or 0),
            }
            for c in channel_agg
        ]

        return {
            "total_revenue": float(total_revenue),
            "currency": "ETB",
            "total_transactions": qs.count(),
            "pending_count": counts_dict.get(PaymentTransactionStatus.PENDING, 0),
            "successful_count": counts_dict.get(PaymentTransactionStatus.SUCCESSFUL, 0),
            "rejected_count": counts_dict.get(PaymentTransactionStatus.REJECTED, 0),
            "failed_count": counts_dict.get(PaymentTransactionStatus.FAILED, 0),
            "cancelled_count": counts_dict.get(PaymentTransactionStatus.CANCELLED, 0),
            "channels": channels,
        }
