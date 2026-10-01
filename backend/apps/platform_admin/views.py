"""Views for platform administration foundation."""

from drf_spectacular.utils import OpenApiResponse, extend_schema
from platform_admin.permissions import IsPlatformStaff, IsPlatformSuperuser
from platform_admin.serializers import PlatformAuthStatusSerializer
from platform_admin.services import PlatformAuthService
from rest_framework import status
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
