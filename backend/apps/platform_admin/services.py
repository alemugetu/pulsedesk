"""Services for platform administration foundation."""

from __future__ import annotations

import logging
from typing import Any

from platform_admin.constants import (
    PLATFORM_AUTH_SUCCESS_MSG,
    PLATFORM_STAFF_REQUIRED_MSG,
    PLATFORM_SUPERUSER_REQUIRED_MSG,
)
from platform_admin.exceptions import (
    PlatformPermissionDenied,
    PlatformSuperuserRequired,
)
from platform_admin.selectors import (
    get_platform_auth_context,
    is_platform_staff,
    is_platform_superuser,
)

logger = logging.getLogger(__name__)


class PlatformAuthService:
    """Service layer for platform authority verification."""

    @staticmethod
    def verify_platform_staff_access(user: Any) -> dict[str, Any]:
        """
        Verify that user holds platform staff or superuser authority.

        Raises:
            PlatformPermissionDenied: If user is not staff/superuser.
        """
        if not is_platform_staff(user):
            logger.warning(
                "Unauthorized platform staff access attempt by user=%s",
                getattr(user, "email", "anonymous"),
            )
            raise PlatformPermissionDenied(PLATFORM_STAFF_REQUIRED_MSG)

        context = get_platform_auth_context(user)
        logger.info(
            "Platform staff access verified for user=%s (is_staff=%s, is_superuser=%s)",
            context["email"],
            context["is_staff"],
            context["is_superuser"],
        )
        return {
            **context,
            "message": PLATFORM_AUTH_SUCCESS_MSG,
        }

    @staticmethod
    def verify_platform_superuser_access(user: Any) -> dict[str, Any]:
        """
        Verify that user holds platform superuser authority.

        Raises:
            PlatformSuperuserRequired: If user is not a superuser.
        """
        if not is_platform_superuser(user):
            logger.warning(
                "Unauthorized platform superuser access attempt by user=%s",
                getattr(user, "email", "anonymous"),
            )
            raise PlatformSuperuserRequired(PLATFORM_SUPERUSER_REQUIRED_MSG)

        context = get_platform_auth_context(user)
        logger.info(
            "Platform superuser access verified for user=%s",
            context["email"],
        )
        return {
            **context,
            "message": PLATFORM_AUTH_SUCCESS_MSG,
        }
