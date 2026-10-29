"""
Manual payment handling service for Ethiopian bank transfers and Telebirr.
Startup Capability 04 — Phase 04C: Manual Payment Methods.

Enforces:
1. File validation for receipt uploads (image/pdf, size <= 10MB).
2. Proper storage of payer references (bank_reference) and remarks (notes).
3. Rule 1 invariant: Manual payments enter PENDING status and do NOT activate
   subscriptions without platform-admin verification (Phase 04D).
4. Tenant isolation and audit logging on submission.
"""

from __future__ import annotations

import logging
import os
from typing import Any

from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import UploadedFile
from django.db import transaction
from django.utils import timezone

from audit_logs.models import AuditAction
from audit_logs.services import AuditLogService
from billing.models import (
    PaymentMethodType,
    PaymentTransaction,
    PaymentTransactionStatus,
)
from billing.services import BillingService, PaymentMethodConfigService
from organizations.models import Organization
from subscriptions.models import BillingCycle, Plan

logger = logging.getLogger(__name__)

# Allowed file extensions (lowercase with leading dot)
ALLOWED_RECEIPT_EXTENSIONS: set[str] = {
    ".jpg",
    ".jpeg",
    ".png",
    ".webp",
    ".pdf",
}

# Allowed declared MIME types
ALLOWED_RECEIPT_MIME_TYPES: set[str] = {
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/pdf",
}

# Maximum allowed receipt file size: 10 Megabytes
MAX_RECEIPT_FILE_SIZE_BYTES: int = 10 * 1024 * 1024


def validate_receipt_file(uploaded_file: UploadedFile | Any) -> None:
    """
    Validate uploaded receipt proof against allowed extension, MIME type, and size.
    Raises ValidationError if invalid.
    """
    if not uploaded_file:
        raise ValidationError("No receipt file provided.")

    filename = getattr(uploaded_file, "name", "") or ""
    ext = os.path.splitext(filename)[1].lower()

    if not ext or ext not in ALLOWED_RECEIPT_EXTENSIONS:
        allowed_list = ", ".join(sorted(ALLOWED_RECEIPT_EXTENSIONS))
        raise ValidationError(
            f"Unsupported receipt file type '{ext}'. Allowed extensions are: {allowed_list}."
        )

    content_type = getattr(uploaded_file, "content_type", "") or ""
    # Normalize if multipart passed with parameters (e.g. "image/jpeg; charset=...")
    base_content_type = content_type.split(";")[0].strip().lower()
    if base_content_type and base_content_type not in ALLOWED_RECEIPT_MIME_TYPES:
        allowed_mimes = ", ".join(sorted(ALLOWED_RECEIPT_MIME_TYPES))
        raise ValidationError(
            f"Unsupported receipt MIME type '{content_type}'. Allowed types are: {allowed_mimes}."
        )

    file_size = getattr(uploaded_file, "size", 0) or 0
    if file_size > MAX_RECEIPT_FILE_SIZE_BYTES:
        max_mb = MAX_RECEIPT_FILE_SIZE_BYTES // (1024 * 1024)
        actual_mb = file_size / (1024 * 1024)
        raise ValidationError(
            f"Receipt file exceeds maximum size limit of {max_mb}MB (received {actual_mb:.1f}MB)."
        )

    if file_size <= 0:
        raise ValidationError("Receipt file cannot be empty.")


class ManualPaymentService:
    """Business operations for initiating manual payments and handling receipts."""

    @classmethod
    @transaction.atomic
    def initiate_manual_payment(
        cls,
        organization: Organization,
        plan: Plan,
        payment_method_config_id: str,
        billing_cycle: str = BillingCycle.MONTHLY,
        bank_reference: str = "",
        notes: str = "",
        receipt_file: UploadedFile | None = None,
        idempotency_key: str | None = None,
        initiated_by=None,
        request=None,
    ) -> PaymentTransaction:
        """
        Initiate a manual bank transfer or Telebirr transaction in PENDING status.
        Attaches receipt slip proof if provided.
        """
        # 1. Fetch & validate payment method config
        config = PaymentMethodConfigService.get_config_by_id(payment_method_config_id)
        if not config.is_active:
            raise ValidationError(
                f"Payment method '{config.name}' is currently inactive and cannot accept payments."
            )

        if config.method_type not in {PaymentMethodType.BANK_TRANSFER, PaymentMethodType.TELEBIRR}:
            raise ValidationError(
                f"Selected payment method '{config.name}' is not a manual bank transfer or Telebirr channel."
            )

        # 2. Initiate foundational transaction record via BillingService
        # (Status will be PENDING)
        tx = BillingService.initiate_transaction(
            organization=organization,
            plan=plan,
            billing_cycle=billing_cycle,
            payment_method_type=config.method_type,
            payment_method_config=config,
            initiated_by=initiated_by,
            idempotency_key=idempotency_key,
            request=request,
        )

        update_fields: list[str] = []

        if bank_reference:
            tx.bank_reference = bank_reference.strip()
            update_fields.append("bank_reference")

        if notes:
            tx.notes = notes.strip()
            update_fields.append("notes")

        # 3. If receipt file uploaded during initiation, validate and attach
        if receipt_file:
            validate_receipt_file(receipt_file)
            now = timezone.now()
            tx.receipt_file = receipt_file
            tx.receipt_original_name = getattr(receipt_file, "name", "receipt")
            tx.receipt_content_type = getattr(receipt_file, "content_type", "")
            tx.receipt_size = getattr(receipt_file, "size", 0)
            tx.receipt_uploaded_at = now
            update_fields.extend(
                [
                    "receipt_file",
                    "receipt_original_name",
                    "receipt_content_type",
                    "receipt_size",
                    "receipt_uploaded_at",
                ]
            )

            AuditLogService.log(
                organization=organization,
                action=AuditAction.PAYMENT_RECEIPT_UPLOADED,
                resource_type="billing.PaymentTransaction",
                resource_id=str(tx.id),
                actor=initiated_by,
                changes={
                    "tx_ref": tx.tx_ref,
                    "filename": tx.receipt_original_name,
                    "file_size": tx.receipt_size,
                    "bank_reference": tx.bank_reference,
                },
                request=request,
            )

        if update_fields:
            update_fields.append("updated_at")
            tx.save(update_fields=update_fields)

        if receipt_file:
            try:
                from notifications.events import send_payment_review_alert

                send_payment_review_alert(
                    organization=organization,
                    transaction_ref=tx.tx_ref,
                    amount=tx.amount,
                    currency=tx.currency,
                    channel=getattr(config, "name", None) or tx.payment_method_name,
                )
            except Exception:
                pass

        logger.info(
            "Manual payment initiated: tx_ref=%s method=%s bank_ref=%s org=%s",
            tx.tx_ref,
            config.code,
            tx.bank_reference,
            organization.name,
        )
        return tx

    @classmethod
    @transaction.atomic
    def attach_receipt(
        cls,
        organization: Organization,
        transaction_id: str,
        receipt_file: UploadedFile,
        bank_reference: str | None = None,
        notes: str | None = None,
        actor=None,
        request=None,
    ) -> PaymentTransaction:
        """
        Upload or replace proof-of-payment receipt slip on an existing pending transaction.
        """
        try:
            tx = PaymentTransaction.objects.get(
                id=transaction_id,
                organization=organization,
            )
        except (PaymentTransaction.DoesNotExist, ValueError):
            raise ValidationError(
                f"Payment transaction '{transaction_id}' does not exist for this organization."
            )

        if tx.is_terminal and tx.status != PaymentTransactionStatus.PENDING:
            raise ValidationError(
                f"Cannot attach or modify receipt for transaction '{tx.tx_ref}' with status '{tx.status}'."
            )

        validate_receipt_file(receipt_file)

        now = timezone.now()
        tx.receipt_file = receipt_file
        tx.receipt_original_name = getattr(receipt_file, "name", "receipt")
        tx.receipt_content_type = getattr(receipt_file, "content_type", "")
        tx.receipt_size = getattr(receipt_file, "size", 0)
        tx.receipt_uploaded_at = now

        update_fields: list[str] = [
            "receipt_file",
            "receipt_original_name",
            "receipt_content_type",
            "receipt_size",
            "receipt_uploaded_at",
            "updated_at",
        ]

        if bank_reference is not None:
            tx.bank_reference = bank_reference.strip()
            update_fields.append("bank_reference")

        if notes is not None:
            tx.notes = notes.strip()
            update_fields.append("notes")

        tx.save(update_fields=update_fields)

        AuditLogService.log(
            organization=organization,
            action=AuditAction.PAYMENT_RECEIPT_UPLOADED,
            resource_type="billing.PaymentTransaction",
            resource_id=str(tx.id),
            actor=actor,
            changes={
                "tx_ref": tx.tx_ref,
                "filename": tx.receipt_original_name,
                "file_size": tx.receipt_size,
                "bank_reference": tx.bank_reference,
            },
            request=request,
        )

        logger.info(
            "Receipt slip attached to tx_ref=%s by actor=%s",
            tx.tx_ref,
            actor,
        )

        try:
            from notifications.events import send_payment_review_alert

            send_payment_review_alert(
                organization=organization,
                transaction_ref=tx.tx_ref,
                amount=tx.amount,
                currency=tx.currency,
                channel=tx.payment_method_name,
            )
        except Exception:
            pass

        return tx
