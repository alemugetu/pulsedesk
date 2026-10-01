"""Exceptions for platform administration."""

from rest_framework import status
from rest_framework.exceptions import APIException


class PlatformPermissionDenied(APIException):
    status_code = status.HTTP_403_FORBIDDEN
    default_detail = "You do not have platform-level administrative authority."
    default_code = "platform_permission_denied"


class PlatformSuperuserRequired(APIException):
    status_code = status.HTTP_403_FORBIDDEN
    default_detail = "Platform superuser authority is required for this action."
    default_code = "platform_superuser_required"
