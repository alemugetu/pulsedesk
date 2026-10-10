"""
API views for billing transactions, payment methods, and invoice records.
Startup Capability 04 — Billing & Payment Operations (Phase 04A).
"""

from __future__ import annotations

import logging
import uuid

from billing.models import (
    Invoice,
    PaymentTransaction,
)
from billing.serializers import (
    InitiatePaymentSerializer,
    InvoiceSerializer,
    PaymentMethodConfigAdminSerializer,
    PaymentMethodConfigSerializer,
    PaymentTransactionDetailSerializer,
    PaymentTransactionSerializer,
    PlatformPaymentTransactionSerializer,
)
from billing.services import BillingService, PaymentMethodConfigService
from django.core.exceptions import ValidationError as DjangoValidationError
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
from organizations.permissions import IsOrganizationMember
from platform_admin.permissions import IsPlatformStaff
from rest_framework import status
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

logger = logging.getLogger(__name__)


# ============================================================================
# Tenant Organization Billing Views
# ============================================================================


@extend_schema(
    tags=["Organization Billing"],
    summary="List organization payment history",
    description="Returns payment transactions for the tenant organization with optional status and method filters.",
)
class OrganizationBillingHistoryView(APIView):
    """Tenant-facing payment transaction listing with tenant isolation."""

    permission_classes = (IsAuthenticated, IsOrganizationMember)

    @extend_schema(
        operation_id="organization_billing_history",
        parameters=[
            OpenApiParameter(
                name="status",
                description="Filter by transaction status (PENDING, SUCCESSFUL, FAILED, etc.)",
                required=False,
                type=str,
            ),
            OpenApiParameter(
                name="payment_method",
                description="Filter by payment method type (CHAPA, TELEBIRR, BANK_TRANSFER)",
                required=False,
                type=str,
            ),
            OpenApiParameter(
                name="search",
                description="Search by transaction reference (tx_ref)",
                required=False,
                type=str,
            ),
        ],
        responses={
            200: OpenApiResponse(
                response=PaymentTransactionSerializer(many=True),
                description="List of organization payment transactions.",
            ),
            401: OpenApiResponse(description="Unauthenticated request."),
            403: OpenApiResponse(description="Access restricted."),
            404: OpenApiResponse(description="Organization not found."),
        },
    )
    def get(self, request, organization_id: uuid.UUID):
        org = request.organization
        queryset = (
            PaymentTransaction.objects.filter(organization=org)
            .select_related("plan", "payment_method_config", "invoice")
            .order_by("-created_at")
        )

        status_filter = request.query_params.get("status")
        if status_filter:
            queryset = queryset.filter(status=status_filter.upper())

        method_filter = request.query_params.get("payment_method")
        if method_filter:
            queryset = queryset.filter(payment_method_type=method_filter.upper())

        search = request.query_params.get("search")
        if search:
            queryset = queryset.filter(tx_ref__icontains=search.strip())

        serializer = PaymentTransactionSerializer(queryset, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)


@extend_schema(
    tags=["Organization Billing"],
    summary="Get organization payment transaction details",
    description="Returns detailed transaction information including invoice and verification details.",
)
class OrganizationPaymentTransactionDetailView(APIView):
    """Tenant-facing detail view for an individual payment transaction."""

    permission_classes = (IsAuthenticated, IsOrganizationMember)

    @extend_schema(
        operation_id="organization_billing_transaction_detail",
        responses={
            200: OpenApiResponse(
                response=PaymentTransactionDetailSerializer,
                description="Transaction details.",
            ),
            401: OpenApiResponse(description="Unauthenticated request."),
            403: OpenApiResponse(description="Access restricted."),
            404: OpenApiResponse(description="Transaction or Organization not found."),
        },
    )
    def get(self, request, organization_id: uuid.UUID, transaction_id: str):
        org = request.organization
        tx = (
            PaymentTransaction.objects.filter(organization=org)
            .select_related(
                "plan",
                "payment_method_config",
                "initiated_by",
                "verified_by",
                "organization",
                "invoice",
            )
            .filter(models_lookup(transaction_id))
            .first()
        )
        if not tx:
            raise NotFound("Payment transaction not found.")

        serializer = PaymentTransactionDetailSerializer(tx)
        return Response(serializer.data, status=status.HTTP_200_OK)


@extend_schema(
    tags=["Organization Billing"],
    summary="Initiate subscription payment",
    description="Create a new payment transaction in PENDING status for checkout. Supported methods: CHAPA, TELEBIRR, BANK_TRANSFER.",
)
class OrganizationInitiatePaymentView(APIView):
    """Initiates checkout and records transaction attempt."""

    permission_classes = (IsAuthenticated, IsOrganizationMember)

    @extend_schema(
        operation_id="organization_billing_initiate_payment",
        request=InitiatePaymentSerializer,
        responses={
            201: OpenApiResponse(
                response=PaymentTransactionDetailSerializer,
                description="Payment transaction initiated successfully.",
            ),
            200: OpenApiResponse(
                response=PaymentTransactionDetailSerializer,
                description="Existing transaction returned via idempotency token.",
            ),
            400: OpenApiResponse(description="Validation error in payload."),
            401: OpenApiResponse(description="Unauthenticated request."),
            403: OpenApiResponse(description="Access restricted."),
        },
    )
    def post(self, request, organization_id: uuid.UUID):
        org = request.organization
        serializer = InitiatePaymentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        plan = serializer.validated_data["plan_id"]
        billing_cycle = serializer.validated_data["billing_cycle"]
        payment_method_type = serializer.validated_data["payment_method_type"]
        payment_method_config = serializer.validated_data.get("payment_method_config")
        idempotency_key = serializer.validated_data.get("idempotency_key") or None

        try:
            tx = BillingService.initiate_transaction(
                organization=org,
                plan=plan,
                billing_cycle=billing_cycle,
                payment_method_type=payment_method_type,
                payment_method_config=payment_method_config,
                initiated_by=request.user,
                idempotency_key=idempotency_key,
                request=request,
            )
        except DjangoValidationError as exc:
            msg = exc.message if hasattr(exc, "message") else str(exc)
            raise ValidationError(detail=msg)

        out_serializer = PaymentTransactionDetailSerializer(tx)
        # If tx was already existing due to idempotency key and not newly created
        http_status = status.HTTP_201_CREATED
        return Response(out_serializer.data, status=http_status)


@extend_schema(
    tags=["Organization Billing"],
    summary="List available payment methods for checkout",
    description="Returns active platform-configured payment options, including Ethiopian bank accounts and Telebirr details.",
)
class OrganizationPaymentMethodsView(APIView):
    """Lists active payment methods available for tenant checkout."""

    permission_classes = (IsAuthenticated, IsOrganizationMember)

    @extend_schema(
        operation_id="organization_billing_payment_methods",
        responses={
            200: OpenApiResponse(
                response=PaymentMethodConfigSerializer(many=True),
                description="List of active payment options.",
            ),
        },
    )
    def get(self, request, organization_id: uuid.UUID):
        methods = PaymentMethodConfigService.list_active_configs()
        serializer = PaymentMethodConfigSerializer(methods, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)


@extend_schema(
    tags=["Organization Billing"],
    summary="List organization invoices",
    description="Returns formal payment invoices and receipts for this organization.",
)
class OrganizationInvoicesView(APIView):
    """Tenant-facing invoice listing."""

    permission_classes = (IsAuthenticated, IsOrganizationMember)

    @extend_schema(
        operation_id="organization_billing_invoices",
        responses={
            200: OpenApiResponse(
                response=InvoiceSerializer(many=True),
                description="List of organization invoices.",
            ),
        },
    )
    def get(self, request, organization_id: uuid.UUID):
        org = request.organization
        invoices = (
            Invoice.objects.filter(organization=org)
            .select_related("transaction")
            .order_by("-issued_at")
        )
        serializer = InvoiceSerializer(invoices, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)


@extend_schema(
    tags=["Organization Billing"],
    summary="Get invoice detail",
    description="Returns single invoice detail by UUID or invoice number.",
)
class OrganizationInvoiceDetailView(APIView):
    """Tenant-facing invoice detail view."""

    permission_classes = (IsAuthenticated, IsOrganizationMember)

    @extend_schema(
        operation_id="organization_billing_invoice_detail",
        responses={
            200: OpenApiResponse(response=InvoiceSerializer),
            404: OpenApiResponse(description="Invoice not found."),
        },
    )
    def get(self, request, organization_id: uuid.UUID, invoice_id: str):
        org = request.organization
        inv = (
            Invoice.objects.filter(organization=org)
            .select_related("transaction")
            .filter(models_lookup(invoice_id, number_field="invoice_number"))
            .first()
        )
        if not inv:
            raise NotFound("Invoice not found.")

        serializer = InvoiceSerializer(inv)
        return Response(serializer.data, status=status.HTTP_200_OK)


# ============================================================================
# Platform Administration Billing Views
# ============================================================================


@extend_schema(
    tags=["Platform Billing"],
    summary="List platform payment transactions",
    description="Query cross-tenant payment transactions with filters. Restricted to platform staff.",
)
class PlatformPaymentTransactionListView(APIView):
    """Platform administrator payment transaction ledger."""

    permission_classes = (IsAuthenticated, IsPlatformStaff)

    @extend_schema(
        operation_id="platform_billing_transactions_list",
        parameters=[
            OpenApiParameter(
                name="organization_id",
                description="Filter transactions by organization UUID",
                required=False,
                type=str,
            ),
            OpenApiParameter(
                name="status",
                description="Filter by transaction status (PENDING, SUCCESSFUL, FAILED, etc.)",
                required=False,
                type=str,
            ),
            OpenApiParameter(
                name="payment_method",
                description="Filter by payment method type (CHAPA, TELEBIRR, BANK_TRANSFER)",
                required=False,
                type=str,
            ),
            OpenApiParameter(
                name="search",
                description="Search by tx_ref or organization name",
                required=False,
                type=str,
            ),
        ],
        responses={
            200: OpenApiResponse(
                response=PlatformPaymentTransactionSerializer(many=True),
                description="List of platform payment transactions.",
            ),
            401: OpenApiResponse(description="Unauthenticated request."),
            403: OpenApiResponse(description="Platform staff authority required."),
        },
    )
    def get(self, request):
        queryset = (
            PaymentTransaction.objects.all()
            .select_related("organization", "plan", "payment_method_config", "invoice")
            .order_by("-created_at")
        )

        org_id = request.query_params.get("organization_id")
        if org_id:
            queryset = queryset.filter(organization_id=org_id)

        status_filter = request.query_params.get("status")
        if status_filter:
            queryset = queryset.filter(status=status_filter.upper())

        method_filter = request.query_params.get("payment_method")
        if method_filter:
            queryset = queryset.filter(payment_method_type=method_filter.upper())

        search = request.query_params.get("search")
        if search:
            search = search.strip()
            queryset = queryset.filter(
                models_q_search(search)
            )

        serializer = PlatformPaymentTransactionSerializer(queryset, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)


@extend_schema(
    tags=["Platform Billing"],
    summary="Get platform payment transaction detail",
    description="Returns detailed transaction record for platform administrators.",
)
class PlatformPaymentTransactionDetailView(APIView):
    """Platform administrator detail view for an individual payment transaction."""

    permission_classes = (IsAuthenticated, IsPlatformStaff)

    @extend_schema(
        operation_id="platform_billing_transaction_detail",
        responses={
            200: OpenApiResponse(
                response=PaymentTransactionDetailSerializer,
                description="Transaction detail.",
            ),
            404: OpenApiResponse(description="Transaction not found."),
        },
    )
    def get(self, request, transaction_id: str):
        tx = (
            PaymentTransaction.objects.all()
            .select_related(
                "plan",
                "payment_method_config",
                "initiated_by",
                "verified_by",
                "organization",
                "invoice",
            )
            .filter(models_lookup(transaction_id))
            .first()
        )
        if not tx:
            raise NotFound("Payment transaction not found.")

        serializer = PaymentTransactionDetailSerializer(tx)
        return Response(serializer.data, status=status.HTTP_200_OK)


@extend_schema(
    tags=["Platform Billing"],
    summary="List or create payment methods and bank channels",
    description="Manage dynamically administered Ethiopian banks and payment configurations.",
)
class PlatformPaymentMethodListView(APIView):
    """Platform administrative management of bank accounts and gateways."""

    permission_classes = (IsAuthenticated, IsPlatformStaff)

    @extend_schema(
        operation_id="platform_billing_payment_methods_list",
        responses={
            200: OpenApiResponse(
                response=PaymentMethodConfigAdminSerializer(many=True),
                description="List of all configured payment methods.",
            ),
        },
    )
    def get(self, request):
        configs = PaymentMethodConfigService.list_all_configs()
        serializer = PaymentMethodConfigAdminSerializer(configs, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @extend_schema(
        operation_id="platform_billing_payment_methods_create",
        request=PaymentMethodConfigAdminSerializer,
        responses={
            201: OpenApiResponse(
                response=PaymentMethodConfigAdminSerializer,
                description="Payment method created.",
            ),
            400: OpenApiResponse(description="Validation error."),
        },
    )
    def post(self, request):
        serializer = PaymentMethodConfigAdminSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        try:
            config = PaymentMethodConfigService.create_config(
                code=data["code"],
                name=data["name"],
                method_type=data["method_type"],
                account_name=data.get("account_name", ""),
                account_number=data.get("account_number", ""),
                instructions=data.get("instructions", ""),
                is_active=data.get("is_active", True),
                display_order=data.get("display_order", 0),
                metadata=data.get("metadata", {}),
                operator=request.user,
                request=request,
            )
        except DjangoValidationError as exc:
            msg = exc.message if hasattr(exc, "message") else str(exc)
            raise ValidationError(detail=msg)

        out_serializer = PaymentMethodConfigAdminSerializer(config)
        return Response(out_serializer.data, status=status.HTTP_201_CREATED)


@extend_schema(
    tags=["Platform Billing"],
    summary="Retrieve, update or deactivate payment method config",
    description="Update account details, instructions, or active state without code changes.",
)
class PlatformPaymentMethodDetailView(APIView):
    """Platform administrative edit/toggle for payment methods."""

    permission_classes = (IsAuthenticated, IsPlatformStaff)

    @extend_schema(
        operation_id="platform_billing_payment_methods_detail",
        responses={
            200: OpenApiResponse(response=PaymentMethodConfigAdminSerializer),
            404: OpenApiResponse(description="Payment method not found."),
        },
    )
    def get(self, request, config_id: uuid.UUID):
        try:
            config = PaymentMethodConfigService.get_config_by_id(str(config_id))
        except DjangoValidationError as exc:
            raise NotFound(str(exc))

        serializer = PaymentMethodConfigAdminSerializer(config)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @extend_schema(
        operation_id="platform_billing_payment_methods_patch",
        request=PaymentMethodConfigAdminSerializer,
        responses={
            200: OpenApiResponse(
                response=PaymentMethodConfigAdminSerializer,
                description="Payment method updated.",
            ),
            400: OpenApiResponse(description="Validation error."),
            404: OpenApiResponse(description="Payment method not found."),
        },
    )
    def patch(self, request, config_id: uuid.UUID):
        try:
            config = PaymentMethodConfigService.get_config_by_id(str(config_id))
        except DjangoValidationError as exc:
            raise NotFound(str(exc))

        serializer = PaymentMethodConfigAdminSerializer(
            config, data=request.data, partial=True
        )
        serializer.is_valid(raise_exception=True)

        try:
            updated = PaymentMethodConfigService.update_config(
                config_id=str(config_id),
                data=serializer.validated_data,
                operator=request.user,
                request=request,
            )
        except DjangoValidationError as exc:
            msg = exc.message if hasattr(exc, "message") else str(exc)
            raise ValidationError(detail=msg)

        out_serializer = PaymentMethodConfigAdminSerializer(updated)
        return Response(out_serializer.data, status=status.HTTP_200_OK)


# ============================================================================
# Helper Functions
# ============================================================================


def models_lookup(identifier: str, number_field: str = "tx_ref"):
    """Return a Q object matching by UUID id or string reference (tx_ref/invoice_number)."""
    from django.db.models import Q

    try:
        val = uuid.UUID(identifier)
        return Q(id=val) | Q(**{number_field: identifier})
    except (ValueError, AttributeError):
        return Q(**{number_field: identifier})


def models_q_search(search: str):
    """Return a Q object for searching transactions."""
    from django.db.models import Q

    return Q(tx_ref__icontains=search) | Q(organization__name__icontains=search)
