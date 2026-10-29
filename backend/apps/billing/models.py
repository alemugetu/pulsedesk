"""
Billing & payment domain models for PulseDesk.
Startup Capability 04 — Billing & Payment Operations (Phase 04A).

Establishes:
1. PaymentMethodConfig: Dynamic platform-administered Ethiopian bank and gateway configurations.
2. PaymentTransaction: Foundational payment records with lifecycle statuses and auditability.
3. Invoice: Formal tenant-facing invoice and receipt records.
"""

from __future__ import annotations

import os
import uuid
from typing import ClassVar

from django.conf import settings
from django.db import models
from django.utils import timezone

from common.models import BaseModel
from organizations.models import Organization
from subscriptions.models import BillingCycle, Plan, Subscription


class PaymentMethodType(models.TextChoices):
    CHAPA = "CHAPA", "Chapa"
    TELEBIRR = "TELEBIRR", "Telebirr"
    BANK_TRANSFER = "BANK_TRANSFER", "Bank Transfer"


class PaymentTransactionStatus(models.TextChoices):
    PENDING = "PENDING", "Pending"
    PROCESSING = "PROCESSING", "Processing"
    SUCCESSFUL = "SUCCESSFUL", "Successful"
    FAILED = "FAILED", "Failed"
    REJECTED = "REJECTED", "Rejected"
    CANCELLED = "CANCELLED", "Cancelled"


class PaymentType(models.TextChoices):
    SUBSCRIPTION_NEW = "SUBSCRIPTION_NEW", "New Subscription"
    SUBSCRIPTION_RENEWAL = "SUBSCRIPTION_RENEWAL", "Subscription Renewal"
    SUBSCRIPTION_UPGRADE = "SUBSCRIPTION_UPGRADE", "Subscription Upgrade"


class InvoiceStatus(models.TextChoices):
    PAID = "PAID", "Paid"
    UNPAID = "UNPAID", "Unpaid"
    VOID = "VOID", "Void"


class PaymentMethodConfig(BaseModel):
    """
    Platform-administered payment method and Ethiopian bank transfer configuration.

    Allows platform administrators to dynamically administer bank names, account details,
    Telebirr merchant accounts, and payment instructions without code deployments.
    """

    code = models.SlugField(
        max_length=50,
        unique=True,
        help_text="Unique identifier slug for this payment method (e.g. cbe, awash, telebirr, chapa).",
    )
    name = models.CharField(
        max_length=100,
        help_text="Human-readable display name (e.g. Commercial Bank of Ethiopia (CBE)).",
    )
    method_type = models.CharField(
        max_length=20,
        choices=PaymentMethodType.choices,
        default=PaymentMethodType.BANK_TRANSFER,
        help_text="Category of payment method.",
    )
    account_name = models.CharField(
        max_length=150,
        blank=True,
        default="",
        help_text="Recipient entity or business name (e.g. PulseDesk Technologies PLC).",
    )
    account_number = models.CharField(
        max_length=100,
        blank=True,
        default="",
        help_text="Account number, IBAN, or merchant code.",
    )
    instructions = models.TextField(
        blank=True,
        default="",
        help_text="Clear payment guidance displayed to customer during checkout.",
    )
    is_active = models.BooleanField(
        default=True,
        help_text="Toggle whether this payment option is currently visible and selectable by tenants.",
    )
    display_order = models.PositiveIntegerField(
        default=0,
        help_text="Ordering precedence in checkout listings (lower values appear first).",
    )
    metadata = models.JSONField(
        default=dict,
        blank=True,
        help_text="Arbitrary configuration metadata (e.g. QR code URLs, branch identifiers).",
    )

    class Meta:
        db_table = "billing_payment_method_configs"
        verbose_name = "Payment Method Configuration"
        verbose_name_plural = "Payment Method Configurations"
        ordering: ClassVar = ["display_order", "name"]
        indexes: ClassVar = [
            models.Index(fields=["is_active", "display_order"]),
            models.Index(fields=["method_type"]),
            models.Index(fields=["code"]),
        ]

    def __str__(self) -> str:
        status_str = "Active" if self.is_active else "Inactive"
        return f"{self.name} ({self.get_method_type_display()}) [{status_str}]"


def _receipt_upload_to(instance: PaymentTransaction, filename: str) -> str:
    """
    Compute storage-relative path for manual payment receipt slips.
    Structure: billing/receipts/<organization_id>/<transaction_id>/<uuid4><ext>
    """
    ext = os.path.splitext(filename)[1].lower()
    safe_name = f"{uuid.uuid4().hex}{ext}"
    return f"billing/receipts/{instance.organization_id}/{instance.id}/{safe_name}"


class PaymentTransaction(BaseModel):
    """
    Immutable ledger of billing and payment attempts for tenant subscriptions.

    Tracks transaction status lifecycle, amount, currency, gateway or bank references,
    and anti-duplicate idempotency tokens.
    """

    tx_ref = models.CharField(
        max_length=100,
        unique=True,
        db_index=True,
        help_text="Unique platform-wide transaction reference (e.g. PD-TX-202610-ABC12345).",
    )
    idempotency_key = models.CharField(
        max_length=100,
        unique=True,
        null=True,
        blank=True,
        db_index=True,
        help_text="Unique client-supplied idempotency key preventing duplicate payment processing.",
    )
    organization = models.ForeignKey(
        Organization,
        on_delete=models.PROTECT,
        related_name="payment_transactions",
        help_text="Tenant organization billed for this transaction.",
    )
    subscription = models.ForeignKey(
        Subscription,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="payment_transactions",
        help_text="Associated organization subscription, if already provisioned.",
    )
    plan = models.ForeignKey(
        Plan,
        on_delete=models.PROTECT,
        related_name="payment_transactions",
        help_text="Subscription tier being purchased or renewed.",
    )
    billing_cycle = models.CharField(
        max_length=20,
        choices=BillingCycle.choices,
        default=BillingCycle.MONTHLY,
    )
    payment_type = models.CharField(
        max_length=30,
        choices=PaymentType.choices,
        default=PaymentType.SUBSCRIPTION_NEW,
    )
    payment_method_type = models.CharField(
        max_length=20,
        choices=PaymentMethodType.choices,
        default=PaymentMethodType.CHAPA,
    )
    payment_method_config = models.ForeignKey(
        PaymentMethodConfig,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="transactions",
        help_text="Specific payment channel configuration used for this transaction.",
    )
    amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        help_text="Exact billed transaction amount.",
    )
    currency = models.CharField(
        max_length=10,
        default="ETB",
        help_text="Currency code (e.g. ETB, USD).",
    )
    status = models.CharField(
        max_length=20,
        choices=PaymentTransactionStatus.choices,
        default=PaymentTransactionStatus.PENDING,
        db_index=True,
        help_text="Current transaction processing state.",
    )
    gateway_reference = models.CharField(
        max_length=150,
        blank=True,
        default="",
        db_index=True,
        help_text="External payment gateway ID, Chapa transaction ID, or bank transfer reference.",
    )
    failure_reason = models.TextField(
        blank=True,
        default="",
        help_text="Detailed error description or rejection reason if payment did not succeed.",
    )
    paid_at = models.DateTimeField(
        null=True,
        blank=True,
        help_text="Timestamp when payment was verified and settled.",
    )
    initiated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="initiated_payments",
        help_text="User who initiated this checkout attempt.",
    )
    verified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="verified_payments",
        help_text="Platform administrator who verified this transaction, or None if gateway-automated.",
    )
    verified_at = models.DateTimeField(
        null=True,
        blank=True,
        help_text="Timestamp when verification occurred.",
    )
    bank_reference = models.CharField(
        max_length=150,
        blank=True,
        default="",
        db_index=True,
        help_text="Bank transfer, deposit slip, or Telebirr reference provided by customer.",
    )
    receipt_file = models.FileField(
        upload_to=_receipt_upload_to,
        max_length=500,
        null=True,
        blank=True,
        help_text="Uploaded deposit slip or transfer screenshot.",
    )
    receipt_original_name = models.CharField(
        max_length=255,
        blank=True,
        default="",
        help_text="Original filename of the uploaded receipt.",
    )
    receipt_content_type = models.CharField(
        max_length=100,
        blank=True,
        default="",
        help_text="MIME type of the uploaded receipt.",
    )
    receipt_size = models.PositiveIntegerField(
        null=True,
        blank=True,
        help_text="Size of the uploaded receipt file in bytes.",
    )
    receipt_uploaded_at = models.DateTimeField(
        null=True,
        blank=True,
        help_text="Timestamp when the receipt file was uploaded.",
    )
    notes = models.TextField(
        blank=True,
        default="",
        help_text="Internal notes or verification commentary.",
    )
    metadata = models.JSONField(
        default=dict,
        blank=True,
        help_text="Gateway callback payloads, receipt metadata, or checkout parameters.",
    )

    class Meta:
        db_table = "billing_payment_transactions"
        verbose_name = "Payment Transaction"
        verbose_name_plural = "Payment Transactions"
        ordering: ClassVar = ["-created_at"]
        indexes: ClassVar = [
            models.Index(fields=["organization", "-created_at"]),
            models.Index(fields=["status"]),
            models.Index(fields=["tx_ref"]),
            models.Index(fields=["payment_method_type"]),
            models.Index(fields=["created_at"]),
            models.Index(fields=["bank_reference"]),
        ]

    def __str__(self) -> str:
        return f"{self.tx_ref} ({self.organization.name}) - {self.amount} {self.currency} [{self.status}]"

    @property
    def receipt_url(self) -> str | None:
        """Relative or absolute URL to download/view the receipt file."""
        if self.receipt_file and hasattr(self.receipt_file, "url"):
            return self.receipt_file.url
        return None

    @property
    def payment_method_name(self) -> str:
        """User-friendly name of the payment channel."""
        if self.payment_method_config:
            return self.payment_method_config.name
        return str(self.get_payment_method_type_display())

    @property
    def is_settled(self) -> bool:
        """Return True if transaction is verified and successfully paid."""
        return self.status == PaymentTransactionStatus.SUCCESSFUL

    @property
    def is_terminal(self) -> bool:
        """Return True if transaction is in a final state and can no longer transition."""
        return self.status in {
            PaymentTransactionStatus.SUCCESSFUL,
            PaymentTransactionStatus.FAILED,
            PaymentTransactionStatus.REJECTED,
            PaymentTransactionStatus.CANCELLED,
        }


class Invoice(BaseModel):
    """
    Formal tenant invoice and payment receipt record.

    Emitted upon successful settlement of a payment transaction.
    """

    invoice_number = models.CharField(
        max_length=50,
        unique=True,
        db_index=True,
        help_text="Sequential human-readable invoice identifier (e.g. INV-202610-0001).",
    )
    organization = models.ForeignKey(
        Organization,
        on_delete=models.PROTECT,
        related_name="invoices",
        help_text="Tenant organization billed.",
    )
    transaction = models.OneToOneField(
        PaymentTransaction,
        on_delete=models.CASCADE,
        related_name="invoice",
        help_text="Payment transaction settled for this invoice.",
    )
    amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
    )
    currency = models.CharField(
        max_length=10,
        default="ETB",
    )
    status = models.CharField(
        max_length=20,
        choices=InvoiceStatus.choices,
        default=InvoiceStatus.PAID,
    )
    billing_cycle = models.CharField(
        max_length=20,
        choices=BillingCycle.choices,
        default=BillingCycle.MONTHLY,
    )
    plan_name = models.CharField(
        max_length=100,
        help_text="Snapshot of the subscription plan name at time of issuance.",
    )
    period_start = models.DateTimeField(null=True, blank=True)
    period_end = models.DateTimeField(null=True, blank=True)
    issued_at = models.DateTimeField(default=timezone.now)
    paid_at = models.DateTimeField(null=True, blank=True)
    pdf_url = models.CharField(max_length=500, blank=True, default="")
    metadata = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = "billing_invoices"
        verbose_name = "Invoice"
        verbose_name_plural = "Invoices"
        ordering: ClassVar = ["-issued_at"]
        indexes: ClassVar = [
            models.Index(fields=["organization", "-issued_at"]),
            models.Index(fields=["status"]),
            models.Index(fields=["invoice_number"]),
        ]

    def __str__(self) -> str:
        return f"{self.invoice_number} ({self.organization.name}) - {self.amount} {self.currency}"
