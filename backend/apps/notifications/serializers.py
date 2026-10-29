from typing import ClassVar

from rest_framework import serializers

from .models import (
    Notification,
    NotificationPreference,
)


class NotificationSerializer(serializers.ModelSerializer):
    """Serializer for notification list and detail views."""

    organization_name = serializers.CharField(
        source="organization.name", read_only=True, default=None
    )

    class Meta:
        model = Notification
        fields: ClassVar[tuple[str, ...]] = (
            "id",
            "organization",
            "organization_name",
            "recipient",
            "notification_type",
            "title",
            "message",
            "severity",
            "metadata",
            "incident_id",
            "escalation_event_id",
            "is_read",
            "read_at",
            "created_at",
        )
        read_only_fields: ClassVar[tuple[str, ...]] = (
            "id",
            "organization",
            "organization_name",
            "recipient",
            "notification_type",
            "title",
            "message",
            "severity",
            "metadata",
            "incident_id",
            "escalation_event_id",
            "read_at",
            "created_at",
        )


class NotificationListSerializer(serializers.ModelSerializer):
    """Lightweight serializer for notification list views."""

    organization_name = serializers.CharField(
        source="organization.name", read_only=True, default=None
    )

    class Meta:
        model = Notification
        fields: ClassVar[tuple[str, ...]] = (
            "id",
            "organization",
            "organization_name",
            "notification_type",
            "title",
            "message",
            "severity",
            "metadata",
            "incident_id",
            "is_read",
            "read_at",
            "created_at",
        )
        read_only_fields: ClassVar[tuple[str, ...]] = fields


class NotificationPreferenceSerializer(serializers.ModelSerializer):
    """Serializer for user notification preferences."""

    organization_name = serializers.CharField(
        source="organization.name", read_only=True, default="Global"
    )

    class Meta:
        model = NotificationPreference
        fields: ClassVar[tuple[str, ...]] = (
            "id",
            "organization",
            "organization_name",
            "user",
            "email_enabled",
            "in_app_enabled",
        )
        read_only_fields: ClassVar[tuple[str, ...]] = (
            "id",
            "organization",
            "organization_name",
            "user",
        )


class NotificationPreferenceUpdateSerializer(serializers.ModelSerializer):
    """Serializer for updating notification preferences."""

    class Meta:
        model = NotificationPreference
        fields: ClassVar[tuple[str, ...]] = (
            "email_enabled",
            "in_app_enabled",
        )


class MarkNotificationReadSerializer(serializers.Serializer):
    """Serializer for marking a notification as read."""

    is_read = serializers.BooleanField(required=True)


class MarkAllNotificationsReadSerializer(serializers.Serializer):
    """Serializer for marking all notifications as read."""

    # No fields needed, just the action


class NotificationDeliverySerializer(serializers.ModelSerializer):
    """Serializer for tracking notification delivery records."""

    notification_title = serializers.CharField(source="notification.title", read_only=True)
    notification_type = serializers.CharField(
        source="notification.notification_type", read_only=True
    )
    recipient_email = serializers.CharField(source="notification.recipient.email", read_only=True)
    organization_id = serializers.UUIDField(source="notification.organization_id", read_only=True)
    organization_name = serializers.CharField(
        source="notification.organization.name", read_only=True, default="Platform"
    )

    class Meta:
        from .models import NotificationDelivery

        model = NotificationDelivery
        fields: ClassVar[tuple[str, ...]] = (
            "id",
            "notification_id",
            "notification_title",
            "notification_type",
            "recipient_email",
            "organization_id",
            "organization_name",
            "channel",
            "status",
            "error_message",
            "delivered_at",
            "retry_count",
            "created_at",
            "updated_at",
        )
        read_only_fields: ClassVar[tuple[str, ...]] = fields


class NotificationDeliveryMetricsSerializer(serializers.Serializer):
    """Serializer for delivery monitoring analytics and health summary."""

    total_deliveries = serializers.IntegerField()
    sent_count = serializers.IntegerField()
    failed_count = serializers.IntegerField()
    pending_count = serializers.IntegerField()
    success_rate_percent = serializers.FloatField()
    email_total = serializers.IntegerField()
    email_sent = serializers.IntegerField()
    email_failed = serializers.IntegerField()
    in_app_total = serializers.IntegerField()
    in_app_sent = serializers.IntegerField()
    in_app_failed = serializers.IntegerField()


class NotificationTemplateSerializer(serializers.Serializer):
    """Serializer for notification templates catalogue."""

    notification_type = serializers.CharField()
    name = serializers.CharField()
    category = serializers.CharField()
    description = serializers.CharField()
    subject_template = serializers.CharField()
    template_prefix = serializers.CharField()
    supported_channels = serializers.ListField(child=serializers.CharField())
    sample_context = serializers.DictField(required=False)


class NotificationTemplatePreviewRequestSerializer(serializers.Serializer):
    """Serializer for previewing an email/notification template with contextual data."""

    notification_type = serializers.CharField(required=True)
    custom_context = serializers.DictField(required=False, default=dict)


class NotificationTemplatePreviewResponseSerializer(serializers.Serializer):
    """Serializer for template preview output."""

    notification_type = serializers.CharField()
    subject = serializers.CharField()
    html_content = serializers.CharField()
    text_content = serializers.CharField()


class NotificationTemplateTestSendSerializer(serializers.Serializer):
    """Serializer for sending a live test notification to verify delivery."""

    notification_type = serializers.CharField(required=True)
    target_email = serializers.EmailField(required=False, allow_blank=True, default="")
    channels = serializers.ListField(
        child=serializers.CharField(),
        required=False,
        default=lambda: ["EMAIL", "IN_APP"],
    )


class PlatformBroadcastSerializer(serializers.Serializer):
    """Serializer for platform-wide or organization announcements."""

    title = serializers.CharField(max_length=255, required=True)
    message = serializers.CharField(required=True)
    severity = serializers.ChoiceField(
        choices=["INFO", "WARNING", "CRITICAL"],
        default="INFO",
    )
    organization_id = serializers.UUIDField(
        required=False,
        allow_null=True,
        default=None,
    )
    send_email = serializers.BooleanField(default=False)
