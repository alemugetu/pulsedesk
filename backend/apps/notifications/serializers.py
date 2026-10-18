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
        read_only_fields: ClassVar[tuple[str, ...]] = ("id", "organization", "organization_name", "user")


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
