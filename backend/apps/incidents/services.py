from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils import timezone
from incidents.models import (
    Incident,
    IncidentCategory,
    IncidentPriority,
    IncidentStatus,
    IncidentWatcher,
)
from incidents.selectors import get_category
from organizations.models import Membership, MembershipStatus, Organization
from organizations.selectors import user_has_permission
from rest_framework.exceptions import ValidationError


class IncidentValidationError(ValidationError):
    """Validation error that preserves a stable error code."""

    def __init__(self, detail=None, code=None):
        super().__init__(detail=detail, code=code)
        self.code = code


ALLOWED_TRANSITIONS = {
    IncidentStatus.OPEN: {IncidentStatus.ACKNOWLEDGED},
    IncidentStatus.ACKNOWLEDGED: {IncidentStatus.IN_PROGRESS},
    IncidentStatus.IN_PROGRESS: {IncidentStatus.RESOLVED},
    IncidentStatus.RESOLVED: {IncidentStatus.CLOSED},
    IncidentStatus.CLOSED: set(),
}

REQUIRED_PERMISSIONS_FOR_STATUS = {
    IncidentStatus.ACKNOWLEDGED: "incident.update",
    IncidentStatus.IN_PROGRESS: "incident.update",
    IncidentStatus.RESOLVED: "incident.resolve",
    IncidentStatus.CLOSED: "incident.close",
}


class CategoryService:
    """Business logic for Incident Categories."""

    @staticmethod
    def generate_unique_slug(
        organization: Organization, name: str, slug: str | None = None
    ) -> str:
        base_slug = IncidentCategory.normalize_slug(slug or name)
        if not base_slug:
            raise IncidentValidationError(
                {"slug": ["A valid category slug could not be generated."]},
                code="invalid_slug",
            )

        candidate = base_slug
        counter = 1
        while IncidentCategory.objects.filter(
            organization=organization, slug=candidate
        ).exists():
            candidate = f"{base_slug}-{counter}"
            counter += 1
        return candidate

    @staticmethod
    @transaction.atomic
    def create_category(
        organization: Organization,
        name: str,
        slug: str | None = None,
        description: str = "",
    ) -> IncidentCategory:
        clean_name = name.strip() if name else ""
        if not clean_name:
            raise IncidentValidationError(
                {"name": ["Category name is required."]},
                code="invalid_name",
            )

        if IncidentCategory.objects.filter(
            organization=organization, name__iexact=clean_name
        ).exists():
            raise IncidentValidationError(
                {
                    "name": [
                        "A category with this name already exists in this organization."
                    ]
                },
                code="duplicate_name",
            )

        unique_slug = CategoryService.generate_unique_slug(
            organization, clean_name, slug
        )

        return IncidentCategory.objects.create(
            organization=organization,
            name=clean_name,
            slug=unique_slug,
            description=description.strip() if description else "",
            is_active=True,
        )

    @staticmethod
    @transaction.atomic
    def update_category(
        category: IncidentCategory,
        name: str | None = None,
        description: str | None = None,
        is_active: bool | None = None,
    ) -> IncidentCategory:
        if name is not None:
            clean_name = name.strip()
            if not clean_name:
                raise IncidentValidationError(
                    {"name": ["Category name cannot be empty."]},
                    code="invalid_name",
                )
            if (
                IncidentCategory.objects.filter(
                    organization=category.organization, name__iexact=clean_name
                )
                .exclude(id=category.id)
                .exists()
            ):
                raise IncidentValidationError(
                    {
                        "name": [
                            "A category with this name already exists in this organization."
                        ]
                    },
                    code="duplicate_name",
                )
            category.name = clean_name

        if description is not None:
            category.description = description.strip()

        if is_active is not None:
            category.is_active = is_active

        category.save()
        return category


class IncidentService:
    """Business logic for Incident management."""

    @staticmethod
    def generate_next_incident_number(organization: Organization) -> str:
        """
        Generate sequential incident number INC-000001 per organization.
        Must be called within an atomic block.
        """
        Organization.objects.select_for_update().get(id=organization.id)
        count = Incident.objects.filter(organization=organization).count()
        next_num = count + 1

        candidate = f"INC-{next_num:06d}"
        while Incident.objects.filter(
            organization=organization, incident_number=candidate
        ).exists():
            next_num += 1
            candidate = f"INC-{next_num:06d}"

        return candidate

    @staticmethod
    @transaction.atomic
    def create_incident(
        organization: Organization,
        reporter_user,
        title: str,
        description: str = "",
        category_id: str | None = None,
        priority: str = IncidentPriority.P3,
        assignee_membership_id: str | None = None,
        sla_policy_id: str | None = None,
    ) -> Incident:
        clean_title = title.strip() if title else ""
        if not clean_title:
            raise IncidentValidationError(
                {"title": ["Incident title is required."]},
                code="invalid_title",
            )

        try:
            Membership.objects.get(
                user=reporter_user,
                organization=organization,
                status=MembershipStatus.ACTIVE,
            )
        except Membership.DoesNotExist:
            raise IncidentValidationError(
                {
                    "reporter": [
                        "Reporter must be an active member of this organization."
                    ]
                },
                code="invalid_reporter",
            ) from None

        category = None
        if category_id:
            category = get_category(organization, category_id)
            if not category or not category.is_active:
                raise IncidentValidationError(
                    {
                        "category": [
                            "Category does not belong to this organization or is inactive."
                        ]
                    },
                    code="invalid_category",
                )

        assignee_membership = None
        if assignee_membership_id:
            try:
                assignee_membership = Membership.objects.get(
                    id=assignee_membership_id,
                    organization=organization,
                    status=MembershipStatus.ACTIVE,
                )
            except (
                Membership.DoesNotExist,
                DjangoValidationError,
                TypeError,
                ValueError,
            ):
                raise IncidentValidationError(
                    {
                        "assignee": [
                            "Assignee must be an active member of this organization."
                        ]
                    },
                    code="invalid_assignee",
                ) from None

        if priority not in IncidentPriority.values:
            raise IncidentValidationError(
                {"priority": [f"Invalid priority choice '{priority}'."]},
                code="invalid_priority",
            )

        incident_number = IncidentService.generate_next_incident_number(organization)

        incident = Incident.objects.create(
            organization=organization,
            incident_number=incident_number,
            title=clean_title,
            description=description.strip() if description else "",
            status=IncidentStatus.OPEN,
            priority=priority,
            category=category,
            reporter=reporter_user,
            assignee=assignee_membership,
            resolved_at=None,
        )

        from sla.services import SLACalculationService

        SLACalculationService.calculate_incident_sla(
            incident, sla_policy_id=sla_policy_id
        )

        # Audit log
        from audit_logs.models import AuditAction
        from audit_logs.services import AuditLogService

        AuditLogService.log(
            organization=organization,
            actor=reporter_user,
            action=AuditAction.INCIDENT_CREATED,
            resource_type="incident",
            resource_id=str(incident.id),
            changes={
                "incident_number": incident.incident_number,
                "title": incident.title,
                "priority": incident.priority,
                "status": incident.status,
            },
        )

        from realtime.services import RealtimeEventService

        RealtimeEventService.publish_incident_created(incident)

        return incident

    @staticmethod
    @transaction.atomic
    def update_incident(
        incident: Incident,
        actor_membership: Membership,
        title: str | None = None,
        description: str | None = None,
        category_id: str | None = None,
        priority: str | None = None,
    ) -> Incident:
        if not user_has_permission(
            actor_membership.user, incident.organization, "incident.update"
        ):
            raise IncidentValidationError(
                {"detail": "You do not have permission to update incidents."},
                code="permission_denied",
            )

        changes: dict = {}

        if title is not None:
            clean_title = title.strip()
            if not clean_title:
                raise IncidentValidationError(
                    {"title": ["Incident title cannot be empty."]},
                    code="invalid_title",
                )
            if clean_title != incident.title:
                changes["old_title"] = incident.title
                changes["new_title"] = clean_title
            incident.title = clean_title

        if description is not None:
            incident.description = description.strip()

        if category_id is not None:
            if category_id == "" or category_id is None:
                incident.category = None
            else:
                cat = get_category(incident.organization, category_id)
                if not cat or not cat.is_active:
                    raise IncidentValidationError(
                        {
                            "category": [
                                "Category does not belong to this organization or is inactive."
                            ]
                        },
                        code="invalid_category",
                    )
                incident.category = cat

        if priority is not None:
            if priority not in IncidentPriority.values:
                raise IncidentValidationError(
                    {"priority": [f"Invalid priority choice '{priority}'."]},
                    code="invalid_priority",
                )
            if priority != incident.priority:
                changes["old_priority"] = incident.priority
                changes["new_priority"] = priority
            incident.priority = priority

        incident.save()

        # Audit log — emit priority_changed if priority changed, else generic updated
        from audit_logs.models import AuditAction
        from audit_logs.services import AuditLogService

        if "old_priority" in changes:
            AuditLogService.log(
                organization=incident.organization,
                actor=actor_membership.user,
                action=AuditAction.INCIDENT_PRIORITY_CHANGED,
                resource_type="incident",
                resource_id=str(incident.id),
                changes=changes,
            )
        else:
            AuditLogService.log(
                organization=incident.organization,
                actor=actor_membership.user,
                action=AuditAction.INCIDENT_UPDATED,
                resource_type="incident",
                resource_id=str(incident.id),
                changes=changes,
            )

        from realtime.services import RealtimeEventService

        RealtimeEventService.publish_incident_updated(incident)

        if "old_priority" in changes:
            try:
                IncidentWatcherService.notify_watchers(
                    incident=incident,
                    notification_type="INCIDENT_UPDATED",
                    title=f"Incident {incident.incident_number} priority changed",
                    message=f"Priority updated from {changes['old_priority']} to {incident.priority}",
                    exclude_user=actor_membership.user,
                )
            except Exception:  # noqa: BLE001
                pass

        return incident

    @staticmethod
    @transaction.atomic
    def assign_incident(
        incident: Incident,
        actor_membership: Membership,
        assignee_membership: Membership | None,
    ) -> Incident:
        if not user_has_permission(
            actor_membership.user, incident.organization, "incident.assign"
        ):
            raise IncidentValidationError(
                {"detail": "You do not have permission to assign incidents."},
                code="permission_denied",
            )

        if assignee_membership is not None and (
            assignee_membership.organization != incident.organization
            or assignee_membership.status != MembershipStatus.ACTIVE
        ):
            raise IncidentValidationError(
                {
                    "assignee": [
                        "Assignee must be an active member of this organization."
                    ]
                },
                code="invalid_assignee",
            )

        old_assignee_id = str(incident.assignee_id) if incident.assignee_id else None
        incident.assignee = assignee_membership
        incident.save()

        # Audit log
        from audit_logs.models import AuditAction
        from audit_logs.services import AuditLogService

        AuditLogService.log(
            organization=incident.organization,
            actor=actor_membership.user,
            action=AuditAction.INCIDENT_ASSIGNED,
            resource_type="incident",
            resource_id=str(incident.id),
            changes={
                "previous_assignee_id": old_assignee_id,
                "new_assignee_id": (
                    str(assignee_membership.id) if assignee_membership else None
                ),
            },
        )

        from realtime.services import RealtimeEventService

        RealtimeEventService.publish_incident_assigned(
            incident, str(assignee_membership.id) if assignee_membership else None
        )

        try:
            assignee_name = (
                assignee_membership.user.email if assignee_membership else "Unassigned"
            )
            IncidentWatcherService.notify_watchers(
                incident=incident,
                notification_type="INCIDENT_ASSIGNED",
                title=f"Incident {incident.incident_number} assignment updated",
                message=f"Incident assigned to {assignee_name}",
                exclude_user=actor_membership.user,
            )
        except Exception:  # noqa: BLE001
            pass

        return incident

    @staticmethod
    @transaction.atomic
    def transition_incident_status(
        incident: Incident,
        actor_membership: Membership,
        new_status: str,
    ) -> Incident:
        old_status = incident.status

        if new_status == incident.status:
            return incident

        if new_status not in IncidentStatus.values:
            raise IncidentValidationError(
                {"status": [f"Invalid status choice '{new_status}'."]},
                code="invalid_status",
            )

        allowed = ALLOWED_TRANSITIONS.get(incident.status, set())
        if new_status not in allowed:
            raise IncidentValidationError(
                {
                    "status": [
                        f"Cannot transition incident status from {incident.status} to {new_status}."
                    ]
                },
                code="invalid_status_transition",
            )

        required_perm = REQUIRED_PERMISSIONS_FOR_STATUS.get(
            new_status, "incident.update"
        )
        if not user_has_permission(
            actor_membership.user, incident.organization, required_perm
        ):
            raise IncidentValidationError(
                {
                    "detail": f"You do not have permission to perform '{required_perm}' on this incident."
                },
                code="permission_denied",
            )

        incident.status = new_status
        if (
            new_status in {IncidentStatus.RESOLVED, IncidentStatus.CLOSED}
            and incident.resolved_at is None
        ):
            incident.resolved_at = timezone.now()

        incident.save()

        from sla.services import SLACalculationService

        if new_status == IncidentStatus.ACKNOWLEDGED:
            sla_record = SLACalculationService.complete_response_sla(incident)
            if sla_record:
                incident.sla = sla_record
        elif new_status == IncidentStatus.RESOLVED:
            sla_record = SLACalculationService.complete_resolution_sla(incident)
            if sla_record:
                incident.sla = sla_record

        # Audit log — use specific action for resolved/closed states
        from audit_logs.models import AuditAction
        from audit_logs.services import AuditLogService

        _status_action_map = {
            IncidentStatus.RESOLVED: AuditAction.INCIDENT_RESOLVED,
            IncidentStatus.CLOSED: AuditAction.INCIDENT_CLOSED,
        }
        audit_action = _status_action_map.get(
            new_status, AuditAction.INCIDENT_STATUS_CHANGED
        )
        AuditLogService.log(
            organization=incident.organization,
            actor=actor_membership.user,
            action=audit_action,
            resource_type="incident",
            resource_id=str(incident.id),
            changes={"old_status": old_status, "new_status": new_status},
        )

        from realtime.services import RealtimeEventService

        RealtimeEventService.publish_incident_status_changed(
            incident, old_status, new_status
        )

        try:
            IncidentWatcherService.notify_watchers(
                incident=incident,
                notification_type="INCIDENT_UPDATED",
                title=f"Incident {incident.incident_number} status changed to {new_status}",
                message=f"Status transitioned from {old_status} to {new_status}",
                exclude_user=actor_membership.user,
            )
        except Exception:  # noqa: BLE001
            pass

        return incident


class IncidentWatcherService:
    """Business logic for Incident Watchers / Subscribers."""

    @staticmethod
    def get_watchers(incident: Incident):
        """Return all active watchers for an incident."""
        return (
            incident.watchers.select_related("user")
            .filter(organization=incident.organization)
            .order_by("-created_at")
        )

    @staticmethod
    def is_watching(incident: Incident, user) -> bool:
        """Check if a user is actively watching an incident."""
        if not user or not user.is_authenticated:
            return False
        return incident.watchers.filter(
            user=user, organization=incident.organization
        ).exists()

    @staticmethod
    @transaction.atomic
    def add_watcher(incident: Incident, user, actor=None) -> IncidentWatcher:
        """Add a user as a watcher of the incident."""
        is_member = Membership.objects.filter(
            user=user,
            organization=incident.organization,
            status=MembershipStatus.ACTIVE,
        ).exists()
        if not is_member:
            raise IncidentValidationError(
                {"user": ["User must be an active member of this organization."]},
                code="invalid_watcher",
            )

        watcher, created = IncidentWatcher.objects.get_or_create(
            incident=incident,
            user=user,
            defaults={"organization": incident.organization},
        )

        if created:
            from audit_logs.models import AuditAction
            from audit_logs.services import AuditLogService

            AuditLogService.log(
                organization=incident.organization,
                actor=actor or user,
                action=AuditAction.INCIDENT_WATCHED,
                resource_type="incident",
                resource_id=str(incident.id),
                changes={
                    "user_id": str(user.id),
                    "user_email": user.email,
                },
            )

        return watcher

    @staticmethod
    @transaction.atomic
    def remove_watcher(incident: Incident, user, actor=None) -> bool:
        """Remove a user from watchers of the incident."""
        deleted_count, _ = IncidentWatcher.objects.filter(
            incident=incident,
            user=user,
            organization=incident.organization,
        ).delete()

        if deleted_count > 0:
            from audit_logs.models import AuditAction
            from audit_logs.services import AuditLogService

            AuditLogService.log(
                organization=incident.organization,
                actor=actor or user,
                action=AuditAction.INCIDENT_UNWATCHED,
                resource_type="incident",
                resource_id=str(incident.id),
                changes={
                    "user_id": str(user.id),
                    "user_email": user.email,
                },
            )
            return True
        return False

    @staticmethod
    def notify_watchers(
        incident: Incident,
        notification_type: str,
        title: str,
        message: str,
        severity: str = "INFO",
        exclude_user=None,
        is_internal: bool = False,
    ) -> None:
        """
        Notify all watchers of the incident, respecting internal note visibility.
        """
        watchers = incident.watchers.select_related("user").filter(
            organization=incident.organization
        )

        from notifications.services import NotificationService
        from organizations.selectors import user_has_permission

        for w in watchers:
            if exclude_user and w.user_id == exclude_user.id:
                continue

            if is_internal and not user_has_permission(
                w.user, incident.organization, "incident.view_internal_notes"
            ):
                continue

            try:
                NotificationService.notify(
                    recipient=w.user,
                    notification_type=notification_type,
                    title=title,
                    message=message,
                    organization=incident.organization,
                    severity=severity,
                    incident_id=str(incident.id),
                )
            except Exception:  # noqa: BLE001
                pass

