"""
Platform-level permission classes for PulseDesk.

These permissions operate strictly across organizations at the platform level
and evaluate Django User authority (is_staff, is_superuser).
They are completely decoupled from tenant-scoped RBAC (Organization, Membership,
Role, Permission).
"""

from rest_framework import permissions
from rest_framework.request import Request
from rest_framework.views import APIView


class IsPlatformStaff(permissions.BasePermission):
    """
    Allows access only to authenticated, active platform staff or superusers.

    Tenant roles (Owner, Admin, Member) do NOT grant access unless the user
    is independently marked with is_staff=True.
    """

    message = "Platform staff authority is required to access this resource."

    def has_permission(self, request: Request, view: APIView) -> bool:
        user = getattr(request, "user", None)
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and (
                getattr(user, "is_staff", False) or getattr(user, "is_superuser", False)
            )
        )


class IsPlatformSuperuser(permissions.BasePermission):
    """
    Allows access only to authenticated, active platform superusers.

    Standard platform staff (is_staff=True, is_superuser=False) and tenant users
    are denied access.
    """

    message = "Platform superuser authority is required to access this resource."

    def has_permission(self, request: Request, view: APIView) -> bool:
        user = getattr(request, "user", None)
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and getattr(user, "is_superuser", False)
        )
