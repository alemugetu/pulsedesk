"""Selectors for platform administration and authority checks."""

from typing import Any

from django.contrib.auth import get_user_model

User = get_user_model()


def is_platform_staff(user: Any) -> bool:
    """Return True if user is an authenticated, active platform staff member or superuser."""
    if not user or not getattr(user, "is_authenticated", False):
        return False
    if not getattr(user, "is_active", False):
        return False
    return bool(
        getattr(user, "is_staff", False) or getattr(user, "is_superuser", False)
    )


def is_platform_superuser(user: Any) -> bool:
    """Return True if user is an authenticated, active platform superuser."""
    if not user or not getattr(user, "is_authenticated", False):
        return False
    if not getattr(user, "is_active", False):
        return False
    return bool(getattr(user, "is_superuser", False))


def get_platform_auth_context(user: Any) -> dict[str, Any]:
    """
    Return clean platform authority context for the authenticated user.

    Does not expose sensitive internals.
    """
    return {
        "user_id": str(getattr(user, "id", "")),
        "email": getattr(user, "email", ""),
        "is_staff": is_platform_staff(user),
        "is_superuser": is_platform_superuser(user),
    }
