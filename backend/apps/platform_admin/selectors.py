"""Selectors for platform administration and authority checks."""

from typing import Any

from django.contrib.auth import get_user_model

User: Any = get_user_model()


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


def list_platform_organizations(
    *,
    search: str | None = None,
    status: str | None = None,
    ordering: str | None = "-created_at",
):
    """
    Query all organizations across tenants with member/incident count annotations.

    Supports search on name/slug and filtering by status.
    """
    from django.db.models import Count, Q
    from organizations.models import Organization

    qs = Organization.objects.annotate(
        members_count=Count("memberships", distinct=True),
        incidents_count=Count("incidents", distinct=True),
    )

    if status:
        qs = qs.filter(status=status.upper())

    if search:
        search_term = search.strip()
        qs = qs.filter(Q(name__icontains=search_term) | Q(slug__icontains=search_term))

    allowed_orderings = {
        "created_at",
        "-created_at",
        "name",
        "-name",
        "status",
        "-status",
        "members_count",
        "-members_count",
        "incidents_count",
        "-incidents_count",
    }
    if ordering and ordering in allowed_orderings:
        qs = qs.order_by(ordering)
    else:
        qs = qs.order_by("-created_at")

    return qs


def get_platform_organization_owner(organization) -> dict[str, Any] | None:
    """Retrieve the primary owner user of an organization."""
    owner_membership = (
        organization.memberships.filter(role__slug="organization-owner")
        .select_related("user")
        .first()
    )
    if owner_membership and owner_membership.user:
        user = owner_membership.user
        full_name = f"{user.first_name} {user.last_name}".strip() or user.email
        return {
            "id": str(user.id),
            "email": user.email,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "full_name": full_name,
        }
    return None


def get_platform_organization_detail(organization_id: str | Any) -> dict[str, Any]:
    """
    Retrieve full organization detail with owner, metrics, and recent audit logs.

    Raises:
        rest_framework.exceptions.NotFound if organization does not exist.
    """
    from audit_logs.models import AuditLog
    from django.db.models import Count
    from organizations.models import Organization
    from rest_framework.exceptions import NotFound

    try:
        org = Organization.objects.annotate(
            members_count=Count("memberships", distinct=True),
            incidents_count=Count("incidents", distinct=True),
        ).get(id=organization_id)
    except (Organization.DoesNotExist, ValueError):
        raise NotFound("Organization not found.") from None

    owner_data = get_platform_organization_owner(org)

    # Fetch recent audit logs for this organization
    recent_logs = []
    audit_qs = (
        AuditLog.objects.filter(organization=org)
        .select_related("actor")
        .order_by("-created_at")[:10]
    )
    for log in audit_qs:
        actor_email = log.actor.email if log.actor else "System"
        recent_logs.append(
            {
                "id": str(log.id),
                "action": log.action,
                "actor_email": actor_email,
                "resource_type": log.resource_type,
                "changes": log.changes,
                "created_at": log.created_at,
            }
        )

    return {
        "id": str(org.id),
        "name": org.name,
        "slug": org.slug,
        "status": org.status,
        "members_count": getattr(org, "members_count", 0),
        "incidents_count": getattr(org, "incidents_count", 0),
        "owner": owner_data,
        "recent_audit_logs": recent_logs,
        "created_at": org.created_at,
        "updated_at": org.updated_at,
    }


def get_platform_organization_metrics() -> dict[str, int]:
    """Return platform-wide organization aggregation metrics."""
    from organizations.models import Organization, OrganizationStatus

    total = Organization.objects.count()
    active = Organization.objects.filter(status=OrganizationStatus.ACTIVE).count()
    suspended = Organization.objects.filter(status=OrganizationStatus.SUSPENDED).count()
    archived = Organization.objects.filter(status=OrganizationStatus.ARCHIVED).count()

    return {
        "total": total,
        "active": active,
        "suspended": suspended,
        "archived": archived,
    }


def list_platform_administrators(
    *,
    search: str | None = None,
    role: str | None = None,
    is_active: bool | None = None,
    ordering: str | None = "-created_at",
):
    """
    Query all platform staff and superusers.

    Filters by search (email, first_name, last_name), role ('superuser', 'staff'),
    and active status.
    """
    from django.db.models import Q

    qs = User.objects.filter(Q(is_staff=True) | Q(is_superuser=True))

    if search:
        search_term = search.strip()
        qs = qs.filter(
            Q(email__icontains=search_term)
            | Q(first_name__icontains=search_term)
            | Q(last_name__icontains=search_term)
        )

    if role:
        normalized_role = role.lower()
        if normalized_role == "superuser":
            qs = qs.filter(is_superuser=True)
        elif normalized_role == "staff":
            qs = qs.filter(is_staff=True, is_superuser=False)

    if is_active is not None:
        qs = qs.filter(is_active=is_active)

    allowed_orderings = {
        "created_at",
        "-created_at",
        "email",
        "-email",
        "last_login",
        "-last_login",
    }
    if ordering and ordering in allowed_orderings:
        qs = qs.order_by(ordering)
    else:
        qs = qs.order_by("-created_at")

    return qs


def get_platform_administrator_detail(user_id: str | Any):
    """
    Retrieve single platform administrator by UUID.

    Raises NotFound if the user does not exist or does not hold platform authority.
    """
    from rest_framework.exceptions import NotFound

    try:
        user = User.objects.get(id=user_id)
    except (User.DoesNotExist, ValueError):
        raise NotFound("Platform administrator not found.") from None

    if not (user.is_staff or user.is_superuser):
        raise NotFound("Platform administrator not found.")

    return user


def get_platform_administrator_metrics() -> dict[str, int]:
    """Return platform administrator aggregate counts."""
    from django.db.models import Q

    admin_qs = User.objects.filter(Q(is_staff=True) | Q(is_superuser=True))
    total_admins = admin_qs.count()
    superusers = admin_qs.filter(is_superuser=True).count()
    staff_only = admin_qs.filter(is_staff=True, is_superuser=False).count()
    active_admins = admin_qs.filter(is_active=True).count()

    return {
        "total_admins": total_admins,
        "superusers": superusers,
        "staff": staff_only,
        "active": active_admins,
    }
