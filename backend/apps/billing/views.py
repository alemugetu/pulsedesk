"""
API views for billing transactions, payment methods, and invoice records.
Startup Capability 04 — Billing & Payment Operations (Phase 04A).
"""

from __future__ import annotations

import logging
import uuid

from django.core.exceptions import ValidationError as DjangoValidationError
from django.http import FileResponse
from rest_framework import serializers, status
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from billing.chapa import ChapaAPIError, ChapaService
from billing.manual_payment import ManualPaymentService
from billing.models import (
    Invoice,
    PaymentMethodType,
    PaymentTransaction,
)
from billing.reconciliation import PaymentReconciliationService
from billing.serializers import (
    ChapaInitializeResponseSerializer,
    ChapaInitializeSerializer,
    ChapaVerifySerializer,
    InitiatePaymentSerializer,
    InvoiceSerializer,
    ManualPaymentInitiateSerializer,
    PaymentApprovalSerializer,
    PaymentMethodConfigAdminSerializer,
    PaymentMethodConfigSerializer,
    PaymentReconciliationSummarySerializer,
    PaymentRejectionSerializer,
    PaymentTransactionDetailSerializer,
    PaymentTransactionSerializer,
    PlatformPaymentTransactionSerializer,
    ReceiptUploadSerializer,
)
from billing.services import BillingService, PaymentMethodConfigService
from drf_spectacular.utils import (
    OpenApiParameter,
    OpenApiResponse,
    extend_schema,
    inline_serializer,
)
from organizations.models import Organization
from organizations.permissions import IsOrganizationMember
from platform_admin.permissions import IsPlatformStaff
from subscriptions.models import Plan, PlanStatus
from subscriptions.serializers import PlanSerializer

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
    summary="Initialize Chapa online payment checkout",
    description="Initiates hosted Chapa payment checkout for a subscription plan and returns checkout_url.",
)
class OrganizationChapaInitializeView(APIView):
    """Initializes Chapa gateway checkout for tenant subscription."""

    permission_classes = (IsAuthenticated, IsOrganizationMember)

    @extend_schema(
        operation_id="organization_billing_chapa_initialize",
        request=ChapaInitializeSerializer,
        responses={
            200: OpenApiResponse(
                response=ChapaInitializeResponseSerializer,
                description="Chapa checkout URL and transaction reference.",
            ),
            400: OpenApiResponse(description="Validation or gateway error."),
        },
    )
    def post(self, request, organization_id: uuid.UUID):
        org = request.organization
        serializer = ChapaInitializeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        plan = serializer.validated_data["plan_id"]
        billing_cycle = serializer.validated_data["billing_cycle"]
        idempotency_key = serializer.validated_data.get("idempotency_key") or None
        return_url = serializer.validated_data.get("return_url") or None

        # 1. Create or retrieve PENDING transaction
        try:
            tx = BillingService.initiate_transaction(
                organization=org,
                plan=plan,
                billing_cycle=billing_cycle,
                payment_method_type=PaymentMethodType.CHAPA,
                initiated_by=request.user,
                idempotency_key=idempotency_key,
                request=request,
            )
        except DjangoValidationError as exc:
            msg = exc.message if hasattr(exc, "message") else str(exc)
            raise ValidationError(detail=msg)

        # 2. Initialize with Chapa gateway
        try:
            checkout_url, tx = ChapaService.initialize_payment(
                transaction=tx,
                user=request.user,
                return_url=return_url,
            )
        except (ChapaAPIError, DjangoValidationError) as exc:
            raise ValidationError(detail=str(exc))

        tx_detail = PaymentTransactionDetailSerializer(tx).data
        return Response(
            {
                "checkout_url": checkout_url,
                "tx_ref": tx.tx_ref,
                "transaction": tx_detail,
            },
            status=status.HTTP_200_OK,
        )


@extend_schema(
    tags=["Organization Billing"],
    summary="Verify Chapa payment transaction server-side",
    description="Verify transaction status directly with Chapa API server-side and activate subscription upon success.",
)
class OrganizationChapaVerifyView(APIView):
    """Server-side verification of Chapa payment transaction."""

    permission_classes = (IsAuthenticated, IsOrganizationMember)

    @extend_schema(
        operation_id="organization_billing_chapa_verify",
        request=ChapaVerifySerializer,
        responses={
            200: OpenApiResponse(
                response=PaymentTransactionDetailSerializer,
                description="Verified payment transaction with updated status.",
            ),
            400: OpenApiResponse(description="Verification failed or validation error."),
            404: OpenApiResponse(description="Transaction not found in organization."),
        },
    )
    def post(self, request, organization_id: uuid.UUID):
        org = request.organization
        serializer = ChapaVerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        tx_ref = serializer.validated_data["tx_ref"]

        # Tenant isolation check: ensure transaction belongs to request.organization
        tx = PaymentTransaction.objects.filter(tx_ref=tx_ref, organization=org).first()
        if not tx:
            raise NotFound("Transaction not found for this organization.")

        try:
            verified_tx = ChapaService.verify_and_settle(
                tx_ref=tx_ref,
                actor=request.user,
                request=request,
            )
        except (ChapaAPIError, DjangoValidationError) as exc:
            msg = getattr(exc, "message", str(exc))
            raise ValidationError(detail=msg)

        out_serializer = PaymentTransactionDetailSerializer(verified_tx)
        return Response(out_serializer.data, status=status.HTTP_200_OK)


# ============================================================================
# Manual Payment & Receipt Views (Phase 04C)
# ============================================================================


@extend_schema(
    tags=["Organization Billing"],
    summary="Initiate manual payment (Bank Transfer or Telebirr)",
    description="Initiate an offline or manual payment with bank deposit reference and optional receipt slip attachment.",
)
class OrganizationManualPaymentInitiateView(APIView):
    """Initiates a manual bank transfer or Telebirr payment transaction in PENDING status."""

    permission_classes = (IsAuthenticated, IsOrganizationMember)
    parser_classes = (MultiPartParser, FormParser, JSONParser)

    @extend_schema(
        operation_id="organization_billing_manual_initiate",
        request=ManualPaymentInitiateSerializer,
        responses={
            201: OpenApiResponse(
                response=PaymentTransactionDetailSerializer,
                description="Manual payment transaction initiated in PENDING status.",
            ),
            400: OpenApiResponse(description="Validation error in payload or file."),
            401: OpenApiResponse(description="Unauthenticated request."),
            403: OpenApiResponse(description="Access restricted."),
        },
    )
    def post(self, request, organization_id: uuid.UUID):
        org = request.organization
        serializer = ManualPaymentInitiateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        plan = serializer.validated_data["plan_id"]
        billing_cycle = serializer.validated_data["billing_cycle"]
        config = serializer.validated_data["payment_method_config_id"]
        bank_reference = serializer.validated_data.get("bank_reference", "")
        notes = serializer.validated_data.get("notes", "")
        idempotency_key = serializer.validated_data.get("idempotency_key") or None
        receipt_file = request.FILES.get("receipt_file") or serializer.validated_data.get(
            "receipt_file"
        )

        try:
            tx = ManualPaymentService.initiate_manual_payment(
                organization=org,
                plan=plan,
                payment_method_config_id=str(config.id),
                billing_cycle=billing_cycle,
                bank_reference=bank_reference,
                notes=notes,
                receipt_file=receipt_file,
                idempotency_key=idempotency_key,
                initiated_by=request.user,
                request=request,
            )
        except DjangoValidationError as exc:
            msg = getattr(exc, "message", str(exc))
            raise ValidationError(detail=msg)

        out_serializer = PaymentTransactionDetailSerializer(tx)
        return Response(out_serializer.data, status=status.HTTP_201_CREATED)


@extend_schema(
    tags=["Organization Billing"],
    summary="Upload, update, or download transaction receipt slip",
    description="Attach an image or PDF proof-of-payment receipt slip to an existing PENDING payment transaction, or securely download the receipt file.",
)
class OrganizationReceiptView(APIView):
    """Upload or download receipt slip for a payment transaction."""

    permission_classes = (IsAuthenticated,)
    parser_classes = (MultiPartParser, FormParser)

    @extend_schema(
        operation_id="organization_billing_receipt_download",
        summary="Download or view receipt slip",
        responses={
            200: OpenApiResponse(description="Binary file stream of the receipt."),
            403: OpenApiResponse(description="Permission denied."),
            404: OpenApiResponse(description="Transaction or receipt not found."),
        },
    )
    def get(self, request, organization_id: uuid.UUID, transaction_id: str):
        is_staff = getattr(request.user, "is_staff", False) or getattr(
            request.user, "is_platform_admin", False
        )

        try:
            org_instance = Organization.objects.get(id=organization_id)
        except Organization.DoesNotExist:
            raise NotFound("Organization not found.")

        if not is_staff:
            from organizations.selectors import user_has_active_membership

            if not user_has_active_membership(request.user, org_instance):
                raise PermissionDenied(
                    "You do not have access to this organization's billing documents."
                )

        try:
            tx = PaymentTransaction.objects.get(
                id=transaction_id,
                organization=org_instance,
            )
        except (PaymentTransaction.DoesNotExist, ValueError):
            raise NotFound("Payment transaction not found.")

        if not tx.receipt_file:
            raise NotFound("No proof-of-payment receipt attached to this transaction.")

        try:
            file_handle = tx.receipt_file.open("rb")
        except (OSError, ValueError):
            raise NotFound("Receipt file could not be read from storage.")

        filename = tx.receipt_original_name or f"receipt_{tx.tx_ref}"
        content_type = tx.receipt_content_type or "application/octet-stream"

        response = FileResponse(file_handle, content_type=content_type)
        response["Content-Disposition"] = f'inline; filename="{filename}"'
        return response

    @extend_schema(
        operation_id="organization_billing_receipt_upload",
        summary="Upload or update receipt slip",
        request=ReceiptUploadSerializer,
        responses={
            200: OpenApiResponse(
                response=PaymentTransactionDetailSerializer,
                description="Receipt slip attached successfully.",
            ),
            400: OpenApiResponse(description="Validation error or invalid file."),
            403: OpenApiResponse(description="Permission denied."),
            404: OpenApiResponse(description="Transaction not found."),
        },
    )
    def post(self, request, organization_id: uuid.UUID, transaction_id: str):
        is_staff = getattr(request.user, "is_staff", False) or getattr(
            request.user, "is_platform_admin", False
        )

        try:
            org = Organization.objects.get(id=organization_id)
        except Organization.DoesNotExist:
            raise NotFound("Organization not found.")

        if not is_staff:
            from organizations.selectors import user_has_active_membership

            if not user_has_active_membership(request.user, org):
                raise PermissionDenied(
                    "You do not have access to this organization's billing documents."
                )

        serializer = ReceiptUploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        receipt_file = request.FILES.get("receipt_file") or serializer.validated_data.get(
            "receipt_file"
        )
        bank_reference = serializer.validated_data.get("bank_reference")
        notes = serializer.validated_data.get("notes")

        if not receipt_file:
            raise ValidationError(detail={"receipt_file": "Receipt file is required."})

        try:
            tx = ManualPaymentService.attach_receipt(
                organization=org,
                transaction_id=transaction_id,
                receipt_file=receipt_file,
                bank_reference=bank_reference,
                notes=notes,
                actor=request.user,
                request=request,
            )
        except DjangoValidationError as exc:
            msg = getattr(exc, "message", str(exc))
            raise ValidationError(detail=msg)

        out_serializer = PaymentTransactionDetailSerializer(tx)
        return Response(out_serializer.data, status=status.HTTP_200_OK)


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
    summary="List available subscription plans for checkout",
    description="Returns published active commercial subscription plans with tier limits, pricing in ETB, and feature flags.",
)
class OrganizationAvailablePlansView(APIView):
    """Lists published active subscription plans available for tenant upgrade/checkout."""

    permission_classes = (IsAuthenticated, IsOrganizationMember)

    @extend_schema(
        operation_id="organization_billing_available_plans",
        responses={
            200: OpenApiResponse(
                response=PlanSerializer(many=True),
                description="List of active subscription plans.",
            ),
        },
    )
    def get(self, request, organization_id: uuid.UUID):
        plans = Plan.objects.filter(status=PlanStatus.ACTIVE).order_by("price_monthly")
        serializer = PlanSerializer(plans, many=True)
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
            queryset = queryset.filter(models_q_search(search))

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
    summary="Approve pending payment transaction",
    description="Administrative verification and approval of a pending transaction. Generates invoice and activates subscription.",
)
class PlatformPaymentApproveView(APIView):
    """Platform administrator payment approval endpoint."""

    permission_classes = (IsAuthenticated, IsPlatformStaff)

    @extend_schema(
        operation_id="platform_billing_transaction_approve",
        request=PaymentApprovalSerializer,
        responses={
            200: OpenApiResponse(
                response=PaymentTransactionDetailSerializer,
                description="Transaction approved and subscription activated successfully.",
            ),
            400: OpenApiResponse(
                description="Validation error or transaction not in pending state."
            ),
            404: OpenApiResponse(description="Transaction not found."),
        },
    )
    def post(self, request, transaction_id: str):
        serializer = PaymentApprovalSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        notes = serializer.validated_data.get("notes", "")

        try:
            tx = PaymentReconciliationService.approve_transaction(
                transaction_id=transaction_id,
                operator=request.user,
                notes=notes,
                request=request,
            )
        except DjangoValidationError as exc:
            msg = getattr(exc, "message", str(exc))
            raise ValidationError(detail=msg)

        out_serializer = PaymentTransactionDetailSerializer(tx)
        return Response(out_serializer.data, status=status.HTTP_200_OK)


@extend_schema(
    tags=["Platform Billing"],
    summary="Reject pending payment transaction",
    description="Administrative rejection of a pending transaction with reason.",
)
class PlatformPaymentRejectView(APIView):
    """Platform administrator payment rejection endpoint."""

    permission_classes = (IsAuthenticated, IsPlatformStaff)

    @extend_schema(
        operation_id="platform_billing_transaction_reject",
        request=PaymentRejectionSerializer,
        responses={
            200: OpenApiResponse(
                response=PaymentTransactionDetailSerializer,
                description="Transaction rejected.",
            ),
            400: OpenApiResponse(description="Validation error or empty reason."),
            404: OpenApiResponse(description="Transaction not found."),
        },
    )
    def post(self, request, transaction_id: str):
        serializer = PaymentRejectionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        reason = serializer.validated_data["rejection_reason"]
        notes = serializer.validated_data.get("notes", "")

        try:
            tx = PaymentReconciliationService.reject_transaction(
                transaction_id=transaction_id,
                operator=request.user,
                rejection_reason=reason,
                notes=notes,
                request=request,
            )
        except DjangoValidationError as exc:
            msg = getattr(exc, "message", str(exc))
            raise ValidationError(detail=msg)

        out_serializer = PaymentTransactionDetailSerializer(tx)
        return Response(out_serializer.data, status=status.HTTP_200_OK)


@extend_schema(
    tags=["Platform Billing"],
    summary="Download or stream transaction receipt slip for platform administrators",
    description="Direct receipt streaming for platform staff reviewing transactions across any tenant.",
)
class PlatformReceiptStreamView(APIView):
    """Platform staff secure receipt download."""

    permission_classes = (IsAuthenticated, IsPlatformStaff)

    @extend_schema(
        operation_id="platform_billing_receipt_stream",
        responses={
            200: OpenApiResponse(description="Receipt file stream."),
            404: OpenApiResponse(description="Transaction or receipt file not found."),
        },
    )
    def get(self, request, transaction_id: str):
        tx = (
            PaymentTransaction.objects.filter(models_lookup(transaction_id))
            .select_related("organization")
            .first()
        )
        if not tx:
            raise NotFound("Payment transaction not found.")

        if not tx.receipt_file:
            raise NotFound("No receipt slip uploaded for this transaction.")

        try:
            file_handle = tx.receipt_file.open("rb")
        except OSError:
            raise NotFound("Receipt file cannot be located on disk.")

        filename = tx.receipt_original_name or f"receipt_{tx.tx_ref}.pdf"
        content_type = tx.receipt_content_type or "application/octet-stream"

        response = FileResponse(file_handle, content_type=content_type)
        response["Content-Disposition"] = f'inline; filename="{filename}"'
        return response


@extend_schema(
    tags=["Platform Billing"],
    summary="Get reconciliation summary and settlement metrics",
    description="Returns total revenue, pending count, success count, and channel breakdown.",
)
class PlatformBillingReconciliationView(APIView):
    """Platform administrator billing reconciliation and revenue summary."""

    permission_classes = (IsAuthenticated, IsPlatformStaff)

    @extend_schema(
        operation_id="platform_billing_reconciliation_summary",
        parameters=[
            OpenApiParameter(
                name="organization_id",
                description="Optional filter by organization UUID",
                required=False,
                type=str,
            ),
        ],
        responses={
            200: OpenApiResponse(response=PaymentReconciliationSummarySerializer),
        },
    )
    def get(self, request):
        org_id = request.query_params.get("organization_id")
        summary = PaymentReconciliationService.get_reconciliation_summary(organization_id=org_id)
        serializer = PaymentReconciliationSummarySerializer(summary)
        return Response(serializer.data, status=status.HTTP_200_OK)


@extend_schema(
    tags=["Platform Billing"],
    summary="Trigger active gateway payment reconciliation",
    description="Sweeps pending payment gateway transactions, verifies statuses with gateway APIs, settles verified payments, and expires stale checkouts.",
)
class PlatformBillingReconciliationSyncView(APIView):
    """Platform staff endpoint to execute on-demand gateway payment reconciliation."""

    permission_classes = (IsAuthenticated, IsPlatformStaff)

    @extend_schema(
        operation_id="platform_billing_reconciliation_sync",
        request=inline_serializer(
            name="ReconciliationSyncRequest",
            fields={
                "older_than_minutes": serializers.IntegerField(default=15, required=False),
                "max_records": serializers.IntegerField(default=50, required=False),
                "auto_expire_hours": serializers.IntegerField(default=24, required=False),
            },
        ),
        responses={
            200: OpenApiResponse(description="Reconciliation sweep completed."),
        },
    )
    def post(self, request):
        older_than_minutes = int(request.data.get("older_than_minutes", 15))
        max_records = int(request.data.get("max_records", 50))
        auto_expire_hours = int(request.data.get("auto_expire_hours", 24))

        result = PaymentReconciliationService.reconcile_gateway_transactions(
            older_than_minutes=older_than_minutes,
            max_records=max_records,
            auto_expire_hours=auto_expire_hours,
            operator=request.user,
            request=request,
        )
        return Response(result, status=status.HTTP_200_OK)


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

        serializer = PaymentMethodConfigAdminSerializer(config, data=request.data, partial=True)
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


@extend_schema(
    tags=["Billing Webhooks"],
    summary="Handle Chapa signed webhook notification",
    description="Idempotent webhook endpoint verifying Chapa HMAC signature and settling transaction status.",
)
class ChapaWebhookView(APIView):
    """Public webhook callback receiver for Chapa payment events."""

    permission_classes = (AllowAny,)
    authentication_classes = ()  # No user auth for public gateway webhooks

    @extend_schema(
        operation_id="billing_chapa_webhook",
        responses={
            200: OpenApiResponse(description="Webhook processed successfully."),
            400: OpenApiResponse(description="Invalid signature or payload."),
        },
    )
    def post(self, request):
        signature = request.headers.get("x-chapa-signature") or request.META.get(
            "HTTP_X_CHAPA_SIGNATURE"
        )
        raw_body = request.body

        success, message, _ = ChapaService.handle_webhook(
            raw_body=raw_body,
            signature=signature,
            request=request,
        )

        if not success:
            return Response(
                {"status": "error", "message": message},
                status=status.HTTP_400_BAD_REQUEST,
            )

        return Response(
            {"status": "success", "message": message},
            status=status.HTTP_200_OK,
        )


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
