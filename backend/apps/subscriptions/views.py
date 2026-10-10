"""
Platform administrative API views for subscription and plan management.
Startup Capability 03 — Platform Subscription & Plan Tier Management (Phase 03A).
"""

from __future__ import annotations

import logging
import uuid

from django.core.exceptions import ValidationError as DjangoValidationError
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
from organizations.models import MembershipStatus, Organization
from organizations.permissions import IsOrganizationMember
from platform_admin.permissions import IsPlatformStaff
from rest_framework import status
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from subscriptions.entitlements import EntitlementService
from subscriptions.models import Plan
from subscriptions.serializers import (
    AssignPlanSerializer,
    PlanCreateSerializer,
    PlanSerializer,
    PlanStatusActionSerializer,
    PlanUpdateSerializer,
    SubscriptionSerializer,
    SubscriptionStatusUpdateSerializer,
    TenantEntitlementSerializer,
)
from subscriptions.services import PlanService, SubscriptionService

logger = logging.getLogger(__name__)


@extend_schema(
    tags=["Platform Plans"],
    summary="List or create subscription plans",
    description="Query platform plan catalog tiers or provision a new commercial plan. Restricted to platform staff.",
)
class PlatformPlanListView(APIView):
    """Catalog listing and plan creation for platform staff."""

    permission_classes = (IsAuthenticated, IsPlatformStaff)

    @extend_schema(
        operation_id="platform_plans_list",
        summary="List subscription plans",
        description="Returns list of subscription plans with optional status and search filtering.",
        parameters=[
            OpenApiParameter(
                name="status",
                description="Filter by plan status (ACTIVE, INACTIVE, ARCHIVED)",
                required=False,
                type=str,
            ),
            OpenApiParameter(
                name="search",
                description="Search plan by name substring",
                required=False,
                type=str,
            ),
            OpenApiParameter(
                name="include_archived",
                description="Whether to include archived plans (default false)",
                required=False,
                type=bool,
            ),
        ],
        responses={
            200: OpenApiResponse(
                response=PlanSerializer(many=True), description="Plan list."
            ),
            401: OpenApiResponse(description="Unauthenticated request."),
            403: OpenApiResponse(description="Platform staff authority required."),
        },
    )
    def get(self, request):
        status_filter = request.query_params.get("status")
        search = request.query_params.get("search")
        include_archived = request.query_params.get("include_archived", "").lower() in [
            "true",
            "1",
        ]

        plans = PlanService.list_plans(
            status_filter=status_filter,
            search=search,
            include_archived=include_archived,
        )
        serializer = PlanSerializer(plans, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @extend_schema(
        operation_id="platform_plans_create",
        summary="Create subscription plan",
        description="Provision a new subscription tier with seat limits, pricing, and feature flags.",
        request=PlanCreateSerializer,
        responses={
            201: OpenApiResponse(
                response=PlanSerializer, description="Plan created successfully."
            ),
            400: OpenApiResponse(description="Validation error in payload."),
            401: OpenApiResponse(description="Unauthenticated request."),
            403: OpenApiResponse(description="Platform staff authority required."),
        },
    )
    def post(self, request):
        serializer = PlanCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            plan = PlanService.create_plan(
                serializer.validated_data, operator=request.user
            )
        except DjangoValidationError as exc:
            raise ValidationError(
                detail=exc.message if hasattr(exc, "message") else str(exc)
            )

        output_serializer = PlanSerializer(plan)
        return Response(output_serializer.data, status=status.HTTP_201_CREATED)


@extend_schema(
    tags=["Platform Plans"],
    summary="Retrieve or update subscription plan",
    description="Retrieve plan details or update plan attributes (pricing, seat limits, flags). Restricted to platform staff.",
)
class PlatformPlanDetailView(APIView):
    """Retrieve and update single plan tier."""

    permission_classes = (IsAuthenticated, IsPlatformStaff)

    def _get_plan(self, plan_id: uuid.UUID) -> Plan:
        try:
            return PlanService.get_plan_by_id(str(plan_id))
        except DjangoValidationError:
            raise NotFound(detail=f"Subscription plan '{plan_id}' not found.")

    @extend_schema(
        operation_id="platform_plans_detail",
        summary="Get plan details",
        responses={
            200: OpenApiResponse(response=PlanSerializer, description="Plan details."),
            401: OpenApiResponse(description="Unauthenticated request."),
            403: OpenApiResponse(description="Platform staff authority required."),
            404: OpenApiResponse(description="Plan not found."),
        },
    )
    def get(self, request, plan_id: uuid.UUID):
        plan = self._get_plan(plan_id)
        serializer = PlanSerializer(plan)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @extend_schema(
        operation_id="platform_plans_update",
        summary="Update plan details",
        request=PlanUpdateSerializer,
        responses={
            200: OpenApiResponse(
                response=PlanSerializer, description="Plan updated successfully."
            ),
            400: OpenApiResponse(description="Validation error in payload."),
            401: OpenApiResponse(description="Unauthenticated request."),
            403: OpenApiResponse(description="Platform staff authority required."),
            404: OpenApiResponse(description="Plan not found."),
        },
    )
    def patch(self, request, plan_id: uuid.UUID):
        # Validate existence
        self._get_plan(plan_id)

        serializer = PlanUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)

        try:
            updated_plan = PlanService.update_plan(
                str(plan_id), serializer.validated_data, operator=request.user
            )
        except DjangoValidationError as exc:
            raise ValidationError(
                detail=exc.message if hasattr(exc, "message") else str(exc)
            )

        output_serializer = PlanSerializer(updated_plan)
        return Response(output_serializer.data, status=status.HTTP_200_OK)


@extend_schema(
    tags=["Platform Plans"],
    summary="Change plan lifecycle status",
    description="Transition plan between ACTIVE, INACTIVE, and ARCHIVED. Restricted to platform staff.",
)
class PlatformPlanStatusView(APIView):
    """Operational status state machine transition for a plan tier."""

    permission_classes = (IsAuthenticated, IsPlatformStaff)

    @extend_schema(
        operation_id="platform_plans_transition_status",
        summary="Transition plan status",
        request=PlanStatusActionSerializer,
        responses={
            200: OpenApiResponse(
                response=PlanSerializer, description="Plan status transitioned."
            ),
            400: OpenApiResponse(description="Invalid status transition."),
            401: OpenApiResponse(description="Unauthenticated request."),
            403: OpenApiResponse(description="Platform staff authority required."),
            404: OpenApiResponse(description="Plan not found."),
        },
    )
    def post(self, request, plan_id: uuid.UUID):
        serializer = PlanStatusActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            plan = PlanService.transition_plan_status(
                str(plan_id),
                serializer.validated_data["status"],
                operator=request.user,
            )
        except DjangoValidationError as exc:
            msg = exc.message if hasattr(exc, "message") else str(exc)
            if "does not exist" in msg:
                raise NotFound(detail=msg)
            raise ValidationError(detail=msg)

        output_serializer = PlanSerializer(plan)
        return Response(output_serializer.data, status=status.HTTP_200_OK)


@extend_schema(
    tags=["Platform Organization Subscriptions"],
    summary="Organization subscription management",
    description="Query or assign subscription plan tier for a tenant organization. Restricted to platform staff.",
)
class PlatformOrganizationSubscriptionView(APIView):
    """View and manage an organization's subscription tier."""

    permission_classes = (IsAuthenticated, IsPlatformStaff)

    def _get_organization(self, organization_id: uuid.UUID) -> Organization:
        try:
            return Organization.objects.get(id=organization_id)
        except (Organization.DoesNotExist, ValueError):
            raise NotFound(detail=f"Organization '{organization_id}' not found.")

    @extend_schema(
        operation_id="platform_organization_subscription_get",
        summary="Get organization subscription",
        responses={
            200: OpenApiResponse(
                response=SubscriptionSerializer, description="Subscription details."
            ),
            401: OpenApiResponse(description="Unauthenticated request."),
            403: OpenApiResponse(description="Platform staff authority required."),
            404: OpenApiResponse(description="Organization not found."),
        },
    )
    def get(self, request, organization_id: uuid.UUID):
        org = self._get_organization(organization_id)
        subscription = SubscriptionService.get_subscription_for_organization(
            str(org.id)
        )

        if not subscription:
            active_count = org.memberships.filter(
                status=MembershipStatus.ACTIVE
            ).count()
            return Response(
                {
                    "id": None,
                    "organization_id": str(org.id),
                    "organization_name": org.name,
                    "organization_slug": org.slug,
                    "plan": None,
                    "status": None,
                    "billing_cycle": None,
                    "trial_start": None,
                    "trial_end": None,
                    "is_trial_active": False,
                    "days_remaining_in_trial": 0,
                    "current_period_start": None,
                    "current_period_end": None,
                    "cancel_at_period_end": False,
                    "canceled_at": None,
                    "seat_usage": {
                        "active_members_count": active_count,
                        "max_agents": 0,
                        "seats_available": None,
                        "is_unlimited": True,
                    },
                    "created_at": None,
                    "updated_at": None,
                },
                status=status.HTTP_200_OK,
            )

        serializer = SubscriptionSerializer(subscription)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @extend_schema(
        operation_id="platform_organization_subscription_assign",
        summary="Assign or change organization plan",
        request=AssignPlanSerializer,
        responses={
            200: OpenApiResponse(
                response=SubscriptionSerializer, description="Subscription assigned."
            ),
            400: OpenApiResponse(description="Capacity violation or invalid plan."),
            401: OpenApiResponse(description="Unauthenticated request."),
            403: OpenApiResponse(description="Platform staff authority required."),
            404: OpenApiResponse(description="Organization or Plan not found."),
        },
    )
    def post(self, request, organization_id: uuid.UUID):
        org = self._get_organization(organization_id)

        serializer = AssignPlanSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        plan_id = serializer.validated_data.get("plan_id")
        plan_code = serializer.validated_data.get("plan_code")
        billing_cycle = serializer.validated_data.get("billing_cycle")
        trial_days = serializer.validated_data.get("trial_days")
        reason = serializer.validated_data.get("reason")

        try:
            if plan_id:
                plan = PlanService.get_plan_by_id(str(plan_id))
            else:
                plan = PlanService.get_plan_by_code(str(plan_code))
        except DjangoValidationError as exc:
            msg = exc.message if hasattr(exc, "message") else str(exc)
            raise NotFound(detail=msg)

        try:
            subscription = SubscriptionService.assign_plan(
                organization=org,
                plan=plan,
                billing_cycle=billing_cycle,
                trial_days=trial_days,
                reason=reason,
                operator=request.user,
                request=request,
            )
        except DjangoValidationError as exc:
            msg = exc.message if hasattr(exc, "message") else str(exc)
            raise ValidationError(detail=msg)

        output_serializer = SubscriptionSerializer(subscription)
        return Response(output_serializer.data, status=status.HTTP_200_OK)

    @extend_schema(
        operation_id="platform_organization_subscription_update_status",
        summary="Update organization subscription status or cancellation",
        request=SubscriptionStatusUpdateSerializer,
        responses={
            200: OpenApiResponse(
                response=SubscriptionSerializer,
                description="Subscription status updated successfully.",
            ),
            400: OpenApiResponse(description="Validation error in payload."),
            401: OpenApiResponse(description="Unauthenticated request."),
            403: OpenApiResponse(description="Platform staff authority required."),
            404: OpenApiResponse(description="Organization not found."),
        },
    )
    def patch(self, request, organization_id: uuid.UUID):
        org = self._get_organization(organization_id)

        serializer = SubscriptionStatusUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        new_status = serializer.validated_data.get("status")
        cancel_at_period_end = serializer.validated_data.get("cancel_at_period_end")
        reason = serializer.validated_data.get("reason")

        try:
            subscription = SubscriptionService.update_subscription_status(
                organization=org,
                new_status=new_status,
                cancel_at_period_end=cancel_at_period_end,
                reason=reason,
                operator=request.user,
                request=request,
            )
        except DjangoValidationError as exc:
            msg = exc.message if hasattr(exc, "message") else str(exc)
            raise ValidationError(detail=msg)

        output_serializer = SubscriptionSerializer(subscription)
        return Response(output_serializer.data, status=status.HTTP_200_OK)


@extend_schema(
    tags=["Organization Subscriptions"],
    summary="Get organization subscription and entitlements",
    description="Returns current active subscription details, commercial plan tier, seat quota utilization, and feature flags.",
)
class OrganizationSubscriptionDetailView(APIView):
    """
    Tenant-facing endpoint providing subscription state and real-time entitlement limits.
    GET /api/v1/organizations/<organization_id>/subscription/
    """

    permission_classes = (IsAuthenticated, IsOrganizationMember)

    @extend_schema(
        operation_id="organization_subscription_detail",
        summary="Get organization subscription & entitlements",
        responses={
            200: OpenApiResponse(
                response=TenantEntitlementSerializer,
                description="Subscription and real-time entitlement quotas.",
            ),
            401: OpenApiResponse(description="Unauthenticated request."),
            403: OpenApiResponse(description="Access restricted."),
            404: OpenApiResponse(description="Organization not found."),
        },
    )
    def get(self, request, organization_id: uuid.UUID):
        organization = request.organization
        entitlements = EntitlementService.get_entitlements(organization)
        serializer = TenantEntitlementSerializer(entitlements)
        return Response(serializer.data, status=status.HTTP_200_OK)
