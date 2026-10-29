from typing import ClassVar

from rest_framework import serializers

from incidents.models import (
    CustomFieldDefinition,
    CustomFieldType,
    Incident,
    IncidentCategory,
    IncidentImpact,
    IncidentPriority,
    IncidentRelationshipType,
    IncidentStatus,
    IncidentTemplate,
    IncidentUrgency,
    IncidentWatcher,
    RecurringFrequency,
    RecurringIncidentSchedule,
)


class IncidentCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = IncidentCategory
        fields: ClassVar = [
            "id",
            "name",
            "slug",
            "description",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields: ClassVar = fields


class IncidentCategoryMinimalSerializer(serializers.ModelSerializer):
    class Meta:
        model = IncidentCategory
        fields: ClassVar = ["id", "name"]
        read_only_fields: ClassVar = fields


class IncidentCategoryCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=255, trim_whitespace=True)
    slug = serializers.SlugField(max_length=255, required=False, allow_blank=True)
    description = serializers.CharField(
        max_length=1000, required=False, allow_blank=True, default=""
    )

    def validate_name(self, value):
        if not value.strip():
            raise serializers.ValidationError("Category name is required.")
        return value.strip()


class IncidentCategoryUpdateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=255, required=False, trim_whitespace=True)
    description = serializers.CharField(max_length=1000, required=False, allow_blank=True)
    is_active = serializers.BooleanField(required=False)


class IncidentReporterSerializer(serializers.Serializer):
    id = serializers.UUIDField(source="reporter.id")
    email = serializers.EmailField(source="reporter.email")


class IncidentAssigneeUserSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    email = serializers.EmailField()


class IncidentAssigneeSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    user = IncidentAssigneeUserSerializer()


class IncidentWatcherUserSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    email = serializers.EmailField()


class IncidentWatcherSerializer(serializers.ModelSerializer):
    user = IncidentWatcherUserSerializer(read_only=True)

    class Meta:
        model = IncidentWatcher
        fields: ClassVar = ["id", "user", "created_at"]
        read_only_fields: ClassVar = fields


class IncidentWatcherListResponseSerializer(serializers.Serializer):
    is_watching = serializers.BooleanField()
    watchers_count = serializers.IntegerField()
    watchers = IncidentWatcherSerializer(many=True)


class IncidentTimelineEventSerializer(serializers.Serializer):
    id = serializers.CharField()
    event_type = serializers.CharField()
    category = serializers.CharField()
    title = serializers.CharField()
    description = serializers.CharField(allow_blank=True)
    actor = serializers.DictField(allow_null=True)
    created_at = serializers.CharField()
    is_internal = serializers.BooleanField()
    metadata = serializers.DictField()


class IncidentSerializer(serializers.ModelSerializer):
    """
    Full incident representation including embedded SLA summary, impact, urgency, and custom fields.
    """

    category = IncidentCategoryMinimalSerializer(read_only=True)
    reporter = serializers.SerializerMethodField()
    assignee = serializers.SerializerMethodField()
    sla = serializers.SerializerMethodField()
    is_watching = serializers.SerializerMethodField()
    watchers_count = serializers.SerializerMethodField()
    merged_into_id = serializers.SerializerMethodField()

    class Meta:
        model = Incident
        fields: ClassVar = [
            "id",
            "incident_number",
            "title",
            "description",
            "status",
            "priority",
            "impact",
            "urgency",
            "custom_fields",
            "category",
            "reporter",
            "assignee",
            "sla",
            "is_watching",
            "watchers_count",
            "merged_into_id",
            "created_at",
            "updated_at",
            "resolved_at",
        ]
        read_only_fields: ClassVar = fields

    def get_merged_into_id(self, obj) -> str | None:
        return str(obj.merged_into_id) if obj.merged_into_id else None

    def get_reporter(self, obj) -> dict | None:
        if not obj.reporter:
            return None
        return {
            "id": str(obj.reporter.id),
            "email": obj.reporter.email,
        }

    def get_assignee(self, obj) -> dict | None:
        if not obj.assignee:
            return None
        return {
            "id": str(obj.assignee.id),
            "user": {
                "id": str(obj.assignee.user.id),
                "email": obj.assignee.user.email,
            },
        }

    def get_sla(self, obj) -> dict | None:
        """
        Return embedded SLA summary or None if no SLA record exists.
        Uses hasattr / try-except to safely handle missing reverse relation.
        """
        try:
            sla = obj.sla
        except Exception:  # noqa: BLE001
            return None
        if sla is None:
            return None

        # Import here to avoid circular import at module level
        from sla.serializers import IncidentSLASummarySerializer

        return IncidentSLASummarySerializer(sla).data

    def get_is_watching(self, obj) -> bool:
        if hasattr(obj, "user_is_watching"):
            return bool(obj.user_is_watching)
        request = self.context.get("request")
        if not request or not request.user or not request.user.is_authenticated:
            return False
        return obj.watchers.filter(user=request.user).exists()

    def get_watchers_count(self, obj) -> int:
        if hasattr(obj, "watchers_annotated_count"):
            return obj.watchers_annotated_count
        return obj.watchers.count()


class IncidentCreateSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=255, trim_whitespace=True)
    description = serializers.CharField(
        max_length=5000, required=False, allow_blank=True, default=""
    )
    priority = serializers.ChoiceField(
        choices=IncidentPriority.choices, default=IncidentPriority.P3
    )
    impact = serializers.ChoiceField(
        choices=IncidentImpact.choices, required=False, allow_null=True
    )
    urgency = serializers.ChoiceField(
        choices=IncidentUrgency.choices, required=False, allow_null=True
    )
    custom_fields = serializers.DictField(required=False, default=dict)
    category_id = serializers.UUIDField(required=False, allow_null=True)
    assignee_id = serializers.UUIDField(required=False, allow_null=True)
    sla_policy_id = serializers.UUIDField(required=False, allow_null=True)

    def validate_title(self, value):
        if not value.strip():
            raise serializers.ValidationError("Incident title is required.")
        return value.strip()


class IncidentUpdateSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=255, required=False, trim_whitespace=True)
    description = serializers.CharField(max_length=5000, required=False, allow_blank=True)
    priority = serializers.ChoiceField(choices=IncidentPriority.choices, required=False)
    impact = serializers.ChoiceField(
        choices=IncidentImpact.choices, required=False, allow_null=True
    )
    urgency = serializers.ChoiceField(
        choices=IncidentUrgency.choices, required=False, allow_null=True
    )
    custom_fields = serializers.DictField(required=False)
    category_id = serializers.UUIDField(required=False, allow_null=True)
    assignee_id = serializers.UUIDField(required=False, allow_null=True)
    status = serializers.ChoiceField(choices=IncidentStatus.choices, required=False)


class IncidentTemplateUserSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    email = serializers.EmailField()


class IncidentTemplateSerializer(serializers.ModelSerializer):
    category = IncidentCategoryMinimalSerializer(read_only=True)
    created_by = IncidentTemplateUserSerializer(read_only=True)

    class Meta:
        model = IncidentTemplate
        fields: ClassVar = [
            "id",
            "name",
            "description",
            "title_pattern",
            "incident_description",
            "category",
            "default_priority",
            "is_active",
            "created_by",
            "created_at",
            "updated_at",
        ]
        read_only_fields: ClassVar = fields


class IncidentTemplateCreateUpdateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=255, trim_whitespace=True)
    description = serializers.CharField(
        max_length=1000, required=False, allow_blank=True, default=""
    )
    title_pattern = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default=""
    )
    incident_description = serializers.CharField(
        max_length=5000, required=False, allow_blank=True, default=""
    )
    category_id = serializers.UUIDField(required=False, allow_null=True)
    default_priority = serializers.ChoiceField(
        choices=IncidentPriority.choices, default=IncidentPriority.P3
    )
    is_active = serializers.BooleanField(required=False, default=True)

    def validate_name(self, value):
        if not value.strip():
            raise serializers.ValidationError("Template name is required.")
        return value.strip()


class IncidentCloneSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=255, required=False, allow_blank=True)
    description = serializers.CharField(max_length=5000, required=False, allow_blank=True)
    priority = serializers.ChoiceField(choices=IncidentPriority.choices, required=False)
    category_id = serializers.UUIDField(required=False, allow_null=True)
    copy_assignee = serializers.BooleanField(required=False, default=False)
    sla_policy_id = serializers.UUIDField(required=False, allow_null=True)


class BulkIncidentActionSerializer(serializers.Serializer):
    incident_ids = serializers.ListField(
        child=serializers.UUIDField(), min_length=1, max_length=100
    )
    action = serializers.ChoiceField(choices=["set_status", "set_priority", "set_assignee"])
    status = serializers.ChoiceField(choices=IncidentStatus.choices, required=False)
    priority = serializers.ChoiceField(choices=IncidentPriority.choices, required=False)
    assignee_id = serializers.UUIDField(required=False, allow_null=True)

    def validate(self, attrs):
        action = attrs.get("action")
        if action == "set_status" and not attrs.get("status"):
            raise serializers.ValidationError(
                {"status": "Status is required when action is set_status."}
            )
        if action == "set_priority" and not attrs.get("priority"):
            raise serializers.ValidationError(
                {"priority": "Priority is required when action is set_priority."}
            )
        return attrs


class BulkIncidentActionResultItemSerializer(serializers.Serializer):
    incident_id = serializers.CharField()
    success = serializers.BooleanField()
    error = serializers.CharField(required=False, allow_null=True)


class BulkIncidentActionResponseSerializer(serializers.Serializer):
    total = serializers.IntegerField()
    succeeded = serializers.IntegerField()
    failed = serializers.IntegerField()
    results = BulkIncidentActionResultItemSerializer(many=True)


class IncidentRelationshipMinimalIncidentSerializer(serializers.Serializer):
    id = serializers.CharField()
    incident_number = serializers.CharField()
    title = serializers.CharField()
    status = serializers.CharField()
    priority = serializers.CharField()
    category = IncidentCategoryMinimalSerializer(allow_null=True)


class IncidentRelationshipSerializer(serializers.Serializer):
    id = serializers.CharField()
    relationship_type = serializers.CharField()
    raw_relationship_type = serializers.CharField()
    is_source = serializers.BooleanField()
    related_incident = IncidentRelationshipMinimalIncidentSerializer()
    created_by = IncidentTemplateUserSerializer(allow_null=True)
    created_at = serializers.CharField()


class IncidentRelationshipCreateSerializer(serializers.Serializer):
    target_incident_id = serializers.UUIDField()
    relationship_type = serializers.ChoiceField(
        choices=IncidentRelationshipType.choices,
        default=IncidentRelationshipType.RELATES_TO,
    )


class IncidentMergeSerializer(serializers.Serializer):
    secondary_incident_ids = serializers.ListField(
        child=serializers.UUIDField(), min_length=1, max_length=50
    )
    reason = serializers.CharField(max_length=1000, required=False, allow_blank=True, default="")


class IncidentMergeResponseSerializer(serializers.Serializer):
    merged_count = serializers.IntegerField()
    merged_incident_ids = serializers.ListField(child=serializers.CharField())


class DuplicateDetectionItemSerializer(serializers.Serializer):
    incident = IncidentRelationshipMinimalIncidentSerializer()
    similarity_score = serializers.FloatField()
    match_reasons = serializers.ListField(child=serializers.CharField())


class DuplicateDetectionResponseSerializer(serializers.Serializer):
    results = DuplicateDetectionItemSerializer(many=True)


class CustomFieldDefinitionSerializer(serializers.ModelSerializer):
    class Meta:
        model = CustomFieldDefinition
        fields: ClassVar = [
            "id",
            "name",
            "field_key",
            "field_type",
            "options",
            "is_required",
            "is_active",
            "default_value",
            "created_at",
            "updated_at",
        ]
        read_only_fields: ClassVar = ["id", "field_key", "created_at", "updated_at"]


class CustomFieldDefinitionCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100, trim_whitespace=True)
    field_key = serializers.SlugField(max_length=100, required=False, allow_blank=True)
    field_type = serializers.ChoiceField(
        choices=CustomFieldType.choices, default=CustomFieldType.TEXT
    )
    options = serializers.ListField(
        child=serializers.CharField(max_length=255),
        required=False,
        default=list,
    )
    is_required = serializers.BooleanField(required=False, default=False)
    default_value = serializers.CharField(
        max_length=255, required=False, allow_blank=True, allow_null=True
    )


class CustomFieldDefinitionUpdateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100, required=False, trim_whitespace=True)
    options = serializers.ListField(
        child=serializers.CharField(max_length=255),
        required=False,
    )
    is_required = serializers.BooleanField(required=False)
    is_active = serializers.BooleanField(required=False)
    default_value = serializers.CharField(
        max_length=255, required=False, allow_blank=True, allow_null=True
    )


class RecurringIncidentScheduleSerializer(serializers.ModelSerializer):
    category = IncidentCategoryMinimalSerializer(read_only=True)
    assignee = serializers.SerializerMethodField()
    template = serializers.SerializerMethodField()
    created_by = IncidentTemplateUserSerializer(read_only=True)

    class Meta:
        model = RecurringIncidentSchedule
        fields: ClassVar = [
            "id",
            "title",
            "description",
            "priority",
            "category",
            "assignee",
            "template",
            "frequency",
            "interval_count",
            "next_run_at",
            "last_run_at",
            "is_active",
            "created_by",
            "created_at",
            "updated_at",
        ]
        read_only_fields: ClassVar = [
            "id",
            "last_run_at",
            "created_by",
            "created_at",
            "updated_at",
        ]

    def get_assignee(self, obj) -> dict | None:
        if not obj.assignee:
            return None
        return {
            "id": str(obj.assignee.id),
            "user": {
                "id": str(obj.assignee.user.id),
                "email": obj.assignee.user.email,
            },
        }

    def get_template(self, obj) -> dict | None:
        if not obj.template:
            return None
        return {
            "id": str(obj.template.id),
            "name": obj.template.name,
        }


class RecurringIncidentScheduleCreateSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=255, trim_whitespace=True)
    description = serializers.CharField(
        max_length=5000, required=False, allow_blank=True, default=""
    )
    priority = serializers.ChoiceField(
        choices=IncidentPriority.choices, default=IncidentPriority.P3
    )
    category_id = serializers.UUIDField(required=False, allow_null=True)
    assignee_id = serializers.UUIDField(required=False, allow_null=True)
    template_id = serializers.UUIDField(required=False, allow_null=True)
    frequency = serializers.ChoiceField(
        choices=RecurringFrequency.choices, default=RecurringFrequency.WEEKLY
    )
    interval_count = serializers.IntegerField(default=1, min_value=1)
    next_run_at = serializers.DateTimeField(required=False, allow_null=True)


class RecurringIncidentScheduleUpdateSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=255, required=False, trim_whitespace=True)
    description = serializers.CharField(max_length=5000, required=False, allow_blank=True)
    priority = serializers.ChoiceField(choices=IncidentPriority.choices, required=False)
    category_id = serializers.UUIDField(required=False, allow_null=True)
    assignee_id = serializers.UUIDField(required=False, allow_null=True)
    template_id = serializers.UUIDField(required=False, allow_null=True)
    frequency = serializers.ChoiceField(choices=RecurringFrequency.choices, required=False)
    interval_count = serializers.IntegerField(required=False, min_value=1)
    next_run_at = serializers.DateTimeField(required=False, allow_null=True)
    is_active = serializers.BooleanField(required=False)
