"""Serializers for platform administration foundation."""

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers


class PlatformAuthStatusSerializer(serializers.Serializer):
    """Serializer representing verified platform authority status."""

    user_id = serializers.UUIDField(read_only=True)
    email = serializers.EmailField(read_only=True)
    is_staff = serializers.BooleanField(read_only=True)
    is_superuser = serializers.BooleanField(read_only=True)
    message = serializers.CharField(read_only=True)


class PlatformOrganizationOwnerSerializer(serializers.Serializer):
    """Serializer for organization owner summary."""

    id = serializers.UUIDField(read_only=True)
    email = serializers.EmailField(read_only=True)
    first_name = serializers.CharField(read_only=True)
    last_name = serializers.CharField(read_only=True)
    full_name = serializers.CharField(read_only=True)


class PlatformOrganizationListSerializer(serializers.Serializer):
    """Serializer for cross-tenant organization list."""

    id = serializers.UUIDField(read_only=True)
    name = serializers.CharField(read_only=True)
    slug = serializers.CharField(read_only=True)
    status = serializers.CharField(read_only=True)
    members_count = serializers.IntegerField(read_only=True, default=0)
    incidents_count = serializers.IntegerField(read_only=True, default=0)
    owner = serializers.SerializerMethodField()
    created_at = serializers.DateTimeField(read_only=True)
    updated_at = serializers.DateTimeField(read_only=True)

    @extend_schema_field(PlatformOrganizationOwnerSerializer(allow_null=True))
    def get_owner(self, obj):
        from platform_admin.selectors import get_platform_organization_owner

        return get_platform_organization_owner(obj)


class PlatformOrganizationAuditLogSerializer(serializers.Serializer):
    """Serializer for audit events displayed on organization detail."""

    id = serializers.UUIDField(read_only=True)
    action = serializers.CharField(read_only=True)
    actor_email = serializers.CharField(read_only=True)
    resource_type = serializers.CharField(read_only=True)
    changes = serializers.JSONField(read_only=True)
    created_at = serializers.DateTimeField(read_only=True)


class PlatformOrganizationDetailSerializer(serializers.Serializer):
    """Detailed serializer for platform organization view."""

    id = serializers.UUIDField(read_only=True)
    name = serializers.CharField(read_only=True)
    slug = serializers.CharField(read_only=True)
    status = serializers.CharField(read_only=True)
    members_count = serializers.IntegerField(read_only=True)
    incidents_count = serializers.IntegerField(read_only=True)
    owner = PlatformOrganizationOwnerSerializer(read_only=True, allow_null=True)
    recent_audit_logs = PlatformOrganizationAuditLogSerializer(
        many=True, read_only=True
    )
    message = serializers.CharField(read_only=True, required=False)
    created_at = serializers.DateTimeField(read_only=True)
    updated_at = serializers.DateTimeField(read_only=True)


class PlatformOrganizationMetricsSerializer(serializers.Serializer):
    """Serializer for platform-level organization statistics."""

    total = serializers.IntegerField(read_only=True)
    active = serializers.IntegerField(read_only=True)
    suspended = serializers.IntegerField(read_only=True)
    archived = serializers.IntegerField(read_only=True)


class PlatformOrganizationStatusActionSerializer(serializers.Serializer):
    """Input serializer for status change actions (suspend, reactivate, archive)."""

    reason = serializers.CharField(
        required=False,
        allow_blank=True,
        default="",
        max_length=500,
        help_text="Optional reason for the organization lifecycle transition.",
    )


class PlatformAdministratorSerializer(serializers.Serializer):
    """Serializer representing a platform staff member or superuser."""

    id = serializers.UUIDField(read_only=True)
    email = serializers.EmailField(read_only=True)
    first_name = serializers.CharField(read_only=True)
    last_name = serializers.CharField(read_only=True)
    is_staff = serializers.BooleanField(read_only=True)
    is_superuser = serializers.BooleanField(read_only=True)
    is_active = serializers.BooleanField(read_only=True)
    last_login = serializers.DateTimeField(read_only=True, allow_null=True)
    created_at = serializers.DateTimeField(read_only=True)
    message = serializers.CharField(read_only=True, required=False)


class PlatformAdministratorCreateSerializer(serializers.Serializer):
    """Input serializer for provisioning or promoting a platform administrator."""

    email = serializers.EmailField(required=True)
    password = serializers.CharField(
        required=False,
        allow_blank=True,
        default="",
        write_only=True,
        style={"input_type": "password"},
        help_text="Optional password for administrator account. If blank for new users, a secure random password is generated.",
    )
    first_name = serializers.CharField(required=False, allow_blank=True, default="")
    last_name = serializers.CharField(required=False, allow_blank=True, default="")
    is_superuser = serializers.BooleanField(required=False, default=False)

    def validate_password(self, value: str) -> str:
        if value:
            from django.contrib.auth.password_validation import validate_password
            from django.core.exceptions import ValidationError as DjangoValidationError

            try:
                validate_password(value)
            except DjangoValidationError as exc:
                raise serializers.ValidationError(list(exc.messages)) from exc
        return value


class PlatformAdministratorUpdateSerializer(serializers.Serializer):
    """Input serializer for updating administrator role flags or active status."""

    is_superuser = serializers.BooleanField(required=False)
    is_staff = serializers.BooleanField(required=False)
    is_active = serializers.BooleanField(required=False)


class PlatformAdministratorMetricsSerializer(serializers.Serializer):
    """Serializer for administrator summary metrics."""

    total_admins = serializers.IntegerField(read_only=True)
    superusers = serializers.IntegerField(read_only=True)
    staff = serializers.IntegerField(read_only=True)
    active = serializers.IntegerField(read_only=True)


# ── Platform Health Diagnostic Serializers (Phase 02A) ─────────────────────────


class PlatformFailureDetailsSerializer(serializers.Serializer):
    """Structured, safe diagnostic failure context for degraded or unhealthy subsystems."""

    error_type = serializers.CharField(read_only=True, allow_null=True)
    error_message = serializers.CharField(read_only=True, allow_null=True)
    remediation_hint = serializers.CharField(read_only=True, allow_null=True)


class PlatformDatabaseHealthSerializer(serializers.Serializer):
    """Database probe result serializer."""

    status = serializers.CharField(read_only=True)
    latency_ms = serializers.FloatField(read_only=True, allow_null=True)
    engine = serializers.CharField(read_only=True)
    connection_usable = serializers.BooleanField(read_only=True, default=True)
    message = serializers.CharField(read_only=True)
    failure_details = PlatformFailureDetailsSerializer(read_only=True, allow_null=True)


class PlatformRedisHealthSerializer(serializers.Serializer):
    """Redis broker/cache probe result serializer."""

    status = serializers.CharField(read_only=True)
    latency_ms = serializers.FloatField(read_only=True, allow_null=True)
    endpoint = serializers.CharField(read_only=True)
    connected_clients = serializers.IntegerField(read_only=True, allow_null=True)
    message = serializers.CharField(read_only=True)
    failure_details = PlatformFailureDetailsSerializer(read_only=True, allow_null=True)


class PlatformCeleryHealthSerializer(serializers.Serializer):
    """Celery worker cluster probe result serializer."""

    status = serializers.CharField(read_only=True)
    mode = serializers.CharField(read_only=True)
    workers_count = serializers.IntegerField(read_only=True)
    workers = serializers.ListField(
        child=serializers.CharField(), read_only=True, default=list
    )
    active_queues = serializers.ListField(
        child=serializers.CharField(), read_only=True, default=list
    )
    message = serializers.CharField(read_only=True)
    failure_details = PlatformFailureDetailsSerializer(read_only=True, allow_null=True)


class PlatformWebSocketsHealthSerializer(serializers.Serializer):
    """WebSocket/Channels layer probe result serializer."""

    status = serializers.CharField(read_only=True)
    backend = serializers.CharField(read_only=True)
    transport = serializers.CharField(read_only=True, default="redis")
    latency_ms = serializers.FloatField(read_only=True, allow_null=True)
    message = serializers.CharField(read_only=True)
    failure_details = PlatformFailureDetailsSerializer(read_only=True, allow_null=True)


class PlatformStorageHealthSerializer(serializers.Serializer):
    """Storage probe result serializer."""

    status = serializers.CharField(read_only=True)
    backend = serializers.CharField(read_only=True)
    writable = serializers.BooleanField(read_only=True, default=True)
    latency_ms = serializers.FloatField(read_only=True, allow_null=True)
    message = serializers.CharField(read_only=True)
    failure_details = PlatformFailureDetailsSerializer(read_only=True, allow_null=True)


class PlatformServicesHealthSerializer(serializers.Serializer):
    """Aggregated services health serializer."""

    database = PlatformDatabaseHealthSerializer(read_only=True)
    redis = PlatformRedisHealthSerializer(read_only=True)
    celery = PlatformCeleryHealthSerializer(read_only=True)
    websockets = PlatformWebSocketsHealthSerializer(read_only=True)
    storage = PlatformStorageHealthSerializer(read_only=True)


class PlatformSystemInfoSerializer(serializers.Serializer):
    """Runtime system information serializer."""

    python_version = serializers.CharField(read_only=True)
    django_version = serializers.CharField(read_only=True)
    server_time = serializers.DateTimeField(read_only=True)


class PlatformHealthHistoryItemSerializer(serializers.Serializer):
    """Historical health check snapshot entry."""

    checked_at = serializers.DateTimeField(read_only=True)
    status = serializers.CharField(read_only=True)
    duration_ms = serializers.FloatField(read_only=True)
    services = serializers.DictField(child=serializers.CharField(), read_only=True)


class PlatformHealthResponseSerializer(serializers.Serializer):
    """Overall platform health response serializer."""

    status = serializers.CharField(read_only=True)
    checked_at = serializers.DateTimeField(read_only=True)
    duration_ms = serializers.FloatField(read_only=True)
    environment = serializers.CharField(read_only=True)
    system = PlatformSystemInfoSerializer(read_only=True)
    services = PlatformServicesHealthSerializer(read_only=True)
    history = PlatformHealthHistoryItemSerializer(many=True, read_only=True, default=list)
