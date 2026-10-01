"""Views for platform administration foundation."""

from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
from platform_admin.permissions import IsPlatformStaff, IsPlatformSuperuser
from platform_admin.selectors import (
    get_platform_organization_detail,
    get_platform_organization_metrics,
    list_platform_organizations,
)
from platform_admin.serializers import (
    PlatformAuthStatusSerializer,
    PlatformOrganizationDetailSerializer,
    PlatformOrganizationListSerializer,
    PlatformOrganizationMetricsSerializer,
    PlatformOrganizationStatusActionSerializer,
)
from platform_admin.services import PlatformAuthService, PlatformOrganizationService
from rest_framework import status
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView


@extend_schema(
    tags=["Platform"],
    summary="Verify platform staff authority",
    description=(
        "Returns the verified platform authority context of the authenticated user. "
        "Requires authenticated active platform staff or superuser. "
        "Tenant users and anonymous callers are rejected."
    ),
    responses={
        200: OpenApiResponse(
            response=PlatformAuthStatusSerializer,
            description="Platform staff authority verified.",
        ),
        401: OpenApiResponse(description="Unauthenticated request."),
        403: OpenApiResponse(description="Platform staff authority required."),
    },
)
class PlatformAuthStatusView(APIView):
    """Minimal authenticated platform endpoint to verify platform staff authorization."""

    permission_classes = (IsAuthenticated, IsPlatformStaff)

    def get(self, request):
        payload = PlatformAuthService.verify_platform_staff_access(request.user)
        serializer = PlatformAuthStatusSerializer(payload)
        return Response(serializer.data, status=status.HTTP_200_OK)


@extend_schema(
    tags=["Platform"],
    summary="Verify platform superuser authority",
    description=(
        "Returns the verified platform superuser context of the authenticated user. "
        "Requires authenticated active Django superuser. "
        "Non-superuser platform staff, tenant users, and anonymous callers are rejected."
    ),
    responses={
        200: OpenApiResponse(
            response=PlatformAuthStatusSerializer,
            description="Platform superuser authority verified.",
        ),
        401: OpenApiResponse(description="Unauthenticated request."),
        403: OpenApiResponse(description="Platform superuser authority required."),
    },
)
class PlatformSuperuserCheckView(APIView):
    """Minimal authenticated platform endpoint to verify platform superuser authorization."""

    permission_classes = (IsAuthenticated, IsPlatformSuperuser)

    def get(self, request):
        payload = PlatformAuthService.verify_platform_superuser_access(request.user)
        serializer = PlatformAuthStatusSerializer(payload)
        return Response(serializer.data, status=status.HTTP_200_OK)


class PlatformOrganizationPagination(PageNumberPagination):
    """Standard pagination for platform organization lists."""

    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100


@extend_schema(
    tags=["Platform Organizations"],
    summary="List all organizations (cross-tenant)",
    description=(
        "Returns a paginated list of all customer organizations across the entire platform. "
        "Supports search on name/slug and filtering by status (ACTIVE, SUSPENDED, ARCHIVED). "
        "Requires platform staff authority."
    ),
    parameters=[
        OpenApiParameter(
            name="search",
            description="Search organizations by name or slug",
            required=False,
            type=str,
        ),
        OpenApiParameter(
            name="status",
            description="Filter by organization status (ACTIVE, SUSPENDED, ARCHIVED)",
            required=False,
            type=str,
        ),
        OpenApiParameter(
            name="ordering",
            description="Order by created_at, name, status, members_count, incidents_count (prefix with - for descending)",
            required=False,
            type=str,
        ),
    ],
    responses={
        200: OpenApiResponse(
            response=PlatformOrganizationListSerializer(many=True),
            description="Paginated list of organizations.",
        ),
        401: OpenApiResponse(description="Unauthenticated request."),
        403: OpenApiResponse(description="Platform staff authority required."),
    },
)
class PlatformOrganizationListView(APIView):
    """Cross-tenant organization directory view for platform staff."""

    permission_classes = (IsAuthenticated, IsPlatformStaff)

    def get(self, request):
        search = request.query_params.get("search")
        org_status = request.query_params.get("status")
        ordering = request.query_params.get("ordering", "-created_at")

        qs = list_platform_organizations(
            search=search, status=org_status, ordering=ordering
        )

        paginator = PlatformOrganizationPagination()
        page = paginator.paginate_queryset(qs, request)
        serializer = PlatformOrganizationListSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)


@extend_schema(
    tags=["Platform Organizations"],
    summary="Get platform organization metrics",
    description="Returns aggregate organization metrics (total, active, suspended, archived). Requires platform staff.",
    responses={
        200: OpenApiResponse(
            response=PlatformOrganizationMetricsSerializer,
            description="Platform organization summary metrics.",
        ),
        401: OpenApiResponse(description="Unauthenticated request."),
        403: OpenApiResponse(description="Platform staff authority required."),
    },
)
class PlatformOrganizationMetricsView(APIView):
    """Aggregated organization metrics across all tenants."""

    permission_classes = (IsAuthenticated, IsPlatformStaff)

    def get(self, request):
        metrics = get_platform_organization_metrics()
        serializer = PlatformOrganizationMetricsSerializer(metrics)
        return Response(serializer.data, status=status.HTTP_200_OK)


@extend_schema(
    tags=["Platform Organizations"],
    summary="Get organization detail (cross-tenant)",
    description="Returns detailed metadata, owner contact, stats, and audit logs for an organization. Requires platform staff.",
    responses={
        200: OpenApiResponse(
            response=PlatformOrganizationDetailSerializer,
            description="Detailed organization representation.",
        ),
        401: OpenApiResponse(description="Unauthenticated request."),
        403: OpenApiResponse(description="Platform staff authority required."),
        404: OpenApiResponse(description="Organization not found."),
    },
)
class PlatformOrganizationDetailView(APIView):
    """Detailed view of a customer organization for platform staff."""

    permission_classes = (IsAuthenticated, IsPlatformStaff)

    def get(self, request, organization_id):
        detail = get_platform_organization_detail(organization_id)
        serializer = PlatformOrganizationDetailSerializer(detail)
        return Response(serializer.data, status=status.HTTP_200_OK)


@extend_schema(
    tags=["Platform Organizations"],
    summary="Suspend an organization",
    description="Transitions an active organization to SUSPENDED. Blocks tenant user access. Requires platform staff.",
    request=PlatformOrganizationStatusActionSerializer,
    responses={
        200: OpenApiResponse(
            response=PlatformOrganizationDetailSerializer,
            description="Organization suspended successfully.",
        ),
        400: OpenApiResponse(description="Invalid state transition."),
        401: OpenApiResponse(description="Unauthenticated request."),
        403: OpenApiResponse(description="Platform staff authority required."),
        404: OpenApiResponse(description="Organization not found."),
    },
)
class PlatformOrganizationSuspendView(APIView):
    """Action endpoint to suspend an active organization."""

    permission_classes = (IsAuthenticated, IsPlatformStaff)

    def post(self, request, organization_id):
        input_serializer = PlatformOrganizationStatusActionSerializer(data=request.data)
        input_serializer.is_valid(raise_exception=True)
        reason = input_serializer.validated_data.get("reason", "")

        result = PlatformOrganizationService.suspend_organization(
            organization_id=organization_id,
            user=request.user,
            reason=reason,
            request=request,
        )
        serializer = PlatformOrganizationDetailSerializer(result)
        return Response(serializer.data, status=status.HTTP_200_OK)


@extend_schema(
    tags=["Platform Organizations"],
    summary="Reactivate an organization",
    description="Transitions a suspended organization back to ACTIVE. Restores tenant user access. Requires platform staff.",
    request=PlatformOrganizationStatusActionSerializer,
    responses={
        200: OpenApiResponse(
            response=PlatformOrganizationDetailSerializer,
            description="Organization reactivated successfully.",
        ),
        400: OpenApiResponse(description="Invalid state transition."),
        401: OpenApiResponse(description="Unauthenticated request."),
        403: OpenApiResponse(description="Platform staff authority required."),
        404: OpenApiResponse(description="Organization not found."),
    },
)
class PlatformOrganizationReactivateView(APIView):
    """Action endpoint to reactivate a suspended organization."""

    permission_classes = (IsAuthenticated, IsPlatformStaff)

    def post(self, request, organization_id):
        input_serializer = PlatformOrganizationStatusActionSerializer(data=request.data)
        input_serializer.is_valid(raise_exception=True)
        reason = input_serializer.validated_data.get("reason", "")

        result = PlatformOrganizationService.reactivate_organization(
            organization_id=organization_id,
            user=request.user,
            reason=reason,
            request=request,
        )
        serializer = PlatformOrganizationDetailSerializer(result)
        return Response(serializer.data, status=status.HTTP_200_OK)


@extend_schema(
    tags=["Platform Organizations"],
    summary="Archive an organization",
    description="Transitions an organization to ARCHIVED. Requires platform staff.",
    request=PlatformOrganizationStatusActionSerializer,
    responses={
        200: OpenApiResponse(
            response=PlatformOrganizationDetailSerializer,
            description="Organization archived successfully.",
        ),
        400: OpenApiResponse(description="Invalid state transition."),
        401: OpenApiResponse(description="Unauthenticated request."),
        403: OpenApiResponse(description="Platform staff authority required."),
        404: OpenApiResponse(description="Organization not found."),
    },
)
class PlatformOrganizationArchiveView(APIView):
    """Action endpoint to archive an organization."""

    permission_classes = (IsAuthenticated, IsPlatformStaff)

    def post(self, request, organization_id):
        input_serializer = PlatformOrganizationStatusActionSerializer(data=request.data)
        input_serializer.is_valid(raise_exception=True)
        reason = input_serializer.validated_data.get("reason", "")

        result = PlatformOrganizationService.archive_organization(
            organization_id=organization_id,
            user=request.user,
            reason=reason,
            request=request,
        )
        serializer = PlatformOrganizationDetailSerializer(result)
        return Response(serializer.data, status=status.HTTP_200_OK)
