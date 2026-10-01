"""Serializers for platform administration foundation."""

from rest_framework import serializers


class PlatformAuthStatusSerializer(serializers.Serializer):
    """Serializer representing verified platform authority status."""

    user_id = serializers.UUIDField(read_only=True)
    email = serializers.EmailField(read_only=True)
    is_staff = serializers.BooleanField(read_only=True)
    is_superuser = serializers.BooleanField(read_only=True)
    message = serializers.CharField(read_only=True)
