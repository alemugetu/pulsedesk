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

    @staticmethod
    def unarchive_organization(
        organization_id: str | Any,
        user: Any,
        reason: str = "",
        request: Any = None,
    ) -> dict[str, Any]:
        """
        Restore an archived organization back to active status.

        Requires platform staff authority.
        """
        from audit_logs.services import AuditLogService
        from organizations.models import Organization, OrganizationStatus
        from platform_admin.constants import (
            AUDIT_ACTION_ORG_UNARCHIVED,
            ORG_UNARCHIVE_SUCCESS_MSG,
        )
        from platform_admin.selectors import get_platform_organization_detail
        from rest_framework.exceptions import NotFound, ValidationError

        try:
            org = Organization.objects.get(id=organization_id)
        except (Organization.DoesNotExist, ValueError):
            raise NotFound("Organization not found.") from None

        if org.status != OrganizationStatus.ARCHIVED:
            raise ValidationError(
                {"detail": "Only archived organizations can be unarchived."}
            )

        old_status = org.status
        org.status = OrganizationStatus.ACTIVE
        org.save(update_fields=["status", "updated_at"])

        clean_reason = (
            reason.strip() if reason else "Restored from archive by platform staff"
        )
        AuditLogService.log(
            organization=org,
            action=AUDIT_ACTION_ORG_UNARCHIVED,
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
            "Organization %s (%s) unarchived by platform staff user=%s. Reason: %s",
            org.id,
            org.name,
            getattr(user, "email", "unknown"),
            clean_reason,
        )

        detail = get_platform_organization_detail(org.id)
        return {**detail, "message": ORG_UNARCHIVE_SUCCESS_MSG}



class PlatformAdminService:
    """Service layer for platform administrator lifecycle and authority management."""

    @staticmethod
    def create_or_promote_administrator(
        *,
        email: str,
        password: str = "",
        first_name: str = "",
        last_name: str = "",
        is_superuser: bool = False,
        operator_user: Any,
    ) -> dict[str, Any]:
        """
        Provision or promote an administrator.

        Requires platform superuser authority.
        """
        import secrets

        from django.contrib.auth import get_user_model
        from django.utils import timezone
        from platform_admin.constants import (
            ADMIN_CREATE_SUCCESS_MSG,
            AUDIT_ACTION_ADMIN_CREATED,
            AUDIT_ACTION_ADMIN_PROMOTED,
        )
        from rest_framework.exceptions import ValidationError

        User: Any = get_user_model()
        clean_email = email.strip().lower()

        if not clean_email:
            raise ValidationError({"email": ["Email is required."]})

        user = User.objects.filter(email=clean_email).first()

        if user:
            # Promote existing user
            action = AUDIT_ACTION_ADMIN_PROMOTED
            user.is_staff = True
            if is_superuser:
                user.is_superuser = True
            user.is_active = True
            if not user.email_verified_at:
                user.email_verified_at = timezone.now()
            if first_name and not user.first_name:
                user.first_name = first_name
            if last_name and not user.last_name:
                user.last_name = last_name

            update_fields = [
                "is_staff",
                "is_superuser",
                "is_active",
                "email_verified_at",
                "first_name",
                "last_name",
                "updated_at",
            ]
            if password:
                user.set_password(password)
                update_fields.append("password")

            user.save(update_fields=update_fields)
        else:
            # Provision new administrator account
            action = AUDIT_ACTION_ADMIN_CREATED
            raw_password = password if password else secrets.token_urlsafe(24)
            user = User.objects.create_user(
                email=clean_email,
                password=raw_password,
                first_name=first_name,
                last_name=last_name,
                is_staff=True,
                is_superuser=is_superuser,
                is_active=True,
                email_verified_at=timezone.now(),
            )

        logger.info(
            "Platform administrator %s (is_staff=%s, is_superuser=%s) by operator %s (%s)",
            action,
            user.is_staff,
            user.is_superuser,
            getattr(operator_user, "email", "unknown"),
            user.email,
        )

        return {
            "id": str(user.id),
            "email": user.email,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "is_staff": user.is_staff,
            "is_superuser": user.is_superuser,
            "is_active": user.is_active,
            "last_login": user.last_login,
            "created_at": user.created_at,
            "message": ADMIN_CREATE_SUCCESS_MSG,
        }

    @staticmethod
    def update_administrator_role(
        target_user_id: str | Any,
        *,
        is_superuser: bool | None = None,
        is_staff: bool | None = None,
        is_active: bool | None = None,
        operator_user: Any,
    ) -> dict[str, Any]:
        """
        Update platform administrator role or active status.

        Enforces anti-lockout invariant (cannot demote oneself; at least one superuser must exist).
        """
        from django.contrib.auth import get_user_model
        from platform_admin.constants import (
            ADMIN_LAST_SUPERUSER_ERROR_MSG,
            ADMIN_SELF_DEMOTION_ERROR_MSG,
            ADMIN_UPDATE_SUCCESS_MSG,
            AUDIT_ACTION_ADMIN_DEMOTED,
            AUDIT_ACTION_ADMIN_PROMOTED,
        )
        from rest_framework.exceptions import NotFound, ValidationError

        User: Any = get_user_model()

        try:
            target_user = User.objects.get(id=target_user_id)
        except (User.DoesNotExist, ValueError):
            raise NotFound("Platform administrator not found.") from None

        # Anti-self-lockout check
        is_self = str(operator_user.id) == str(target_user.id)
        if is_self:
            if is_superuser is False and target_user.is_superuser:
                raise ValidationError({"detail": ADMIN_SELF_DEMOTION_ERROR_MSG})
            if is_staff is False and target_user.is_staff:
                raise ValidationError({"detail": ADMIN_SELF_DEMOTION_ERROR_MSG})
            if is_active is False and target_user.is_active:
                raise ValidationError({"detail": ADMIN_SELF_DEMOTION_ERROR_MSG})

        # Anti-last-superuser-lockout check
        will_lose_superuser = target_user.is_superuser and (
            is_superuser is False or is_active is False or is_staff is False
        )
        if will_lose_superuser:
            remaining_superusers = (
                User.objects.filter(is_superuser=True, is_active=True)
                .exclude(id=target_user.id)
                .count()
            )
            if remaining_superusers == 0:
                raise ValidationError({"detail": ADMIN_LAST_SUPERUSER_ERROR_MSG})

        update_fields = ["updated_at"]

        if is_superuser is not None:
            target_user.is_superuser = is_superuser
            if is_superuser:
                target_user.is_staff = True
            update_fields.extend(["is_superuser", "is_staff"])

        if is_staff is not None:
            target_user.is_staff = is_staff
            if not is_staff:
                target_user.is_superuser = False
            update_fields.extend(["is_staff", "is_superuser"])

        if is_active is not None:
            target_user.is_active = is_active
            update_fields.append("is_active")

        target_user.save(update_fields=list(set(update_fields)))

        action = (
            AUDIT_ACTION_ADMIN_PROMOTED
            if target_user.is_superuser
            else AUDIT_ACTION_ADMIN_DEMOTED
        )
        logger.info(
            "Platform administrator %s updated by operator %s (%s). Current: is_staff=%s, is_superuser=%s, is_active=%s",
            action,
            getattr(operator_user, "email", "unknown"),
            target_user.email,
            target_user.is_staff,
            target_user.is_superuser,
            target_user.is_active,
        )

        return {
            "id": str(target_user.id),
            "email": target_user.email,
            "first_name": target_user.first_name,
            "last_name": target_user.last_name,
            "is_staff": target_user.is_staff,
            "is_superuser": target_user.is_superuser,
            "is_active": target_user.is_active,
            "last_login": target_user.last_login,
            "created_at": target_user.created_at,
            "message": ADMIN_UPDATE_SUCCESS_MSG,
        }

    @staticmethod
    def deactivate_administrator(
        target_user_id: str | Any,
        *,
        operator_user: Any,
        reason: str = "",
    ) -> dict[str, Any]:
        """
        Revoke administrator privileges and deactivate account.

        Enforces anti-lockout rules.
        """
        from django.contrib.auth import get_user_model
        from platform_admin.constants import (
            ADMIN_DEACTIVATE_SUCCESS_MSG,
            ADMIN_LAST_SUPERUSER_ERROR_MSG,
            ADMIN_SELF_DEMOTION_ERROR_MSG,
            AUDIT_ACTION_ADMIN_DEACTIVATED,
        )
        from rest_framework.exceptions import NotFound, ValidationError

        User: Any = get_user_model()

        try:
            target_user = User.objects.get(id=target_user_id)
        except (User.DoesNotExist, ValueError):
            raise NotFound("Platform administrator not found.") from None

        if str(operator_user.id) == str(target_user.id):
            raise ValidationError({"detail": ADMIN_SELF_DEMOTION_ERROR_MSG})

        if target_user.is_superuser:
            remaining_superusers = (
                User.objects.filter(is_superuser=True, is_active=True)
                .exclude(id=target_user.id)
                .count()
            )
            if remaining_superusers == 0:
                raise ValidationError({"detail": ADMIN_LAST_SUPERUSER_ERROR_MSG})

        target_user.is_staff = False
        target_user.is_superuser = False
        target_user.is_active = False
        target_user.save(
            update_fields=["is_staff", "is_superuser", "is_active", "updated_at"]
        )

        logger.info(
            "Platform administrator %s deactivated by operator %s (%s). Reason: %s",
            AUDIT_ACTION_ADMIN_DEACTIVATED,
            getattr(operator_user, "email", "unknown"),
            target_user.email,
            reason or "No reason provided",
        )

        return {
            "id": str(target_user.id),
            "email": target_user.email,
            "first_name": target_user.first_name,
            "last_name": target_user.last_name,
            "is_staff": target_user.is_staff,
            "is_superuser": target_user.is_superuser,
            "is_active": target_user.is_active,
            "last_login": target_user.last_login,
            "created_at": target_user.created_at,
            "message": ADMIN_DEACTIVATE_SUCCESS_MSG,
        }


# Re-export PlatformHealthService for convenience
from platform_admin.health_services import PlatformHealthService  # noqa: E402

__all__ = [
    "PlatformAuthService",
    "PlatformOrganizationService",
    "PlatformAdminService",
    "PlatformHealthService",
]
