from rest_framework import status
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from drf_spectacular.utils import (
    OpenApiParameter,
    OpenApiResponse,
    extend_schema,
)
from incidents.selectors import filter_incidents  # Phase 13.4
from incidents.selectors import (
    get_categories,
    get_category,
    get_custom_field_definition,
    get_custom_field_definitions,
    get_incident,
    get_incident_relationship,
    get_incident_relationships,
    get_incident_template,
    get_incident_templates,
    get_incident_timeline,
    get_potential_duplicates,
    get_recurring_schedule,
    get_recurring_schedules,
)
from incidents.serializers import (
    BulkIncidentActionResponseSerializer,
    BulkIncidentActionSerializer,
    CustomFieldDefinitionCreateSerializer,
    CustomFieldDefinitionSerializer,
    CustomFieldDefinitionUpdateSerializer,
    DuplicateDetectionResponseSerializer,
    IncidentCategoryCreateSerializer,
    IncidentCategorySerializer,
    IncidentCategoryUpdateSerializer,
    IncidentCloneSerializer,
    IncidentCreateSerializer,
    IncidentMergeResponseSerializer,
    IncidentMergeSerializer,
    IncidentRelationshipCreateSerializer,
    IncidentRelationshipSerializer,
    IncidentSerializer,
    IncidentTemplateCreateUpdateSerializer,
    IncidentTemplateSerializer,
    IncidentTimelineEventSerializer,
    IncidentUpdateSerializer,
    IncidentWatcherSerializer,
    RecurringIncidentScheduleCreateSerializer,
    RecurringIncidentScheduleSerializer,
    RecurringIncidentScheduleUpdateSerializer,
)
from incidents.services import (
    CategoryService,
    CustomFieldService,
    IncidentBulkService,
    IncidentMergeService,
    IncidentRelationshipService,
    IncidentService,
    IncidentTemplateService,
    IncidentWatcherService,
    RecurringIncidentService,
)
from organizations.permissions import IsOrganizationMember
from organizations.selectors import get_membership_by_id, user_has_permission

_ORG_ID_PARAM = OpenApiParameter(
    name="organization_id",
    type=str,
    location=OpenApiParameter.PATH,
    description="UUID of the organization.",
)
_INCIDENT_ID_PARAM = OpenApiParameter(
    name="incident_id",
    type=str,
    location=OpenApiParameter.PATH,
    description="UUID of the incident.",
)
_CATEGORY_ID_PARAM = OpenApiParameter(
    name="category_id",
    type=str,
    location=OpenApiParameter.PATH,
    description="UUID of the incident category.",
)
_TEMPLATE_ID_PARAM = OpenApiParameter(
    name="template_id",
    type=str,
    location=OpenApiParameter.PATH,
    description="UUID of the incident template.",
)
_RELATIONSHIP_ID_PARAM = OpenApiParameter(
    name="relationship_id",
    type=str,
    location=OpenApiParameter.PATH,
    description="UUID of the incident relationship.",
)
_FIELD_ID_PARAM = OpenApiParameter(
    name="field_id",
    type=str,
    location=OpenApiParameter.PATH,
    description="UUID of the custom field definition.",
)
_SCHEDULE_ID_PARAM = OpenApiParameter(
    name="schedule_id",
    type=str,
    location=OpenApiParameter.PATH,
    description="UUID of the recurring incident schedule.",
)


@extend_schema(tags=["Incident Categories"])
class IncidentCategoryListCreateView(APIView):
    """
    List or create incident categories for an organization.
    GET/POST /api/v1/organizations/<organization_id>/incident-categories/
    """

    permission_classes = (IsAuthenticated, IsOrganizationMember)

    @extend_schema(
        summary="List incident categories",
        description="Returns all incident categories scoped to the specified organization.",
        parameters=[
            _ORG_ID_PARAM,
            OpenApiParameter(
                name="is_active",
                type=bool,
                location=OpenApiParameter.QUERY,
                description="Filter categories by active status (true/false).",
            ),
        ],
        responses={
            200: IncidentCategorySerializer(many=True),
            401: OpenApiResponse(description="Unauthenticated."),
            403: OpenApiResponse(description="Permission denied."),
            404: OpenApiResponse(description="Organization not found."),
        },
    )
    def get(self, request, organization_id):
        if not user_has_permission(request.user, request.organization, "incident.view"):
            raise PermissionDenied("You do not have permission to view incident categories.")

        is_active_param = request.query_params.get("is_active")
        is_active = None
        if is_active_param is not None:
            is_active = is_active_param.lower() in ("true", "1")

        categories = get_categories(request.organization, is_active=is_active)
        serializer = IncidentCategorySerializer(categories, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @extend_schema(
        summary="Create incident category",
        description="Create a new incident category in the organization.",
        parameters=[_ORG_ID_PARAM],
        request=IncidentCategoryCreateSerializer,
        responses={
            210: IncidentCategorySerializer,
            201: IncidentCategorySerializer,
            400: OpenApiResponse(description="Validation error."),
            401: OpenApiResponse(description="Unauthenticated."),
            403: OpenApiResponse(description="Permission denied."),
            404: OpenApiResponse(description="Organization not found."),
        },
    )
    def post(self, request, organization_id):
        if not user_has_permission(request.user, request.organization, "incident.create"):
            raise PermissionDenied("You do not have permission to create incident categories.")

        serializer = IncidentCategoryCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        category = CategoryService.create_category(
            organization=request.organization,
            name=serializer.validated_data["name"],
            slug=serializer.validated_data.get("slug") or None,
            description=serializer.validated_data.get("description", ""),
        )

        output_serializer = IncidentCategorySerializer(category)
        return Response(output_serializer.data, status=status.HTTP_201_CREATED)


@extend_schema(tags=["Incident Categories"])
class IncidentCategoryDetailView(APIView):
    """
    Retrieve or update an incident category.
    GET/PATCH /api/v1/organizations/<organization_id>/incident-categories/<category_id>/
    """

    permission_classes = (IsAuthenticated, IsOrganizationMember)

    @extend_schema(
        summary="Get incident category detail",
        description="Retrieve details of a single incident category by ID.",
        parameters=[_ORG_ID_PARAM, _CATEGORY_ID_PARAM],
        responses={
            200: IncidentCategorySerializer,
            401: OpenApiResponse(description="Unauthenticated."),
            403: OpenApiResponse(description="Permission denied."),
            404: OpenApiResponse(description="Category not found."),
        },
    )
    def get(self, request, organization_id, category_id):
        if not user_has_permission(request.user, request.organization, "incident.view"):
            raise PermissionDenied("You do not have permission to view incident categories.")

        category = get_category(request.organization, category_id)
        if not category:
            raise NotFound("Incident category not found.")

        serializer = IncidentCategorySerializer(category)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @extend_schema(
        summary="Update incident category",
        description="Update an incident category's name, description, or active status.",
        parameters=[_ORG_ID_PARAM, _CATEGORY_ID_PARAM],
        request=IncidentCategoryUpdateSerializer,
        responses={
            200: IncidentCategorySerializer,
            400: OpenApiResponse(description="Validation error."),
            401: OpenApiResponse(description="Unauthenticated."),
            403: OpenApiResponse(description="Permission denied."),
            404: OpenApiResponse(description="Category not found."),
        },
    )
    def patch(self, request, organization_id, category_id):
        if not user_has_permission(request.user, request.organization, "incident.create"):
            raise PermissionDenied("You do not have permission to update incident categories.")

        category = get_category(request.organization, category_id)
        if not category:
            raise NotFound("Incident category not found.")

        serializer = IncidentCategoryUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        updated_category = CategoryService.update_category(
            category=category,
            name=serializer.validated_data.get("name"),
            description=serializer.validated_data.get("description"),
            is_active=serializer.validated_data.get("is_active"),
        )

        output_serializer = IncidentCategorySerializer(updated_category)
        return Response(output_serializer.data, status=status.HTTP_200_OK)


@extend_schema(tags=["Incidents"])
class IncidentListCreateView(APIView):
    """
    List or create incidents for an organization.
    GET/POST /api/v1/organizations/<organization_id>/incidents/
    """

    permission_classes = (IsAuthenticated, IsOrganizationMember)
    pagination_class = PageNumberPagination

    @extend_schema(
        summary="List organization incidents",
        description=(
            "Returns a paginated, searchable, filterable, and sortable list "
            "of incidents scoped to the organization."
        ),
        parameters=[
            _ORG_ID_PARAM,
            # -- Text search --
            OpenApiParameter(
                name="search",
                type=str,
                location=OpenApiParameter.QUERY,
                description=(
                    "Case-insensitive text search across incident title, "
                    "description, and incident number."
                ),
            ),
            # -- Structured filters --
            OpenApiParameter(
                name="status",
                type=str,
                location=OpenApiParameter.QUERY,
                description=(
                    "Filter by incident status. "
                    "Valid: OPEN, ACKNOWLEDGED, IN_PROGRESS, RESOLVED, CLOSED."
                ),
            ),
            OpenApiParameter(
                name="priority",
                type=str,
                location=OpenApiParameter.QUERY,
                description="Filter by priority. Valid: P1, P2, P3, P4.",
            ),
            OpenApiParameter(
                name="assignee",
                type=str,
                location=OpenApiParameter.QUERY,
                description=(
                    "Filter by assignee membership UUID. " "Must belong to the same organization."
                ),
            ),
            OpenApiParameter(
                name="category",
                type=str,
                location=OpenApiParameter.QUERY,
                description=(
                    "Filter by incident category UUID. " "Must belong to the same organization."
                ),
            ),
            OpenApiParameter(
                name="team",
                type=str,
                location=OpenApiParameter.QUERY,
                description=(
                    "Filter by team UUID. Not yet implemented (no Team model). "
                    "Always returns empty results."
                ),
            ),
            OpenApiParameter(
                name="created_after",
                type=str,
                location=OpenApiParameter.QUERY,
                description=(
                    "Filter incidents created on or after this ISO-8601 "
                    "datetime (e.g. 2026-01-01T00:00:00Z)."
                ),
            ),
            OpenApiParameter(
                name="created_before",
                type=str,
                location=OpenApiParameter.QUERY,
                description=(
                    "Filter incidents created on or before this ISO-8601 "
                    "datetime (e.g. 2026-12-31T23:59:59Z)."
                ),
            ),
            OpenApiParameter(
                name="sla_state",
                type=str,
                location=OpenApiParameter.QUERY,
                description=("Filter by SLA state. " "Valid: BREACHED, ON_TRACK, COMPLETED."),
            ),
            # -- Ordering --
            OpenApiParameter(
                name="ordering",
                type=str,
                location=OpenApiParameter.QUERY,
                description=(
                    "Comma-separated list of ordering fields. "
                    "Prefix with '-' for descending. "
                    "Allowed: created_at, updated_at, priority, status, "
                    "sla_deadline, incident_number. "
                    "Default: -created_at."
                ),
            ),
            # -- Pagination --
            OpenApiParameter(
                name="page",
                type=int,
                location=OpenApiParameter.QUERY,
                description="Page number.",
            ),
        ],
        responses={
            200: IncidentSerializer(many=True),
            401: OpenApiResponse(description="Unauthenticated."),
            403: OpenApiResponse(description="Permission denied."),
            404: OpenApiResponse(description="Organization not found."),
        },
    )
    def get(self, request, organization_id):
        if not user_has_permission(request.user, request.organization, "incident.view"):
            raise PermissionDenied("You do not have permission to view incidents.")

        qp = request.query_params

        incidents_qs = filter_incidents(
            organization=request.organization,
            search=qp.get("search"),
            status=qp.get("status"),
            priority=qp.get("priority"),
            assignee_id=qp.get("assignee"),
            category_id=qp.get("category"),
            created_after=qp.get("created_after"),
            created_before=qp.get("created_before"),
            sla_state=qp.get("sla_state"),
            team_id=qp.get("team"),
            ordering=qp.get("ordering"),
            requesting_user=request.user,
        )

        paginator = self.pagination_class()
        page = paginator.paginate_queryset(incidents_qs, request, view=self)
        if page is not None:
            serializer = IncidentSerializer(page, many=True, context={"request": request})
            return paginator.get_paginated_response(serializer.data)

        serializer = IncidentSerializer(incidents_qs, many=True, context={"request": request})
        return Response(serializer.data, status=status.HTTP_200_OK)

    @extend_schema(
        summary="Create incident",
        description="Create a new incident in the organization.",
        parameters=[_ORG_ID_PARAM],
        request=IncidentCreateSerializer,
        responses={
            201: IncidentSerializer,
            400: OpenApiResponse(description="Validation error."),
            401: OpenApiResponse(description="Unauthenticated."),
            403: OpenApiResponse(description="Permission denied."),
            404: OpenApiResponse(description="Organization not found."),
        },
    )
    def post(self, request, organization_id):
        if not user_has_permission(request.user, request.organization, "incident.create"):
            raise PermissionDenied("You do not have permission to create incidents.")

        serializer = IncidentCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        incident = IncidentService.create_incident(
            organization=request.organization,
            reporter_user=request.user,
            title=serializer.validated_data["title"],
            description=serializer.validated_data.get("description", ""),
            category_id=serializer.validated_data.get("category_id"),
            priority=serializer.validated_data.get("priority"),
            assignee_membership_id=serializer.validated_data.get("assignee_id"),
            sla_policy_id=serializer.validated_data.get("sla_policy_id"),
            impact=serializer.validated_data.get("impact"),
            urgency=serializer.validated_data.get("urgency"),
            custom_fields=serializer.validated_data.get("custom_fields"),
        )

        output_serializer = IncidentSerializer(incident)
        return Response(output_serializer.data, status=status.HTTP_201_CREATED)


@extend_schema(tags=["Incidents"])
class IncidentDetailView(APIView):
    """
    Retrieve or update an incident.
    GET/PATCH /api/v1/organizations/<organization_id>/incidents/<incident_id>/
    """

    permission_classes = (IsAuthenticated, IsOrganizationMember)

    @extend_schema(
        summary="Get incident detail",
        description="Retrieve details of a single incident by UUID.",
        parameters=[_ORG_ID_PARAM, _INCIDENT_ID_PARAM],
        responses={
            200: IncidentSerializer,
            401: OpenApiResponse(description="Unauthenticated."),
            403: OpenApiResponse(description="Permission denied."),
            404: OpenApiResponse(description="Incident not found."),
        },
    )
    def get(self, request, organization_id, incident_id):
        if not user_has_permission(request.user, request.organization, "incident.view"):
            raise PermissionDenied("You do not have permission to view incidents.")

        incident = get_incident(request.organization, incident_id)
        if not incident:
            raise NotFound("Incident not found.")

        serializer = IncidentSerializer(incident, context={"request": request})
        return Response(serializer.data, status=status.HTTP_200_OK)

    @extend_schema(
        summary="Update incident",
        description="Update incident details, assignment, or transition status lifecycle.",
        parameters=[_ORG_ID_PARAM, _INCIDENT_ID_PARAM],
        request=IncidentUpdateSerializer,
        responses={
            200: IncidentSerializer,
            400: OpenApiResponse(description="Validation error."),
            401: OpenApiResponse(description="Unauthenticated."),
            403: OpenApiResponse(description="Permission denied."),
            404: OpenApiResponse(description="Incident not found."),
        },
    )
    def patch(self, request, organization_id, incident_id):
        incident = get_incident(request.organization, incident_id)
        if not incident:
            raise NotFound("Incident not found.")

        serializer = IncidentUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        actor_membership = request.membership

        # Handle title, description, category, priority, impact, urgency, custom_fields updates
        if any(
            k in data
            for k in (
                "title",
                "description",
                "category_id",
                "priority",
                "impact",
                "urgency",
                "custom_fields",
            )
        ):
            incident = IncidentService.update_incident(
                incident=incident,
                actor_membership=actor_membership,
                title=data.get("title"),
                description=data.get("description"),
                category_id=data.get("category_id"),
                priority=data.get("priority"),
                impact=data.get("impact"),
                urgency=data.get("urgency"),
                custom_fields=data.get("custom_fields"),
            )

        # Handle assignee update
        if "assignee_id" in data:
            assignee_id = data["assignee_id"]
            assignee_membership = None
            if assignee_id:
                assignee_membership = get_membership_by_id(assignee_id, request.organization)
                if not assignee_membership:
                    raise NotFound("Assignee membership not found in this organization.")

            incident = IncidentService.assign_incident(
                incident=incident,
                actor_membership=actor_membership,
                assignee_membership=assignee_membership,
            )

        # Handle status transition
        if "status" in data:
            incident = IncidentService.transition_incident_status(
                incident=incident,
                actor_membership=actor_membership,
                new_status=data["status"],
            )

        output_serializer = IncidentSerializer(incident, context={"request": request})
        return Response(output_serializer.data, status=status.HTTP_200_OK)


@extend_schema(tags=["Incident Watchers"])
class IncidentWatchersView(APIView):
    """
    List watchers or toggle watching for an incident.
    GET/POST /api/v1/organizations/<organization_id>/incidents/<incident_id>/watchers/
    """

    permission_classes = (IsAuthenticated, IsOrganizationMember)

    @extend_schema(
        summary="List incident watchers",
        description="Returns all active subscribers/watchers for the specified incident.",
        parameters=[_ORG_ID_PARAM, _INCIDENT_ID_PARAM],
        responses={
            200: IncidentWatcherSerializer(many=True),
            401: OpenApiResponse(description="Unauthenticated."),
            403: OpenApiResponse(description="Permission denied."),
            404: OpenApiResponse(description="Incident not found."),
        },
    )
    def get(self, request, organization_id, incident_id):
        if not user_has_permission(request.user, request.organization, "incident.view"):
            raise PermissionDenied("You do not have permission to view incident watchers.")

        incident = get_incident(request.organization, incident_id)
        if not incident:
            raise NotFound("Incident not found.")

        watchers = IncidentWatcherService.get_watchers(incident)
        is_watching = IncidentWatcherService.is_watching(incident, request.user)
        return Response(
            {
                "is_watching": is_watching,
                "watchers_count": watchers.count(),
                "watchers": IncidentWatcherSerializer(watchers, many=True).data,
            },
            status=status.HTTP_200_OK,
        )

    @extend_schema(
        summary="Toggle incident watch status",
        description="Subscribe or unsubscribe the current user (or specified user) from incident notifications.",
        parameters=[_ORG_ID_PARAM, _INCIDENT_ID_PARAM],
        responses={
            200: OpenApiResponse(description="Watch status updated."),
            401: OpenApiResponse(description="Unauthenticated."),
            403: OpenApiResponse(description="Permission denied."),
            404: OpenApiResponse(description="Incident not found."),
        },
    )
    def post(self, request, organization_id, incident_id):
        if not user_has_permission(request.user, request.organization, "incident.view"):
            raise PermissionDenied("You do not have permission to watch incidents.")

        incident = get_incident(request.organization, incident_id)
        if not incident:
            raise NotFound("Incident not found.")

        target_user = request.user
        user_id = request.data.get("user_id") if isinstance(request.data, dict) else None
        if user_id and str(user_id) != str(request.user.id):
            if not user_has_permission(request.user, request.organization, "incident.update"):
                raise PermissionDenied("You do not have permission to manage other watchers.")
            from accounts.models import User

            try:
                target_user = User.objects.get(id=user_id)
            except User.DoesNotExist:
                raise NotFound("User not found.")

        force_watch = request.data.get("watch") if isinstance(request.data, dict) else None

        currently_watching = IncidentWatcherService.is_watching(incident, target_user)
        if force_watch is True or (force_watch is None and not currently_watching):
            IncidentWatcherService.add_watcher(incident, target_user, actor=request.user)
            now_watching = True
        else:
            IncidentWatcherService.remove_watcher(incident, target_user, actor=request.user)
            now_watching = False

        watchers = IncidentWatcherService.get_watchers(incident)
        return Response(
            {
                "is_watching": now_watching,
                "watchers_count": watchers.count(),
                "watchers": IncidentWatcherSerializer(watchers, many=True).data,
            },
            status=status.HTTP_200_OK,
        )


@extend_schema(tags=["Incident Timeline"])
class IncidentTimelineView(APIView):
    """
    Retrieve unified timeline / activity feed for an incident.
    GET /api/v1/organizations/<organization_id>/incidents/<incident_id>/timeline/
    """

    permission_classes = (IsAuthenticated, IsOrganizationMember)

    @extend_schema(
        summary="Get incident timeline and activity feed",
        description="Returns an aggregated, chronological stream of all incident changes, comments, attachments, and milestones.",
        parameters=[
            _ORG_ID_PARAM,
            _INCIDENT_ID_PARAM,
            OpenApiParameter(
                name="category",
                type=str,
                location=OpenApiParameter.QUERY,
                description="Filter by event category: all, status, comment, attachment, system",
            ),
            OpenApiParameter(
                name="ordering",
                type=str,
                location=OpenApiParameter.QUERY,
                description="Chronological ordering: -created_at (default, newest first) or created_at (oldest first)",
            ),
        ],
        responses={
            200: IncidentTimelineEventSerializer(many=True),
            401: OpenApiResponse(description="Unauthenticated."),
            403: OpenApiResponse(description="Permission denied."),
            404: OpenApiResponse(description="Incident not found."),
        },
    )
    def get(self, request, organization_id, incident_id):
        if not user_has_permission(request.user, request.organization, "incident.view"):
            raise PermissionDenied("You do not have permission to view incident timeline.")

        incident = get_incident(request.organization, incident_id)
        if not incident:
            raise NotFound("Incident not found.")

        category = request.query_params.get("category")
        ordering = request.query_params.get("ordering", "-created_at")

        timeline = get_incident_timeline(
            incident=incident,
            requesting_user=request.user,
            category=category,
            ordering=ordering,
        )
        serializer = IncidentTimelineEventSerializer(timeline, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)


@extend_schema(tags=["Incidents"])
class IncidentBulkActionView(APIView):
    """
    Perform bulk status, priority, or assignment changes on multiple incidents.
    POST /api/v1/organizations/<organization_id>/incidents/bulk/
    """

    permission_classes = (IsAuthenticated, IsOrganizationMember)

    @extend_schema(
        summary="Bulk update incidents",
        description="Executes a batch operation (status transition, priority change, or assignee update) across up to 100 incidents.",
        parameters=[_ORG_ID_PARAM],
        request=BulkIncidentActionSerializer,
        responses={
            200: BulkIncidentActionResponseSerializer,
            400: OpenApiResponse(description="Validation error."),
            401: OpenApiResponse(description="Unauthenticated."),
            403: OpenApiResponse(description="Permission denied."),
        },
    )
    def post(self, request, organization_id):
        serializer = BulkIncidentActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        incident_ids = [str(uid) for uid in data["incident_ids"]]
        action = data["action"]
        payload = {k: v for k, v in data.items() if k not in ("incident_ids", "action")}

        result = IncidentBulkService.perform_bulk_action(
            organization=request.organization,
            actor_membership=request.membership,
            incident_ids=incident_ids,
            action=action,
            payload=payload,
        )
        return Response(result, status=status.HTTP_200_OK)


@extend_schema(tags=["Incidents"])
class IncidentCloneView(APIView):
    """
    Deep-clone an existing incident.
    POST /api/v1/organizations/<organization_id>/incidents/<incident_id>/clone/
    """

    permission_classes = (IsAuthenticated, IsOrganizationMember)

    @extend_schema(
        summary="Clone incident",
        description="Duplicates an incident with a new sequential identifier and customizable title/description/priority overrides.",
        parameters=[_ORG_ID_PARAM, _INCIDENT_ID_PARAM],
        request=IncidentCloneSerializer,
        responses={
            201: IncidentSerializer,
            400: OpenApiResponse(description="Validation error."),
            401: OpenApiResponse(description="Unauthenticated."),
            403: OpenApiResponse(description="Permission denied."),
            404: OpenApiResponse(description="Source incident not found."),
        },
    )
    def post(self, request, organization_id, incident_id):
        if not user_has_permission(request.user, request.organization, "incident.create"):
            raise PermissionDenied("You do not have permission to clone incidents.")

        source_incident = get_incident(request.organization, incident_id)
        if not source_incident:
            raise NotFound("Incident not found.")

        serializer = IncidentCloneSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        new_incident = IncidentService.clone_incident(
            source_incident=source_incident,
            actor_user=request.user,
            title=data.get("title"),
            description=data.get("description"),
            category_id=(str(data["category_id"]) if data.get("category_id") else None),
            priority=data.get("priority"),
            copy_assignee=data.get("copy_assignee", False),
            sla_policy_id=(str(data["sla_policy_id"]) if data.get("sla_policy_id") else None),
        )

        output_serializer = IncidentSerializer(new_incident, context={"request": request})
        return Response(output_serializer.data, status=status.HTTP_201_CREATED)


@extend_schema(tags=["Incident Templates"])
class IncidentTemplateListCreateView(APIView):
    """
    List or create incident templates for an organization.
    GET/POST /api/v1/organizations/<organization_id>/incident-templates/
    """

    permission_classes = (IsAuthenticated, IsOrganizationMember)

    @extend_schema(
        summary="List incident templates",
        description="Returns all reusable incident templates scoped to the specified organization.",
        parameters=[
            _ORG_ID_PARAM,
            OpenApiParameter(
                name="is_active",
                type=bool,
                location=OpenApiParameter.QUERY,
                description="Filter templates by active status.",
            ),
        ],
        responses={
            200: IncidentTemplateSerializer(many=True),
            401: OpenApiResponse(description="Unauthenticated."),
            403: OpenApiResponse(description="Permission denied."),
        },
    )
    def get(self, request, organization_id):
        if not (
            user_has_permission(request.user, request.organization, "incident.view")
            or user_has_permission(request.user, request.organization, "incident_template.manage")
        ):
            raise PermissionDenied("You do not have permission to view incident templates.")

        is_active_param = request.query_params.get("is_active")
        is_active = None
        if is_active_param is not None:
            is_active = is_active_param.lower() in ("true", "1")

        templates = get_incident_templates(request.organization, is_active=is_active)
        serializer = IncidentTemplateSerializer(templates, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @extend_schema(
        summary="Create incident template",
        description="Creates a reusable incident template.",
        parameters=[_ORG_ID_PARAM],
        request=IncidentTemplateCreateUpdateSerializer,
        responses={
            201: IncidentTemplateSerializer,
            400: OpenApiResponse(description="Validation error."),
            401: OpenApiResponse(description="Unauthenticated."),
            403: OpenApiResponse(description="Permission denied."),
        },
    )
    def post(self, request, organization_id):
        if not user_has_permission(request.user, request.organization, "incident_template.manage"):
            raise PermissionDenied("You do not have permission to manage incident templates.")

        serializer = IncidentTemplateCreateUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        template = IncidentTemplateService.create_template(
            organization=request.organization,
            actor_user=request.user,
            name=data["name"],
            description=data.get("description", ""),
            title_pattern=data.get("title_pattern", ""),
            incident_description=data.get("incident_description", ""),
            category_id=(str(data["category_id"]) if data.get("category_id") else None),
            default_priority=data.get("default_priority"),
        )
        output_serializer = IncidentTemplateSerializer(template)
        return Response(output_serializer.data, status=status.HTTP_201_CREATED)


@extend_schema(tags=["Incident Templates"])
class IncidentTemplateDetailView(APIView):
    """
    Retrieve, update, or delete an incident template.
    GET/PATCH/DELETE /api/v1/organizations/<organization_id>/incident-templates/<template_id>/
    """

    permission_classes = (IsAuthenticated, IsOrganizationMember)

    @extend_schema(
        summary="Get incident template",
        parameters=[_ORG_ID_PARAM, _TEMPLATE_ID_PARAM],
        responses={
            200: IncidentTemplateSerializer,
            404: OpenApiResponse(description="Template not found."),
        },
    )
    def get(self, request, organization_id, template_id):
        if not (
            user_has_permission(request.user, request.organization, "incident.view")
            or user_has_permission(request.user, request.organization, "incident_template.manage")
        ):
            raise PermissionDenied("You do not have permission to view incident templates.")

        template = get_incident_template(request.organization, template_id)
        if not template:
            raise NotFound("Incident template not found.")

        serializer = IncidentTemplateSerializer(template)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @extend_schema(
        summary="Update incident template",
        parameters=[_ORG_ID_PARAM, _TEMPLATE_ID_PARAM],
        request=IncidentTemplateCreateUpdateSerializer,
        responses={
            200: IncidentTemplateSerializer,
            400: OpenApiResponse(description="Validation error."),
            404: OpenApiResponse(description="Template not found."),
        },
    )
    def patch(self, request, organization_id, template_id):
        if not user_has_permission(request.user, request.organization, "incident_template.manage"):
            raise PermissionDenied("You do not have permission to manage incident templates.")

        template = get_incident_template(request.organization, template_id)
        if not template:
            raise NotFound("Incident template not found.")

        serializer = IncidentTemplateCreateUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        updated_template = IncidentTemplateService.update_template(
            template=template,
            actor_user=request.user,
            name=data.get("name"),
            description=data.get("description"),
            title_pattern=data.get("title_pattern"),
            incident_description=data.get("incident_description"),
            category_id=(str(data["category_id"]) if "category_id" in data else None),
            default_priority=data.get("default_priority"),
            is_active=data.get("is_active"),
        )
        output_serializer = IncidentTemplateSerializer(updated_template)
        return Response(output_serializer.data, status=status.HTTP_200_OK)

    @extend_schema(
        summary="Delete incident template",
        parameters=[_ORG_ID_PARAM, _TEMPLATE_ID_PARAM],
        responses={
            204: OpenApiResponse(description="Template deleted."),
            404: OpenApiResponse(description="Template not found."),
        },
    )
    def delete(self, request, organization_id, template_id):
        if not user_has_permission(request.user, request.organization, "incident_template.manage"):
            raise PermissionDenied("You do not have permission to manage incident templates.")

        template = get_incident_template(request.organization, template_id)
        if not template:
            raise NotFound("Incident template not found.")

        IncidentTemplateService.delete_template(template=template, actor_user=request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)


@extend_schema(tags=["Incident Relationships"])
class IncidentRelationshipListCreateView(APIView):
    """
    List relationships for an incident or create a new relationship linking to another incident.
    GET/POST /api/v1/organizations/<organization_id>/incidents/<incident_id>/relationships/
    """

    permission_classes = (IsAuthenticated, IsOrganizationMember)

    @extend_schema(
        summary="List incident relationships",
        description="Returns all directional and reciprocal relationships involving the specified incident.",
        parameters=[_ORG_ID_PARAM, _INCIDENT_ID_PARAM],
        responses={
            200: IncidentRelationshipSerializer(many=True),
            401: OpenApiResponse(description="Unauthenticated."),
            403: OpenApiResponse(description="Permission denied."),
            404: OpenApiResponse(description="Incident not found."),
        },
    )
    def get(self, request, organization_id, incident_id):
        if not user_has_permission(request.user, request.organization, "incident.view"):
            raise PermissionDenied("You do not have permission to view incident relationships.")

        incident = get_incident(request.organization, incident_id)
        if not incident:
            raise NotFound("Incident not found.")

        relationships = get_incident_relationships(incident)
        serializer = IncidentRelationshipSerializer(relationships, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @extend_schema(
        summary="Create incident relationship",
        description="Links the incident to a target incident with a specific relationship type.",
        parameters=[_ORG_ID_PARAM, _INCIDENT_ID_PARAM],
        request=IncidentRelationshipCreateSerializer,
        responses={
            201: IncidentRelationshipSerializer,
            400: OpenApiResponse(description="Validation error."),
            401: OpenApiResponse(description="Unauthenticated."),
            403: OpenApiResponse(description="Permission denied."),
            404: OpenApiResponse(description="Incident not found."),
        },
    )
    def post(self, request, organization_id, incident_id):
        if not (
            user_has_permission(request.user, request.organization, "incident.relate")
            or user_has_permission(request.user, request.organization, "incident.update")
        ):
            raise PermissionDenied("You do not have permission to relate incidents.")

        source_incident = get_incident(request.organization, incident_id)
        if not source_incident:
            raise NotFound("Incident not found.")

        serializer = IncidentRelationshipCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        target_incident = get_incident(request.organization, data["target_incident_id"])
        if not target_incident:
            raise NotFound("Target incident not found.")

        relationship = IncidentRelationshipService.create_relationship(
            organization=request.organization,
            actor_user=request.user,
            source_incident=source_incident,
            target_incident=target_incident,
            relationship_type=data["relationship_type"],
        )

        rel_data = {
            "id": str(relationship.id),
            "relationship_type": relationship.relationship_type,
            "raw_relationship_type": relationship.relationship_type,
            "is_source": True,
            "related_incident": {
                "id": str(target_incident.id),
                "incident_number": target_incident.incident_number,
                "title": target_incident.title,
                "status": target_incident.status,
                "priority": target_incident.priority,
                "category": (
                    {
                        "id": str(target_incident.category.id),
                        "name": target_incident.category.name,
                    }
                    if target_incident.category
                    else None
                ),
            },
            "created_by": {
                "id": str(request.user.id),
                "email": request.user.email,
            },
            "created_at": relationship.created_at.isoformat(),
        }
        output_serializer = IncidentRelationshipSerializer(rel_data)
        return Response(output_serializer.data, status=status.HTTP_201_CREATED)


@extend_schema(tags=["Incident Relationships"])
class IncidentRelationshipDetailView(APIView):
    """
    Delete an existing incident relationship.
    DELETE /api/v1/organizations/<organization_id>/incidents/<incident_id>/relationships/<relationship_id>/
    """

    permission_classes = (IsAuthenticated, IsOrganizationMember)

    @extend_schema(
        summary="Delete incident relationship",
        parameters=[_ORG_ID_PARAM, _INCIDENT_ID_PARAM, _RELATIONSHIP_ID_PARAM],
        responses={
            204: OpenApiResponse(description="Relationship deleted."),
            401: OpenApiResponse(description="Unauthenticated."),
            403: OpenApiResponse(description="Permission denied."),
            404: OpenApiResponse(description="Relationship not found."),
        },
    )
    def delete(self, request, organization_id, incident_id, relationship_id):
        if not (
            user_has_permission(request.user, request.organization, "incident.relate")
            or user_has_permission(request.user, request.organization, "incident.update")
        ):
            raise PermissionDenied("You do not have permission to delete incident relationships.")

        incident = get_incident(request.organization, incident_id)
        if not incident:
            raise NotFound("Incident not found.")

        relationship = get_incident_relationship(request.organization, relationship_id)
        if not relationship:
            raise NotFound("Incident relationship not found.")

        if (
            relationship.source_incident_id != incident.id
            and relationship.target_incident_id != incident.id
        ):
            raise NotFound("Relationship does not belong to this incident.")

        IncidentRelationshipService.delete_relationship(
            relationship=relationship, actor_user=request.user
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


@extend_schema(tags=["Incident Merging"])
class IncidentMergeView(APIView):
    """
    Merge one or more secondary incidents into a primary incident.
    POST /api/v1/organizations/<organization_id>/incidents/<incident_id>/merge/
    """

    permission_classes = (IsAuthenticated, IsOrganizationMember)

    @extend_schema(
        summary="Merge incidents into primary",
        description="Merges secondary incidents into the primary incident, closes secondary incidents, transfers watchers, posts comments, and creates audit logs.",
        parameters=[_ORG_ID_PARAM, _INCIDENT_ID_PARAM],
        request=IncidentMergeSerializer,
        responses={
            200: IncidentMergeResponseSerializer,
            400: OpenApiResponse(description="Validation error."),
            401: OpenApiResponse(description="Unauthenticated."),
            403: OpenApiResponse(description="Permission denied."),
            404: OpenApiResponse(description="Primary incident not found."),
        },
    )
    def post(self, request, organization_id, incident_id):
        if not (
            user_has_permission(request.user, request.organization, "incident.merge")
            or user_has_permission(request.user, request.organization, "incident.update")
        ):
            raise PermissionDenied("You do not have permission to merge incidents.")

        primary_incident = get_incident(request.organization, incident_id)
        if not primary_incident:
            raise NotFound("Primary incident not found.")

        serializer = IncidentMergeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        sec_ids = [str(uid) for uid in data["secondary_incident_ids"]]
        result = IncidentMergeService.merge_incidents(
            organization=request.organization,
            actor_membership=request.membership,
            primary_incident=primary_incident,
            secondary_incident_ids=sec_ids,
            reason=data.get("reason", ""),
        )

        output_serializer = IncidentMergeResponseSerializer(result)
        return Response(output_serializer.data, status=status.HTTP_200_OK)


@extend_schema(tags=["Duplicate Detection"])
class IncidentDuplicateDetectionView(APIView):
    """
    Detect potential duplicate incidents based on title, description, and category.
    GET /api/v1/organizations/<organization_id>/incidents/detect-duplicates/
    GET /api/v1/organizations/<organization_id>/incidents/<incident_id>/duplicates/
    """

    permission_classes = (IsAuthenticated, IsOrganizationMember)

    @extend_schema(
        summary="Detect potential duplicate incidents",
        description="Calculates similarity scores between text/category inputs (or an existing incident) and recent incidents in the organization.",
        parameters=[
            _ORG_ID_PARAM,
            OpenApiParameter(
                name="title",
                type=str,
                location=OpenApiParameter.QUERY,
                required=False,
                description="Title text to test for duplicate similarity.",
            ),
            OpenApiParameter(
                name="description",
                type=str,
                location=OpenApiParameter.QUERY,
                required=False,
                description="Description text to test for duplicate similarity.",
            ),
            OpenApiParameter(
                name="category_id",
                type=str,
                location=OpenApiParameter.QUERY,
                required=False,
                description="Category ID to match.",
            ),
            OpenApiParameter(
                name="limit",
                type=int,
                location=OpenApiParameter.QUERY,
                required=False,
                description="Max number of candidate duplicates to return (default 5).",
            ),
        ],
        responses={
            200: DuplicateDetectionResponseSerializer,
            401: OpenApiResponse(description="Unauthenticated."),
            403: OpenApiResponse(description="Permission denied."),
        },
    )
    def get(self, request, organization_id, incident_id=None):
        if not user_has_permission(request.user, request.organization, "incident.view"):
            raise PermissionDenied("You do not have permission to view incidents.")

        source_incident = None
        title = request.query_params.get("title", "")
        description = request.query_params.get("description", "")
        category_id = request.query_params.get("category_id")

        if incident_id:
            source_incident = get_incident(request.organization, incident_id)
            if not source_incident:
                raise NotFound("Incident not found.")
            if not title:
                title = source_incident.title
            if not description:
                description = source_incident.description
            if not category_id and source_incident.category_id:
                category_id = str(source_incident.category_id)

        try:
            limit = int(request.query_params.get("limit", 5))
        except (ValueError, TypeError):
            limit = 5

        duplicates = get_potential_duplicates(
            organization=request.organization,
            title=title,
            incident=source_incident,
            description=description,
            category_id=category_id,
            limit=limit,
        )

        output_serializer = DuplicateDetectionResponseSerializer({"results": duplicates})
        return Response(output_serializer.data, status=status.HTTP_200_OK)


@extend_schema(tags=["Custom Fields"])
class CustomFieldDefinitionListCreateView(APIView):
    """
    List or create custom field definitions for an organization.
    GET/POST /api/v1/organizations/<organization_id>/custom-fields/
    """

    permission_classes = (IsAuthenticated, IsOrganizationMember)

    @extend_schema(
        summary="List custom field definitions",
        description="Returns all custom field definitions scoped to the organization.",
        parameters=[
            _ORG_ID_PARAM,
            OpenApiParameter(
                name="is_active",
                type=bool,
                location=OpenApiParameter.QUERY,
                description="Filter by active status (true/false).",
            ),
        ],
        responses={
            200: CustomFieldDefinitionSerializer(many=True),
            401: OpenApiResponse(description="Unauthenticated."),
            403: OpenApiResponse(description="Permission denied."),
        },
    )
    def get(self, request, organization_id):
        if not user_has_permission(request.user, request.organization, "incident.view"):
            raise PermissionDenied("You do not have permission to view custom fields.")

        is_active_param = request.query_params.get("is_active")
        is_active = None
        if is_active_param is not None:
            is_active = is_active_param.lower() in ("true", "1")

        definitions = get_custom_field_definitions(request.organization, is_active=is_active)
        serializer = CustomFieldDefinitionSerializer(definitions, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @extend_schema(
        summary="Create custom field definition",
        description="Create a new custom metadata field definition for the organization.",
        parameters=[_ORG_ID_PARAM],
        request=CustomFieldDefinitionCreateSerializer,
        responses={
            201: CustomFieldDefinitionSerializer,
            400: OpenApiResponse(description="Validation error."),
            401: OpenApiResponse(description="Unauthenticated."),
            403: OpenApiResponse(description="Permission denied."),
        },
    )
    def post(self, request, organization_id):
        if not user_has_permission(
            request.user, request.organization, "incident_custom_field.manage"
        ):
            raise PermissionDenied("You do not have permission to manage custom fields.")

        serializer = CustomFieldDefinitionCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        definition = CustomFieldService.create_definition(
            organization=request.organization,
            actor_user=request.user,
            name=data["name"],
            field_type=data.get("field_type"),
            field_key=data.get("field_key"),
            options=data.get("options"),
            is_required=data.get("is_required", False),
            default_value=data.get("default_value"),
        )
        output_serializer = CustomFieldDefinitionSerializer(definition)
        return Response(output_serializer.data, status=status.HTTP_201_CREATED)


@extend_schema(tags=["Custom Fields"])
class CustomFieldDefinitionDetailView(APIView):
    """
    Retrieve, update, or delete a custom field definition.
    GET/PATCH/DELETE /api/v1/organizations/<organization_id>/custom-fields/<field_id>/
    """

    permission_classes = (IsAuthenticated, IsOrganizationMember)

    @extend_schema(
        summary="Get custom field definition",
        description="Retrieve details of a single custom field definition by UUID.",
        parameters=[_ORG_ID_PARAM, _FIELD_ID_PARAM],
        responses={
            200: CustomFieldDefinitionSerializer,
            401: OpenApiResponse(description="Unauthenticated."),
            403: OpenApiResponse(description="Permission denied."),
            404: OpenApiResponse(description="Custom field not found."),
        },
    )
    def get(self, request, organization_id, field_id):
        if not user_has_permission(request.user, request.organization, "incident.view"):
            raise PermissionDenied("You do not have permission to view custom fields.")

        definition = get_custom_field_definition(request.organization, field_id)
        if not definition:
            raise NotFound("Custom field definition not found.")

        serializer = CustomFieldDefinitionSerializer(definition)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @extend_schema(
        summary="Update custom field definition",
        description="Update an existing custom field definition.",
        parameters=[_ORG_ID_PARAM, _FIELD_ID_PARAM],
        request=CustomFieldDefinitionUpdateSerializer,
        responses={
            200: CustomFieldDefinitionSerializer,
            400: OpenApiResponse(description="Validation error."),
            401: OpenApiResponse(description="Unauthenticated."),
            403: OpenApiResponse(description="Permission denied."),
            404: OpenApiResponse(description="Custom field not found."),
        },
    )
    def patch(self, request, organization_id, field_id):
        if not user_has_permission(
            request.user, request.organization, "incident_custom_field.manage"
        ):
            raise PermissionDenied("You do not have permission to manage custom fields.")

        definition = get_custom_field_definition(request.organization, field_id)
        if not definition:
            raise NotFound("Custom field definition not found.")

        serializer = CustomFieldDefinitionUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        definition = CustomFieldService.update_definition(
            definition=definition,
            actor_user=request.user,
            name=data.get("name"),
            options=data.get("options"),
            is_required=data.get("is_required"),
            is_active=data.get("is_active"),
            default_value=data.get("default_value"),
        )
        output_serializer = CustomFieldDefinitionSerializer(definition)
        return Response(output_serializer.data, status=status.HTTP_200_OK)

    @extend_schema(
        summary="Delete custom field definition",
        description="Delete a custom field definition permanently.",
        parameters=[_ORG_ID_PARAM, _FIELD_ID_PARAM],
        responses={
            204: OpenApiResponse(description="Custom field deleted successfully."),
            401: OpenApiResponse(description="Unauthenticated."),
            403: OpenApiResponse(description="Permission denied."),
            404: OpenApiResponse(description="Custom field not found."),
        },
    )
    def delete(self, request, organization_id, field_id):
        if not user_has_permission(
            request.user, request.organization, "incident_custom_field.manage"
        ):
            raise PermissionDenied("You do not have permission to manage custom fields.")

        definition = get_custom_field_definition(request.organization, field_id)
        if not definition:
            raise NotFound("Custom field definition not found.")

        CustomFieldService.delete_definition(definition, request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)


@extend_schema(tags=["Recurring Incidents"])
class RecurringIncidentScheduleListCreateView(APIView):
    """
    List or create recurring incident schedules for an organization.
    GET/POST /api/v1/organizations/<organization_id>/recurring-schedules/
    """

    permission_classes = (IsAuthenticated, IsOrganizationMember)

    @extend_schema(
        summary="List recurring incident schedules",
        description="Returns all recurring incident schedules scoped to the organization.",
        parameters=[
            _ORG_ID_PARAM,
            OpenApiParameter(
                name="is_active",
                type=bool,
                location=OpenApiParameter.QUERY,
                description="Filter by active status (true/false).",
            ),
        ],
        responses={
            200: RecurringIncidentScheduleSerializer(many=True),
            401: OpenApiResponse(description="Unauthenticated."),
            403: OpenApiResponse(description="Permission denied."),
        },
    )
    def get(self, request, organization_id):
        if not user_has_permission(request.user, request.organization, "incident.view"):
            raise PermissionDenied(
                "You do not have permission to view recurring incident schedules."
            )

        is_active_param = request.query_params.get("is_active")
        is_active = None
        if is_active_param is not None:
            is_active = is_active_param.lower() in ("true", "1")

        schedules = get_recurring_schedules(request.organization, is_active=is_active)
        serializer = RecurringIncidentScheduleSerializer(schedules, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @extend_schema(
        summary="Create recurring incident schedule",
        description="Configure a recurring maintenance or check ticket schedule.",
        parameters=[_ORG_ID_PARAM],
        request=RecurringIncidentScheduleCreateSerializer,
        responses={
            201: RecurringIncidentScheduleSerializer,
            400: OpenApiResponse(description="Validation error."),
            401: OpenApiResponse(description="Unauthenticated."),
            403: OpenApiResponse(description="Permission denied."),
        },
    )
    def post(self, request, organization_id):
        if not user_has_permission(request.user, request.organization, "recurring_incident.manage"):
            raise PermissionDenied(
                "You do not have permission to manage recurring incident schedules."
            )

        serializer = RecurringIncidentScheduleCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        schedule = RecurringIncidentService.create_schedule(
            organization=request.organization,
            actor_user=request.user,
            title=data["title"],
            description=data.get("description", ""),
            priority=data.get("priority"),
            category_id=data.get("category_id"),
            assignee_membership_id=data.get("assignee_id"),
            template_id=data.get("template_id"),
            frequency=data.get("frequency"),
            interval_count=data.get("interval_count", 1),
            next_run_at=data.get("next_run_at"),
        )
        output_serializer = RecurringIncidentScheduleSerializer(schedule)
        return Response(output_serializer.data, status=status.HTTP_201_CREATED)


@extend_schema(tags=["Recurring Incidents"])
class RecurringIncidentScheduleDetailView(APIView):
    """
    Retrieve, update, or delete a recurring incident schedule.
    GET/PATCH/DELETE /api/v1/organizations/<organization_id>/recurring-schedules/<schedule_id>/
    """

    permission_classes = (IsAuthenticated, IsOrganizationMember)

    @extend_schema(
        summary="Get recurring schedule detail",
        description="Retrieve details of a single recurring incident schedule by UUID.",
        parameters=[_ORG_ID_PARAM, _SCHEDULE_ID_PARAM],
        responses={
            200: RecurringIncidentScheduleSerializer,
            401: OpenApiResponse(description="Unauthenticated."),
            403: OpenApiResponse(description="Permission denied."),
            404: OpenApiResponse(description="Schedule not found."),
        },
    )
    def get(self, request, organization_id, schedule_id):
        if not user_has_permission(request.user, request.organization, "incident.view"):
            raise PermissionDenied(
                "You do not have permission to view recurring incident schedules."
            )

        schedule = get_recurring_schedule(request.organization, schedule_id)
        if not schedule:
            raise NotFound("Recurring incident schedule not found.")

        serializer = RecurringIncidentScheduleSerializer(schedule)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @extend_schema(
        summary="Update recurring schedule",
        description="Update a recurring incident schedule.",
        parameters=[_ORG_ID_PARAM, _SCHEDULE_ID_PARAM],
        request=RecurringIncidentScheduleUpdateSerializer,
        responses={
            200: RecurringIncidentScheduleSerializer,
            400: OpenApiResponse(description="Validation error."),
            401: OpenApiResponse(description="Unauthenticated."),
            403: OpenApiResponse(description="Permission denied."),
            404: OpenApiResponse(description="Schedule not found."),
        },
    )
    def patch(self, request, organization_id, schedule_id):
        if not user_has_permission(request.user, request.organization, "recurring_incident.manage"):
            raise PermissionDenied(
                "You do not have permission to manage recurring incident schedules."
            )

        schedule = get_recurring_schedule(request.organization, schedule_id)
        if not schedule:
            raise NotFound("Recurring incident schedule not found.")

        serializer = RecurringIncidentScheduleUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        schedule = RecurringIncidentService.update_schedule(
            schedule=schedule,
            actor_user=request.user,
            title=data.get("title"),
            description=data.get("description"),
            priority=data.get("priority"),
            category_id=data.get("category_id"),
            assignee_membership_id=data.get("assignee_id"),
            template_id=data.get("template_id"),
            frequency=data.get("frequency"),
            interval_count=data.get("interval_count"),
            next_run_at=data.get("next_run_at"),
            is_active=data.get("is_active"),
        )
        output_serializer = RecurringIncidentScheduleSerializer(schedule)
        return Response(output_serializer.data, status=status.HTTP_200_OK)

    @extend_schema(
        summary="Delete recurring schedule",
        description="Delete a recurring incident schedule permanently.",
        parameters=[_ORG_ID_PARAM, _SCHEDULE_ID_PARAM],
        responses={
            204: OpenApiResponse(description="Schedule deleted successfully."),
            401: OpenApiResponse(description="Unauthenticated."),
            403: OpenApiResponse(description="Permission denied."),
            404: OpenApiResponse(description="Schedule not found."),
        },
    )
    def delete(self, request, organization_id, schedule_id):
        if not user_has_permission(request.user, request.organization, "recurring_incident.manage"):
            raise PermissionDenied(
                "You do not have permission to manage recurring incident schedules."
            )

        schedule = get_recurring_schedule(request.organization, schedule_id)
        if not schedule:
            raise NotFound("Recurring incident schedule not found.")

        RecurringIncidentService.delete_schedule(schedule, request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)


@extend_schema(tags=["Recurring Incidents"])
class RecurringIncidentScheduleTriggerView(APIView):
    """
    Manually trigger an immediate ticket generation run from a recurring schedule.
    POST /api/v1/organizations/<organization_id>/recurring-schedules/<schedule_id>/trigger/
    """

    permission_classes = (IsAuthenticated, IsOrganizationMember)

    @extend_schema(
        summary="Manually trigger recurring schedule",
        description="Instantiate an incident immediately from the schedule and advance next_run_at.",
        parameters=[_ORG_ID_PARAM, _SCHEDULE_ID_PARAM],
        responses={
            201: IncidentSerializer,
            401: OpenApiResponse(description="Unauthenticated."),
            403: OpenApiResponse(description="Permission denied."),
            404: OpenApiResponse(description="Schedule not found."),
        },
    )
    def post(self, request, organization_id, schedule_id):
        if not user_has_permission(request.user, request.organization, "recurring_incident.manage"):
            raise PermissionDenied(
                "You do not have permission to manage recurring incident schedules."
            )

        schedule = get_recurring_schedule(request.organization, schedule_id)
        if not schedule:
            raise NotFound("Recurring incident schedule not found.")

        incident = RecurringIncidentService.trigger_schedule(
            schedule=schedule, actor_user=request.user
        )
        output_serializer = IncidentSerializer(incident)
        return Response(output_serializer.data, status=status.HTTP_201_CREATED)
