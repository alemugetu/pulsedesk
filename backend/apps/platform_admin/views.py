"""Views for platform administration foundation."""

from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
from platform_admin.permissions import IsPlatformStaff, IsPlatformSuperuser
from platform_admin.selectors import (
    get_platform_administrator_detail,
    get_platform_administrator_metrics,
    get_platform_organization_detail,
    get_platform_organization_metrics,
    list_platform_administrators,
    list_platform_organizations,
)
from platform_admin.serializers import (
    PlatformAdministratorCreateSerializer,
    PlatformAdministratorMetricsSerializer,
    PlatformAdministratorSerializer,
    PlatformAdministratorUpdateSerializer,
    PlatformAuthStatusSerializer,
    PlatformHealthResponseSerializer,
    PlatformOrganizationDetailSerializer,
    PlatformOrganizationListSerializer,
    PlatformOrganizationMetricsSerializer,
    PlatformOrganizationStatusActionSerializer,
)
from platform_admin.services import (
    PlatformAdminService,
    PlatformAuthService,
    PlatformHealthService,
    PlatformOrganizationService,
)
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


@extend_schema(
    tags=["Platform Organizations"],
    summary="Restore an organization from archive",
    description="Transitions an archived organization back to ACTIVE. Restores tenant access. Requires platform staff.",
    request=PlatformOrganizationStatusActionSerializer,
    responses={
        200: OpenApiResponse(
            response=PlatformOrganizationDetailSerializer,
            description="Organization restored from archive successfully.",
        ),
        400: OpenApiResponse(description="Invalid state transition."),
        401: OpenApiResponse(description="Unauthenticated request."),
        403: OpenApiResponse(description="Platform staff authority required."),
        404: OpenApiResponse(description="Organization not found."),
    },
)
class PlatformOrganizationUnarchiveView(APIView):
    """Action endpoint to restore an archived organization back to active status."""

    permission_classes = (IsAuthenticated, IsPlatformStaff)

    def post(self, request, organization_id):
        input_serializer = PlatformOrganizationStatusActionSerializer(data=request.data)
        input_serializer.is_valid(raise_exception=True)
        reason = input_serializer.validated_data.get("reason", "")

        result = PlatformOrganizationService.unarchive_organization(
            organization_id=organization_id,
            user=request.user,
            reason=reason,
            request=request,
        )
        serializer = PlatformOrganizationDetailSerializer(result)
        return Response(serializer.data, status=status.HTTP_200_OK)



@extend_schema(
    tags=["Platform Administrators"],
    summary="List or provision platform administrators",
    description="Query platform administrators roster or provision a new staff/superuser. Restricted to Django superusers.",
    parameters=[
        OpenApiParameter(
            name="search",
            description="Search by email, first name, or last name",
            required=False,
            type=str,
        ),
        OpenApiParameter(
            name="role",
            description="Filter by role: 'superuser' or 'staff'",
            required=False,
            type=str,
        ),
        OpenApiParameter(
            name="is_active",
            description="Filter by active status (true/false)",
            required=False,
            type=bool,
        ),
        OpenApiParameter(
            name="ordering",
            description="Order by created_at, email, or last_login",
            required=False,
            type=str,
        ),
    ],
    responses={
        200: OpenApiResponse(
            response=PlatformAdministratorSerializer(many=True),
            description="Paginated list of platform administrators.",
        ),
        201: OpenApiResponse(
            response=PlatformAdministratorSerializer,
            description="Administrator provisioned or promoted successfully.",
        ),
        401: OpenApiResponse(description="Unauthenticated request."),
        403: OpenApiResponse(description="Platform superuser authority required."),
    },
)
class PlatformAdministratorListView(APIView):
    """Roster and creation endpoint for platform staff and superusers."""

    permission_classes = (IsAuthenticated, IsPlatformSuperuser)

    def get(self, request):
        search = request.query_params.get("search")
        role = request.query_params.get("role")
        is_active_param = request.query_params.get("is_active")
        ordering = request.query_params.get("ordering", "-created_at")

        is_active = None
        if is_active_param is not None:
            is_active = is_active_param.lower() in ("true", "1", "yes")

        qs = list_platform_administrators(
            search=search,
            role=role,
            is_active=is_active,
            ordering=ordering,
        )

        paginator = PlatformOrganizationPagination()
        page = paginator.paginate_queryset(qs, request)
        serializer = PlatformAdministratorSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)

    @extend_schema(
        request=PlatformAdministratorCreateSerializer,
        responses={
            201: OpenApiResponse(
                response=PlatformAdministratorSerializer,
                description="Administrator provisioned or promoted.",
            ),
        },
    )
    def post(self, request):
        create_serializer = PlatformAdministratorCreateSerializer(data=request.data)
        create_serializer.is_valid(raise_exception=True)

        data = create_serializer.validated_data
        result = PlatformAdminService.create_or_promote_administrator(
            email=data["email"],
            password=data.get("password", ""),
            first_name=data.get("first_name", ""),
            last_name=data.get("last_name", ""),
            is_superuser=data.get("is_superuser", False),
            operator_user=request.user,
        )
        serializer = PlatformAdministratorSerializer(result)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


@extend_schema(
    tags=["Platform Administrators"],
    summary="Get platform administrator metrics",
    description="Aggregate metrics on platform administrators (total, superusers, staff, active). Restricted to superusers.",
    responses={
        200: OpenApiResponse(
            response=PlatformAdministratorMetricsSerializer,
            description="Administrator summary counts.",
        ),
        401: OpenApiResponse(description="Unauthenticated request."),
        403: OpenApiResponse(description="Platform superuser authority required."),
    },
)
class PlatformAdministratorMetricsView(APIView):
    """Platform administrator metrics aggregation view."""

    permission_classes = (IsAuthenticated, IsPlatformSuperuser)

    def get(self, request):
        metrics = get_platform_administrator_metrics()
        serializer = PlatformAdministratorMetricsSerializer(metrics)
        return Response(serializer.data, status=status.HTTP_200_OK)


@extend_schema(
    tags=["Platform Administrators"],
    summary="Retrieve, update, or deactivate administrator",
    description="Manage privileges and active status of a platform administrator. Restricted to superusers.",
    responses={
        200: OpenApiResponse(
            response=PlatformAdministratorSerializer,
            description="Administrator details or update confirmation.",
        ),
        401: OpenApiResponse(description="Unauthenticated request."),
        403: OpenApiResponse(description="Platform superuser authority required."),
        404: OpenApiResponse(description="Administrator not found."),
    },
)
class PlatformAdministratorDetailView(APIView):
    """Detail and role modification view for platform administrators."""

    permission_classes = (IsAuthenticated, IsPlatformSuperuser)

    def get(self, request, user_id):
        user = get_platform_administrator_detail(user_id)
        serializer = PlatformAdministratorSerializer(user)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @extend_schema(
        request=PlatformAdministratorUpdateSerializer,
        responses={
            200: OpenApiResponse(
                response=PlatformAdministratorSerializer,
                description="Administrator role updated successfully.",
            ),
        },
    )
    def patch(self, request, user_id):
        update_serializer = PlatformAdministratorUpdateSerializer(data=request.data)
        update_serializer.is_valid(raise_exception=True)

        data = update_serializer.validated_data
        result = PlatformAdminService.update_administrator_role(
            target_user_id=user_id,
            is_superuser=data.get("is_superuser"),
            is_staff=data.get("is_staff"),
            is_active=data.get("is_active"),
            operator_user=request.user,
        )
        serializer = PlatformAdministratorSerializer(result)
        return Response(serializer.data, status=status.HTTP_200_OK)

    def delete(self, request, user_id):
        result = PlatformAdminService.deactivate_administrator(
            target_user_id=user_id,
            operator_user=request.user,
        )
        serializer = PlatformAdministratorSerializer(result)
        return Response(serializer.data, status=status.HTTP_200_OK)


@extend_schema(
    tags=["Platform"],
    summary="Platform health and infrastructure diagnostics",
    description=(
        "Returns comprehensive operational health diagnostics across core infrastructure "
        "dependencies (Database, Redis, Celery, Channels, Storage). "
        "Strictly accessible only to platform staff and superusers."
    ),
    responses={
        200: OpenApiResponse(
            response=PlatformHealthResponseSerializer,
            description="Operational health diagnostics retrieved successfully.",
        ),
        401: OpenApiResponse(description="Unauthenticated request."),
        403: OpenApiResponse(description="Platform staff authority required."),
    },
)
class PlatformHealthView(APIView):
    """Platform health diagnostics endpoint for platform staff."""

    permission_classes = (IsAuthenticated, IsPlatformStaff)

    def get(self, request):
        health_data = PlatformHealthService.get_system_health()
        serializer = PlatformHealthResponseSerializer(health_data)
        return Response(serializer.data, status=status.HTTP_200_OK)
