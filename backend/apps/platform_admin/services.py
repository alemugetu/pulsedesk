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


class PlatformOrganizationService:
    """Service layer for platform-level organization lifecycle control."""

    @staticmethod
    def suspend_organization(
        organization_id: str | Any,
        user: Any,
        reason: str = "",
        request: Any = None,
    ) -> dict[str, Any]:
        """
        Suspend an organization from active status.

        Requires platform staff authority.
        """
        from audit_logs.services import AuditLogService
        from organizations.models import Organization, OrganizationStatus
        from platform_admin.constants import (
            AUDIT_ACTION_ORG_SUSPENDED,
            ORG_SUSPEND_SUCCESS_MSG,
        )
        from platform_admin.selectors import get_platform_organization_detail
        from rest_framework.exceptions import NotFound, ValidationError

        try:
            org = Organization.objects.get(id=organization_id)
        except (Organization.DoesNotExist, ValueError):
            raise NotFound("Organization not found.") from None

        if org.status == OrganizationStatus.SUSPENDED:
            raise ValidationError({"detail": "Organization is already suspended."})

        if org.status == OrganizationStatus.ARCHIVED:
            raise ValidationError(
                {"detail": "Cannot suspend an archived organization."}
            )

        old_status = org.status
        org.status = OrganizationStatus.SUSPENDED
        org.save(update_fields=["status", "updated_at"])

        clean_reason = reason.strip() if reason else "Suspended by platform staff"
        AuditLogService.log(
            organization=org,
            action=AUDIT_ACTION_ORG_SUSPENDED,
            resource_type="organization",
            resource_id=str(org.id),
            actor=user,
            changes={
                "status": {"old": old_status, "new": OrganizationStatus.SUSPENDED},
                "reason": clean_reason,
            },
            request=request,
        )

        logger.info(
            "Organization %s (%s) suspended by platform staff user=%s. Reason: %s",
            org.id,
            org.name,
            getattr(user, "email", "unknown"),
            clean_reason,
        )

        detail = get_platform_organization_detail(org.id)
        return {**detail, "message": ORG_SUSPEND_SUCCESS_MSG}

    @staticmethod
    def reactivate_organization(
        organization_id: str | Any,
        user: Any,
        reason: str = "",
        request: Any = None,
    ) -> dict[str, Any]:
        """
        Reactivate a suspended organization back to active status.

        Requires platform staff authority.
        """
        from audit_logs.services import AuditLogService
        from organizations.models import Organization, OrganizationStatus
        from platform_admin.constants import (
            AUDIT_ACTION_ORG_REACTIVATED,
            ORG_REACTIVATE_SUCCESS_MSG,
        )
        from platform_admin.selectors import get_platform_organization_detail
        from rest_framework.exceptions import NotFound, ValidationError

        try:
            org = Organization.objects.get(id=organization_id)
        except (Organization.DoesNotExist, ValueError):
            raise NotFound("Organization not found.") from None

        if org.status != OrganizationStatus.SUSPENDED:
            raise ValidationError(
                {"detail": "Only suspended organizations can be reactivated."}
            )

        old_status = org.status
        org.status = OrganizationStatus.ACTIVE
        org.save(update_fields=["status", "updated_at"])

        clean_reason = reason.strip() if reason else "Reactivated by platform staff"
        AuditLogService.log(
            organization=org,
            action=AUDIT_ACTION_ORG_REACTIVATED,
            resource_type="organization",
            resource_id=str(org.id),
            actor=user,
            changes={
                "status": {"old": old_status, "new": OrganizationStatus.ACTIVE},
                "reason": clean_reason,
            },
            request=request,
        )

        logger.info(
            "Organization %s (%s) reactivated by platform staff user=%s. Reason: %s",
            org.id,
            org.name,
            getattr(user, "email", "unknown"),
            clean_reason,
        )

        detail = get_platform_organization_detail(org.id)
        return {**detail, "message": ORG_REACTIVATE_SUCCESS_MSG}

    @staticmethod
    def archive_organization(
        organization_id: str | Any,
        user: Any,
        reason: str = "",
        request: Any = None,
    ) -> dict[str, Any]:
        """
        Archive an organization.

        Requires platform staff authority.
        """
        from audit_logs.services import AuditLogService
        from organizations.models import Organization, OrganizationStatus
        from platform_admin.constants import (
            AUDIT_ACTION_ORG_ARCHIVED,
            ORG_ARCHIVE_SUCCESS_MSG,
        )
        from platform_admin.selectors import get_platform_organization_detail
        from rest_framework.exceptions import NotFound, ValidationError

        try:
            org = Organization.objects.get(id=organization_id)
        except (Organization.DoesNotExist, ValueError):
            raise NotFound("Organization not found.") from None

        if org.status == OrganizationStatus.ARCHIVED:
            raise ValidationError({"detail": "Organization is already archived."})

        old_status = org.status
        org.status = OrganizationStatus.ARCHIVED
        org.save(update_fields=["status", "updated_at"])

        clean_reason = reason.strip() if reason else "Archived by platform staff"
        AuditLogService.log(
            organization=org,
            action=AUDIT_ACTION_ORG_ARCHIVED,
            resource_type="organization",
            resource_id=str(org.id),
            actor=user,
            changes={
                "status": {"old": old_status, "new": OrganizationStatus.ARCHIVED},
                "reason": clean_reason,
            },
            request=request,
        )

        logger.info(
            "Organization %s (%s) archived by platform staff user=%s. Reason: %s",
            org.id,
            org.name,
            getattr(user, "email", "unknown"),
            clean_reason,
        )

        detail = get_platform_organization_detail(org.id)
        return {**detail, "message": ORG_ARCHIVE_SUCCESS_MSG}
