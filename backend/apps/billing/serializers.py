"""
Serializers for Billing & Payment domain models and operations.
Startup Capability 04 — Billing & Payment Operations (Phase 04A).
"""

from __future__ import annotations

import uuid
from typing import Any, ClassVar

from billing.models import (
    Invoice,
    PaymentMethodConfig,
    PaymentMethodType,
    PaymentTransaction,
)
from rest_framework import serializers
from subscriptions.models import BillingCycle, Plan
from subscriptions.serializers import PlanSerializer


class PaymentMethodConfigSerializer(serializers.ModelSerializer):
    """Tenant-facing payment method channel serializer for checkout display."""

    method_type_display = serializers.CharField(
        source="get_method_type_display", read_only=True
    )

    class Meta:
        model = PaymentMethodConfig
        fields: ClassVar = [
            "id",
            "code",
            "name",
            "method_type",
            "method_type_display",
            "account_name",
            "account_number",
            "instructions",
            "is_active",
            "display_order",
            "metadata",
        ]
        read_only_fields: ClassVar = fields


class PaymentMethodConfigAdminSerializer(serializers.ModelSerializer):
    """Platform administrator serializer for managing payment methods and bank accounts."""

    method_type_display = serializers.CharField(
        source="get_method_type_display", read_only=True
    )

    class Meta:
        model = PaymentMethodConfig
        fields: ClassVar = [
            "id",
            "code",
            "name",
            "method_type",
            "method_type_display",
            "account_name",
            "account_number",
            "instructions",
            "is_active",
            "display_order",
            "metadata",
            "created_at",
            "updated_at",
        ]
        read_only_fields: ClassVar = ["id", "created_at", "updated_at"]

    def validate_code(self, value: str) -> str:
        value = value.lower().strip()
        qs = PaymentMethodConfig.objects.filter(code=value)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError(
                f"A payment method with code '{value}' already exists."
            )
        return value


class InvoiceSerializer(serializers.ModelSerializer):
    """Tenant and administrative invoice representation."""

    tx_ref = serializers.CharField(source="transaction.tx_ref", read_only=True)

    class Meta:
        model = Invoice
        fields: ClassVar = [
            "id",
            "invoice_number",
            "tx_ref",
            "amount",
            "currency",
            "status",
            "billing_cycle",
            "plan_name",
            "period_start",
            "period_end",
            "issued_at",
            "paid_at",
            "pdf_url",
            "metadata",
        ]
        read_only_fields: ClassVar = fields


class PaymentTransactionSerializer(serializers.ModelSerializer):
    """Compact payment transaction serializer for billing history tables."""

    plan_name = serializers.CharField(source="plan.name", read_only=True)
    plan_code = serializers.CharField(source="plan.code", read_only=True)
    payment_method_name = serializers.SerializerMethodField()
    status_display = serializers.CharField(
        source="get_status_display", read_only=True
    )
    invoice_number = serializers.SerializerMethodField()

    class Meta:
        model = PaymentTransaction
        fields: ClassVar = [
            "id",
            "tx_ref",
            "plan_name",
            "plan_code",
            "billing_cycle",
            "payment_type",
            "payment_method_type",
            "payment_method_name",
            "amount",
            "currency",
            "status",
            "status_display",
            "bank_reference",
            "receipt_url",
            "receipt_original_name",
            "receipt_uploaded_at",
            "paid_at",
            "created_at",
            "invoice_number",
        ]
        read_only_fields: ClassVar = fields

    def get_payment_method_name(self, obj: PaymentTransaction) -> str:
        if obj.payment_method_config:
            return obj.payment_method_config.name
        return obj.get_payment_method_type_display()

    def get_invoice_number(self, obj: PaymentTransaction) -> str | None:
        if hasattr(obj, "invoice") and obj.invoice:
            return obj.invoice.invoice_number
        return None


class PaymentTransactionDetailSerializer(serializers.ModelSerializer):
    """Full detail view of a payment transaction including invoice and verification info."""

    plan = PlanSerializer(read_only=True)
    payment_method_config = PaymentMethodConfigSerializer(read_only=True)
    invoice = InvoiceSerializer(read_only=True)
    initiated_by_name = serializers.SerializerMethodField()
    verified_by_name = serializers.SerializerMethodField()
    organization_name = serializers.CharField(source="organization.name", read_only=True)
    organization_slug = serializers.CharField(source="organization.slug", read_only=True)

    class Meta:
        model = PaymentTransaction
        fields: ClassVar = [
            "id",
            "tx_ref",
            "idempotency_key",
            "organization",
            "organization_name",
            "organization_slug",
            "plan",
            "billing_cycle",
            "payment_type",
            "payment_method_type",
            "payment_method_config",
            "amount",
            "currency",
            "status",
            "gateway_reference",
            "bank_reference",
            "receipt_url",
            "receipt_original_name",
            "receipt_content_type",
            "receipt_size",
            "receipt_uploaded_at",
            "failure_reason",
            "notes",
            "paid_at",
            "initiated_by_name",
            "verified_by_name",
            "verified_at",
            "metadata",
            "invoice",
            "created_at",
            "updated_at",
        ]
        read_only_fields: ClassVar = fields

    def get_initiated_by_name(self, obj: PaymentTransaction) -> str | None:
        if obj.initiated_by:
            return obj.initiated_by.get_full_name() or obj.initiated_by.email
        return None

    def get_verified_by_name(self, obj: PaymentTransaction) -> str | None:
        if obj.verified_by:
            return obj.verified_by.get_full_name() or obj.verified_by.email
        return None


class InitiatePaymentSerializer(serializers.Serializer):
    """Request payload for initiating a tenant subscription payment transaction."""

    plan_id = serializers.UUIDField(required=True)
    billing_cycle = serializers.ChoiceField(
        choices=BillingCycle.choices, default=BillingCycle.MONTHLY
    )
    payment_method_type = serializers.ChoiceField(
        choices=PaymentMethodType.choices, default=PaymentMethodType.CHAPA
    )
    payment_method_config_id = serializers.UUIDField(
        required=False, allow_null=True, default=None
    )
    idempotency_key = serializers.CharField(
        max_length=100, required=False, allow_blank=True, default=""
    )

    def validate_plan_id(self, value: uuid.UUID) -> Plan:
        try:
            plan = Plan.objects.get(id=value)
        except Plan.DoesNotExist:
            raise serializers.ValidationError("Selected subscription plan does not exist.")
        if plan.status != "ACTIVE":
            raise serializers.ValidationError(
                f"Selected plan '{plan.name}' is not currently active for purchase."
            )
        return plan

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        config_id = attrs.get("payment_method_config_id")
        if config_id:
            try:
                config = PaymentMethodConfig.objects.get(id=config_id, is_active=True)
                attrs["payment_method_config"] = config
            except PaymentMethodConfig.DoesNotExist:
                raise serializers.ValidationError(
                    {"payment_method_config_id": "Selected payment method is inactive or does not exist."}
                )
        return attrs


class PlatformPaymentTransactionSerializer(PaymentTransactionSerializer):
    """Platform administrator view with tenant identification."""

    organization_id = serializers.UUIDField(source="organization.id", read_only=True)
    organization_name = serializers.CharField(source="organization.name", read_only=True)
    organization_slug = serializers.CharField(source="organization.slug", read_only=True)

    class Meta(PaymentTransactionSerializer.Meta):
        fields: ClassVar = [
            *PaymentTransactionSerializer.Meta.fields,
            "organization_id",
            "organization_name",
            "organization_slug",
            "gateway_reference",
        ]


class ChapaInitializeSerializer(serializers.Serializer):
    """Request payload to initiate Chapa online checkout."""

    plan_id = serializers.UUIDField(required=True)
    billing_cycle = serializers.ChoiceField(
        choices=BillingCycle.choices, default=BillingCycle.MONTHLY
    )
    idempotency_key = serializers.CharField(
        max_length=100, required=False, allow_blank=True, default=""
    )
    return_url = serializers.URLField(
        required=False, allow_blank=True, default=""
    )

    def validate_plan_id(self, value: uuid.UUID) -> Plan:
        try:
            plan = Plan.objects.get(id=value)
        except Plan.DoesNotExist:
            raise serializers.ValidationError("Selected subscription plan does not exist.")
        if plan.status != "ACTIVE":
            raise serializers.ValidationError(
                f"Selected plan '{plan.name}' is not currently active for purchase."
            )
        return plan


class ChapaInitializeResponseSerializer(serializers.Serializer):
    """Response returned upon successful Chapa initialization."""

    checkout_url = serializers.URLField()
    tx_ref = serializers.CharField()
    transaction = PaymentTransactionDetailSerializer()


class ChapaVerifySerializer(serializers.Serializer):
    """Request payload to verify Chapa transaction server-side."""

    tx_ref = serializers.CharField(max_length=100, required=True)


class ManualPaymentInitiateSerializer(serializers.Serializer):
    """Request payload to initiate a manual Ethiopian bank transfer or Telebirr payment."""

    plan_id = serializers.UUIDField(required=True)
    billing_cycle = serializers.ChoiceField(
        choices=BillingCycle.choices, default=BillingCycle.MONTHLY
    )
    payment_method_config_id = serializers.UUIDField(required=True)
    bank_reference = serializers.CharField(
        max_length=150, required=False, allow_blank=True, default=""
    )
    notes = serializers.CharField(
        max_length=500, required=False, allow_blank=True, default=""
    )
    idempotency_key = serializers.CharField(
        max_length=100, required=False, allow_blank=True, default=""
    )
    receipt_file = serializers.FileField(required=False, allow_null=True)

    def validate_plan_id(self, value: uuid.UUID) -> Plan:
        try:
            plan = Plan.objects.get(id=value)
        except Plan.DoesNotExist:
            raise serializers.ValidationError("Selected subscription plan does not exist.")
        if plan.status != "ACTIVE":
            raise serializers.ValidationError(
                f"Selected plan '{plan.name}' is not currently active for purchase."
            )
        return plan

    def validate_payment_method_config_id(self, value: uuid.UUID) -> PaymentMethodConfig:
        try:
            config = PaymentMethodConfig.objects.get(id=value, is_active=True)
        except PaymentMethodConfig.DoesNotExist:
            raise serializers.ValidationError(
                "Selected payment method is inactive or does not exist."
            )
        if config.method_type not in {
            PaymentMethodType.BANK_TRANSFER,
            PaymentMethodType.TELEBIRR,
        }:
            raise serializers.ValidationError(
                f"Payment method '{config.name}' is not a manual bank transfer or Telebirr channel."
            )
        return config


class ReceiptUploadSerializer(serializers.Serializer):
    """Request payload for attaching or replacing proof-of-payment receipt slip."""

    receipt_file = serializers.FileField(required=True)
    bank_reference = serializers.CharField(
        max_length=150, required=False, allow_blank=True, default=""
    )
    notes = serializers.CharField(
        max_length=500, required=False, allow_blank=True, default=""
    )


class PaymentApprovalSerializer(serializers.Serializer):
    """Payload for platform staff approving a pending payment transaction."""

    notes = serializers.CharField(
        max_length=500, required=False, allow_blank=True, default=""
    )


class PaymentRejectionSerializer(serializers.Serializer):
    """Payload for platform staff rejecting a pending payment transaction."""

    rejection_reason = serializers.CharField(
        max_length=300, required=True, allow_blank=False
    )
    notes = serializers.CharField(
        max_length=500, required=False, allow_blank=True, default=""
    )


class PaymentChannelSummarySerializer(serializers.Serializer):
    """Summary of transaction counts and volume per channel."""

    method_type = serializers.CharField()
    count = serializers.IntegerField()
    revenue = serializers.FloatField()


class PaymentReconciliationSummarySerializer(serializers.Serializer):
    """Revenue and settlement reconciliation summary."""

    total_revenue = serializers.FloatField()
    currency = serializers.CharField(default="ETB")
    total_transactions = serializers.IntegerField()
    pending_count = serializers.IntegerField()
    successful_count = serializers.IntegerField()
    rejected_count = serializers.IntegerField()
    failed_count = serializers.IntegerField()
    cancelled_count = serializers.IntegerField()
    channels = PaymentChannelSummarySerializer(many=True)

