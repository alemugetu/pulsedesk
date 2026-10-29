from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from incidents.models import (
    CustomFieldDefinition,
    CustomFieldType,
    Incident,
    IncidentCategory,
    IncidentImpact,
    IncidentPriority,
    IncidentRelationship,
    IncidentRelationshipType,
    IncidentStatus,
    IncidentTemplate,
    IncidentUrgency,
    IncidentWatcher,
    RecurringFrequency,
    RecurringIncidentSchedule,
    calculate_priority_from_matrix,
)
from incidents.selectors import get_category
from organizations.models import Membership, MembershipStatus, Organization
from organizations.selectors import user_has_permission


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
    def generate_unique_slug(organization: Organization, name: str, slug: str | None = None) -> str:
        base_slug = IncidentCategory.normalize_slug(slug or name)
        if not base_slug:
            raise IncidentValidationError(
                {"slug": ["A valid category slug could not be generated."]},
                code="invalid_slug",
            )

        candidate = base_slug
        counter = 1
        while IncidentCategory.objects.filter(organization=organization, slug=candidate).exists():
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
                {"name": ["A category with this name already exists in this organization."]},
                code="duplicate_name",
            )

        unique_slug = CategoryService.generate_unique_slug(organization, clean_name, slug)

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
                    {"name": ["A category with this name already exists in this organization."]},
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
        impact: str | None = None,
        urgency: str | None = None,
        custom_fields: dict | None = None,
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
                {"reporter": ["Reporter must be an active member of this organization."]},
                code="invalid_reporter",
            ) from None

        category = None
        if category_id:
            category = get_category(organization, category_id)
            if not category or not category.is_active:
                raise IncidentValidationError(
                    {"category": ["Category does not belong to this organization or is inactive."]},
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
                    {"assignee": ["Assignee must be an active member of this organization."]},
                    code="invalid_assignee",
                ) from None

        if impact:
            if impact not in IncidentImpact.values:
                raise IncidentValidationError(
                    {"impact": [f"Invalid impact choice '{impact}'."]},
                    code="invalid_impact",
                )
        if urgency:
            if urgency not in IncidentUrgency.values:
                raise IncidentValidationError(
                    {"urgency": [f"Invalid urgency choice '{urgency}'."]},
                    code="invalid_urgency",
                )

        # Automatic priority calculation from ITIL Impact x Urgency matrix
        if impact and urgency and (priority == IncidentPriority.P3 or not priority):
            priority = calculate_priority_from_matrix(impact, urgency)

        if priority not in IncidentPriority.values:
            raise IncidentValidationError(
                {"priority": [f"Invalid priority choice '{priority}'."]},
                code="invalid_priority",
            )

        validated_custom_fields = (
            CustomFieldService.validate_custom_fields(organization, custom_fields)
            if custom_fields
            else {}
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
            impact=impact,
            urgency=urgency,
            custom_fields=validated_custom_fields,
        )

        from sla.services import SLACalculationService

        SLACalculationService.calculate_incident_sla(incident, sla_policy_id=sla_policy_id)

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
    def clone_incident(
        source_incident: Incident,
        actor_user,
        title: str | None = None,
        description: str | None = None,
        category_id: str | None = None,
        priority: str | None = None,
        copy_assignee: bool = False,
        sla_policy_id: str | None = None,
        impact: str | None = None,
        urgency: str | None = None,
        custom_fields: dict | None = None,
    ) -> Incident:
        """
        Deep-clone an existing incident, generating a fresh sequential incident number,
        resetting status to OPEN, and recording an INCIDENT_CLONED audit log.
        """
        organization = source_incident.organization

        try:
            Membership.objects.get(
                user=actor_user,
                organization=organization,
                status=MembershipStatus.ACTIVE,
            )
        except Membership.DoesNotExist:
            raise IncidentValidationError(
                {"reporter": ["Actor must be an active member of this organization."]},
                code="invalid_actor",
            ) from None

        if not user_has_permission(actor_user, organization, "incident.create"):
            raise IncidentValidationError(
                {"detail": "You do not have permission to create or clone incidents."},
                code="permission_denied",
            )

        clean_title = title.strip() if title else f"Clone: {source_incident.title}"
        if not clean_title:
            raise IncidentValidationError(
                {"title": ["Incident title is required."]},
                code="invalid_title",
            )

        clean_desc = (
            description.strip() if description is not None else (source_incident.description or "")
        )

        final_impact = impact if impact is not None else source_incident.impact
        final_urgency = urgency if urgency is not None else source_incident.urgency

        if priority is not None:
            final_priority = priority
        elif final_impact and final_urgency:
            final_priority = calculate_priority_from_matrix(final_impact, final_urgency)
        else:
            final_priority = source_incident.priority

        if final_priority not in IncidentPriority.values:
            raise IncidentValidationError(
                {"priority": [f"Invalid priority choice '{final_priority}'."]},
                code="invalid_priority",
            )

        if category_id is not None:
            if category_id == "" or category_id is None:
                category = None
            else:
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
        else:
            category = source_incident.category

        assignee = None
        if copy_assignee and source_incident.assignee:
            if (
                source_incident.assignee.organization == organization
                and source_incident.assignee.status == MembershipStatus.ACTIVE
            ):
                assignee = source_incident.assignee

        final_custom_fields = (
            dict(custom_fields)
            if custom_fields is not None
            else dict(source_incident.custom_fields or {})
        )

        incident_number = IncidentService.generate_next_incident_number(organization)

        new_incident = Incident.objects.create(
            organization=organization,
            incident_number=incident_number,
            title=clean_title,
            description=clean_desc,
            status=IncidentStatus.OPEN,
            priority=final_priority,
            category=category,
            reporter=actor_user,
            assignee=assignee,
            resolved_at=None,
            impact=final_impact,
            urgency=final_urgency,
            custom_fields=final_custom_fields,
        )

        from sla.services import SLACalculationService

        SLACalculationService.calculate_incident_sla(new_incident, sla_policy_id=sla_policy_id)

        # Audit log
        from audit_logs.models import AuditAction
        from audit_logs.services import AuditLogService

        AuditLogService.log(
            organization=organization,
            actor=actor_user,
            action=AuditAction.INCIDENT_CLONED,
            resource_type="incident",
            resource_id=str(new_incident.id),
            changes={
                "source_incident_id": str(source_incident.id),
                "source_incident_number": source_incident.incident_number,
                "incident_number": new_incident.incident_number,
                "title": new_incident.title,
                "priority": new_incident.priority,
            },
        )

        from realtime.services import RealtimeEventService

        RealtimeEventService.publish_incident_created(new_incident)

        return new_incident

    @staticmethod
    @transaction.atomic
    def update_incident(
        incident: Incident,
        actor_membership: Membership,
        title: str | None = None,
        description: str | None = None,
        category_id: str | None = None,
        priority: str | None = None,
        impact: str | None = None,
        urgency: str | None = None,
        custom_fields: dict | None = None,
    ) -> Incident:
        if not user_has_permission(actor_membership.user, incident.organization, "incident.update"):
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

        if impact is not None:
            if impact != "" and impact not in IncidentImpact.values:
                raise IncidentValidationError(
                    {"impact": [f"Invalid impact choice '{impact}'."]},
                    code="invalid_impact",
                )
            new_impact = impact if impact != "" else None
            if new_impact != incident.impact:
                changes["old_impact"] = incident.impact
                changes["new_impact"] = new_impact
                incident.impact = new_impact

        if urgency is not None:
            if urgency != "" and urgency not in IncidentUrgency.values:
                raise IncidentValidationError(
                    {"urgency": [f"Invalid urgency choice '{urgency}'."]},
                    code="invalid_urgency",
                )
            new_urgency = urgency if urgency != "" else None
            if new_urgency != incident.urgency:
                changes["old_urgency"] = incident.urgency
                changes["new_urgency"] = new_urgency
                incident.urgency = new_urgency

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
        elif (impact is not None or urgency is not None) and incident.impact and incident.urgency:
            # Recompute priority from matrix if impact or urgency changed and priority wasn't explicitly given
            computed_priority = calculate_priority_from_matrix(incident.impact, incident.urgency)
            if computed_priority != incident.priority:
                changes["old_priority"] = incident.priority
                changes["new_priority"] = computed_priority
                incident.priority = computed_priority

        if custom_fields is not None:
            validated_fields = CustomFieldService.validate_custom_fields(
                incident.organization, custom_fields, is_partial=True
            )
            merged_fields = dict(incident.custom_fields or {})
            merged_fields.update(validated_fields)
            if merged_fields != incident.custom_fields:
                changes["old_custom_fields"] = incident.custom_fields
                changes["new_custom_fields"] = merged_fields
                incident.custom_fields = merged_fields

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
        if not user_has_permission(actor_membership.user, incident.organization, "incident.assign"):
            raise IncidentValidationError(
                {"detail": "You do not have permission to assign incidents."},
                code="permission_denied",
            )

        if assignee_membership is not None and (
            assignee_membership.organization != incident.organization
            or assignee_membership.status != MembershipStatus.ACTIVE
        ):
            raise IncidentValidationError(
                {"assignee": ["Assignee must be an active member of this organization."]},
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
                "new_assignee_id": (str(assignee_membership.id) if assignee_membership else None),
            },
        )

        from realtime.services import RealtimeEventService

        RealtimeEventService.publish_incident_assigned(
            incident, str(assignee_membership.id) if assignee_membership else None
        )

        try:
            assignee_name = assignee_membership.user.email if assignee_membership else "Unassigned"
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

        required_perm = REQUIRED_PERMISSIONS_FOR_STATUS.get(new_status, "incident.update")
        if not user_has_permission(actor_membership.user, incident.organization, required_perm):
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
        audit_action = _status_action_map.get(new_status, AuditAction.INCIDENT_STATUS_CHANGED)
        AuditLogService.log(
            organization=incident.organization,
            actor=actor_membership.user,
            action=audit_action,
            resource_type="incident",
            resource_id=str(incident.id),
            changes={"old_status": old_status, "new_status": new_status},
        )

        from realtime.services import RealtimeEventService

        RealtimeEventService.publish_incident_status_changed(incident, old_status, new_status)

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
        return incident.watchers.filter(user=user, organization=incident.organization).exists()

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


class IncidentTemplateService:
    """Business logic for Incident Templates."""

    @staticmethod
    @transaction.atomic
    def create_template(
        organization: Organization,
        actor_user,
        name: str,
        description: str = "",
        title_pattern: str = "",
        incident_description: str = "",
        category_id: str | None = None,
        default_priority: str = IncidentPriority.P3,
    ) -> IncidentTemplate:
        if not user_has_permission(actor_user, organization, "incident_template.manage"):
            raise IncidentValidationError(
                {"detail": "You do not have permission to manage incident templates."},
                code="permission_denied",
            )

        clean_name = name.strip() if name else ""
        if not clean_name:
            raise IncidentValidationError(
                {"name": ["Template name is required."]},
                code="invalid_name",
            )

        if IncidentTemplate.objects.filter(
            organization=organization, name__iexact=clean_name
        ).exists():
            raise IncidentValidationError(
                {"name": ["A template with this name already exists in this organization."]},
                code="duplicate_name",
            )

        if default_priority not in IncidentPriority.values:
            raise IncidentValidationError(
                {"default_priority": [f"Invalid priority choice '{default_priority}'."]},
                code="invalid_priority",
            )

        category = None
        if category_id:
            category = get_category(organization, category_id)
            if not category or not category.is_active:
                raise IncidentValidationError(
                    {"category": ["Category does not belong to this organization or is inactive."]},
                    code="invalid_category",
                )

        template = IncidentTemplate.objects.create(
            organization=organization,
            name=clean_name,
            description=description.strip() if description else "",
            title_pattern=title_pattern.strip() if title_pattern else "",
            incident_description=(incident_description.strip() if incident_description else ""),
            category=category,
            default_priority=default_priority,
            created_by=actor_user,
            is_active=True,
        )

        from audit_logs.models import AuditAction
        from audit_logs.services import AuditLogService

        AuditLogService.log(
            organization=organization,
            actor=actor_user,
            action=AuditAction.TEMPLATE_CREATED,
            resource_type="incident_template",
            resource_id=str(template.id),
            changes={
                "name": template.name,
                "default_priority": template.default_priority,
            },
        )

        return template

    @staticmethod
    @transaction.atomic
    def update_template(
        template: IncidentTemplate,
        actor_user,
        name: str | None = None,
        description: str | None = None,
        title_pattern: str | None = None,
        incident_description: str | None = None,
        category_id: str | None = None,
        default_priority: str | None = None,
        is_active: bool | None = None,
    ) -> IncidentTemplate:
        if not user_has_permission(actor_user, template.organization, "incident_template.manage"):
            raise IncidentValidationError(
                {"detail": "You do not have permission to manage incident templates."},
                code="permission_denied",
            )

        changes: dict = {}

        if name is not None:
            clean_name = name.strip()
            if not clean_name:
                raise IncidentValidationError(
                    {"name": ["Template name cannot be empty."]},
                    code="invalid_name",
                )
            if (
                clean_name.lower() != template.name.lower()
                and IncidentTemplate.objects.filter(
                    organization=template.organization, name__iexact=clean_name
                )
                .exclude(id=template.id)
                .exists()
            ):
                raise IncidentValidationError(
                    {"name": ["A template with this name already exists in this organization."]},
                    code="duplicate_name",
                )
            if clean_name != template.name:
                changes["old_name"] = template.name
                changes["new_name"] = clean_name
                template.name = clean_name

        if description is not None:
            template.description = description.strip()

        if title_pattern is not None:
            template.title_pattern = title_pattern.strip()

        if incident_description is not None:
            template.incident_description = incident_description.strip()

        if default_priority is not None:
            if default_priority not in IncidentPriority.values:
                raise IncidentValidationError(
                    {"default_priority": [f"Invalid priority choice '{default_priority}'."]},
                    code="invalid_priority",
                )
            if default_priority != template.default_priority:
                changes["old_default_priority"] = template.default_priority
                changes["new_default_priority"] = default_priority
                template.default_priority = default_priority

        if category_id is not None:
            if category_id == "" or category_id is None:
                template.category = None
            else:
                cat = get_category(template.organization, category_id)
                if not cat or not cat.is_active:
                    raise IncidentValidationError(
                        {
                            "category": [
                                "Category does not belong to this organization or is inactive."
                            ]
                        },
                        code="invalid_category",
                    )
                template.category = cat

        if is_active is not None:
            template.is_active = is_active

        template.save()

        from audit_logs.models import AuditAction
        from audit_logs.services import AuditLogService

        AuditLogService.log(
            organization=template.organization,
            actor=actor_user,
            action=AuditAction.TEMPLATE_UPDATED,
            resource_type="incident_template",
            resource_id=str(template.id),
            changes=changes or {"updated": True},
        )

        return template

    @staticmethod
    @transaction.atomic
    def delete_template(template: IncidentTemplate, actor_user) -> None:
        if not user_has_permission(actor_user, template.organization, "incident_template.manage"):
            raise IncidentValidationError(
                {"detail": "You do not have permission to manage incident templates."},
                code="permission_denied",
            )

        organization = template.organization
        template_id = str(template.id)
        template_name = template.name

        template.delete()

        from audit_logs.models import AuditAction
        from audit_logs.services import AuditLogService

        AuditLogService.log(
            organization=organization,
            actor=actor_user,
            action=AuditAction.TEMPLATE_DELETED,
            resource_type="incident_template",
            resource_id=template_id,
            changes={"deleted_name": template_name},
        )


class IncidentBulkService:
    """Business logic for bulk operations on incidents."""

    MAX_BULK_SIZE = 100

    @staticmethod
    def perform_bulk_action(
        organization: Organization,
        actor_membership: Membership,
        incident_ids: list[str],
        action: str,
        payload: dict,
    ) -> dict:
        if not incident_ids:
            raise IncidentValidationError(
                {"incident_ids": ["At least one incident ID must be provided."]},
                code="empty_incident_ids",
            )

        if len(incident_ids) > IncidentBulkService.MAX_BULK_SIZE:
            raise IncidentValidationError(
                {
                    "incident_ids": [
                        f"Cannot process more than {IncidentBulkService.MAX_BULK_SIZE} incidents at once."
                    ]
                },
                code="too_many_incidents",
            )

        # Permission check: incident.bulk_manage or specific action permission
        has_bulk_perm = user_has_permission(
            actor_membership.user, organization, "incident.bulk_manage"
        )
        if not has_bulk_perm:
            if action == "set_status" and not user_has_permission(
                actor_membership.user, organization, "incident.update"
            ):
                raise IncidentValidationError(
                    {"detail": "You do not have permission to perform bulk updates."},
                    code="permission_denied",
                )
            elif action == "set_priority" and not user_has_permission(
                actor_membership.user, organization, "incident.update"
            ):
                raise IncidentValidationError(
                    {"detail": "You do not have permission to update incident priority."},
                    code="permission_denied",
                )
            elif action == "set_assignee" and not user_has_permission(
                actor_membership.user, organization, "incident.assign"
            ):
                raise IncidentValidationError(
                    {"detail": "You do not have permission to assign incidents."},
                    code="permission_denied",
                )

        results = []

        if action == "set_status":
            target_status = payload.get("status")
            if not target_status:
                raise IncidentValidationError(
                    {"status": ["Status is required for set_status action."]},
                    code="missing_status",
                )
            for inc_id in incident_ids:
                try:
                    incident = Incident.objects.get(id=inc_id, organization=organization)
                    IncidentService.transition_incident_status(
                        incident=incident,
                        actor_membership=actor_membership,
                        new_status=target_status,
                    )
                    results.append({"incident_id": str(inc_id), "success": True})
                except Exception as exc:
                    detail = str(exc.detail) if hasattr(exc, "detail") else str(exc)
                    results.append(
                        {
                            "incident_id": str(inc_id),
                            "success": False,
                            "error": detail,
                        }
                    )

        elif action == "set_priority":
            target_priority = payload.get("priority")
            if not target_priority:
                raise IncidentValidationError(
                    {"priority": ["Priority is required for set_priority action."]},
                    code="missing_priority",
                )
            for inc_id in incident_ids:
                try:
                    incident = Incident.objects.get(id=inc_id, organization=organization)
                    IncidentService.update_incident(
                        incident=incident,
                        actor_membership=actor_membership,
                        priority=target_priority,
                    )
                    results.append({"incident_id": str(inc_id), "success": True})
                except Exception as exc:
                    detail = str(exc.detail) if hasattr(exc, "detail") else str(exc)
                    results.append(
                        {
                            "incident_id": str(inc_id),
                            "success": False,
                            "error": detail,
                        }
                    )

        elif action == "set_assignee":
            target_assignee_id = payload.get("assignee_id")
            assignee_membership = None
            if target_assignee_id:
                try:
                    assignee_membership = Membership.objects.get(
                        id=target_assignee_id,
                        organization=organization,
                        status=MembershipStatus.ACTIVE,
                    )
                except Exception:
                    raise IncidentValidationError(
                        {
                            "assignee_id": [
                                "Assignee must be an active member of this organization."
                            ]
                        },
                        code="invalid_assignee",
                    ) from None

            for inc_id in incident_ids:
                try:
                    incident = Incident.objects.get(id=inc_id, organization=organization)
                    IncidentService.assign_incident(
                        incident=incident,
                        actor_membership=actor_membership,
                        assignee_membership=assignee_membership,
                    )
                    results.append({"incident_id": str(inc_id), "success": True})
                except Exception as exc:
                    detail = str(exc.detail) if hasattr(exc, "detail") else str(exc)
                    results.append(
                        {
                            "incident_id": str(inc_id),
                            "success": False,
                            "error": detail,
                        }
                    )
        else:
            raise IncidentValidationError(
                {"action": [f"Unsupported bulk action '{action}'."]},
                code="unsupported_action",
            )

        succeeded = sum(1 for r in results if r["success"])
        failed = len(incident_ids) - succeeded

        if succeeded > 0:
            from audit_logs.models import AuditAction
            from audit_logs.services import AuditLogService

            serializable_payload = {
                k: str(v) if v is not None and hasattr(v, "hex") else v for k, v in payload.items()
            }

            AuditLogService.log(
                organization=organization,
                actor=actor_membership.user,
                action=AuditAction.INCIDENT_BULK_UPDATED,
                resource_type="incident",
                resource_id="",
                changes={
                    "action": action,
                    "payload": serializable_payload,
                    "total": len(incident_ids),
                    "succeeded": succeeded,
                    "failed": failed,
                },
            )

        return {
            "total": len(incident_ids),
            "succeeded": succeeded,
            "failed": failed,
            "results": results,
        }


class IncidentRelationshipService:
    """Business logic for linking and relating incidents."""

    @staticmethod
    @transaction.atomic
    def create_relationship(
        organization: Organization,
        actor_user,
        source_incident: Incident,
        target_incident: Incident,
        relationship_type: str = IncidentRelationshipType.RELATES_TO,
    ) -> IncidentRelationship:
        if not (
            user_has_permission(actor_user, organization, "incident.relate")
            or user_has_permission(actor_user, organization, "incident.update")
        ):
            raise IncidentValidationError(
                {"detail": "You do not have permission to relate incidents."},
                code="permission_denied",
            )

        if source_incident.organization_id != organization.id:
            raise IncidentValidationError(
                {"source_incident": ["Source incident belongs to another organization."]},
                code="invalid_source",
            )

        if target_incident.organization_id != organization.id:
            raise IncidentValidationError(
                {"target_incident": ["Target incident belongs to another organization."]},
                code="invalid_target",
            )

        if source_incident.id == target_incident.id:
            raise IncidentValidationError(
                {"target_incident": ["An incident cannot be related to itself."]},
                code="self_relationship",
            )

        if relationship_type not in IncidentRelationshipType.values:
            raise IncidentValidationError(
                {"relationship_type": [f"Invalid relationship type '{relationship_type}'."]},
                code="invalid_relationship_type",
            )

        if IncidentRelationship.objects.filter(
            source_incident=source_incident,
            target_incident=target_incident,
            relationship_type=relationship_type,
        ).exists():
            raise IncidentValidationError(
                {"detail": "This relationship already exists."},
                code="duplicate_relationship",
            )

        relationship = IncidentRelationship.objects.create(
            organization=organization,
            source_incident=source_incident,
            target_incident=target_incident,
            relationship_type=relationship_type,
            created_by=actor_user,
        )

        from audit_logs.models import AuditAction
        from audit_logs.services import AuditLogService

        AuditLogService.log(
            organization=organization,
            actor=actor_user,
            action=AuditAction.RELATIONSHIP_CREATED,
            resource_type="incident_relationship",
            resource_id=str(relationship.id),
            changes={
                "source_incident_id": str(source_incident.id),
                "source_incident_number": source_incident.incident_number,
                "target_incident_id": str(target_incident.id),
                "target_incident_number": target_incident.incident_number,
                "relationship_type": relationship_type,
            },
        )

        return relationship

    @staticmethod
    @transaction.atomic
    def delete_relationship(
        relationship: IncidentRelationship,
        actor_user,
    ) -> None:
        if not (
            user_has_permission(actor_user, relationship.organization, "incident.relate")
            or user_has_permission(actor_user, relationship.organization, "incident.update")
        ):
            raise IncidentValidationError(
                {"detail": "You do not have permission to delete incident relationships."},
                code="permission_denied",
            )

        organization = relationship.organization
        rel_id = str(relationship.id)
        changes = {
            "source_incident_number": relationship.source_incident.incident_number,
            "target_incident_number": relationship.target_incident.incident_number,
            "relationship_type": relationship.relationship_type,
        }

        relationship.delete()

        from audit_logs.models import AuditAction
        from audit_logs.services import AuditLogService

        AuditLogService.log(
            organization=organization,
            actor=actor_user,
            action=AuditAction.RELATIONSHIP_DELETED,
            resource_type="incident_relationship",
            resource_id=rel_id,
            changes=changes,
        )


class IncidentMergeService:
    """Business logic for merging duplicate or related incidents."""

    @staticmethod
    @transaction.atomic
    def merge_incidents(
        organization: Organization,
        actor_membership: Membership,
        primary_incident: Incident,
        secondary_incident_ids: list[str],
        reason: str = "",
    ) -> dict:
        if not (
            user_has_permission(actor_membership.user, organization, "incident.merge")
            or user_has_permission(actor_membership.user, organization, "incident.update")
        ):
            raise IncidentValidationError(
                {"detail": "You do not have permission to merge incidents."},
                code="permission_denied",
            )

        if not secondary_incident_ids:
            raise IncidentValidationError(
                {
                    "secondary_incident_ids": [
                        "At least one secondary incident ID must be provided."
                    ]
                },
                code="empty_secondaries",
            )

        merged_secondaries = []

        from audit_logs.models import AuditAction
        from audit_logs.services import AuditLogService
        from comments.services import CommentService
        from realtime.services import RealtimeEventService

        for sec_id in secondary_incident_ids:
            try:
                secondary = Incident.objects.select_for_update().get(
                    id=sec_id, organization=organization
                )
            except (Incident.DoesNotExist, DjangoValidationError, TypeError, ValueError):
                raise IncidentValidationError(
                    {
                        "secondary_incident_ids": [
                            f"Incident '{sec_id}' not found in this organization."
                        ]
                    },
                    code="secondary_not_found",
                ) from None

            if secondary.id == primary_incident.id:
                raise IncidentValidationError(
                    {"secondary_incident_ids": ["An incident cannot be merged into itself."]},
                    code="self_merge",
                )

            if secondary.merged_into:
                raise IncidentValidationError(
                    {
                        "secondary_incident_ids": [
                            f"Incident {secondary.incident_number} is already merged into another incident."
                        ]
                    },
                    code="already_merged",
                )

            old_status = secondary.status
            secondary.merged_into = primary_incident
            secondary.status = IncidentStatus.CLOSED
            if secondary.resolved_at is None:
                secondary.resolved_at = timezone.now()
            secondary.save()

            # Record duplicate relationship
            IncidentRelationship.objects.get_or_create(
                organization=organization,
                source_incident=secondary,
                target_incident=primary_incident,
                relationship_type=IncidentRelationshipType.DUPLICATE_OF,
                defaults={"created_by": actor_membership.user},
            )

            # Transfer watchers
            for watcher in secondary.watchers.all():
                IncidentWatcher.objects.get_or_create(
                    organization=organization,
                    incident=primary_incident,
                    user=watcher.user,
                )

            # Create explanatory system comments
            reason_suffix = f" Reason: {reason}" if reason else ""
            primary_msg = f"Merged incident {secondary.incident_number} ({secondary.title}) into this incident.{reason_suffix}"
            secondary_msg = f"This incident has been merged into {primary_incident.incident_number} ({primary_incident.title}) and closed.{reason_suffix}"

            try:
                CommentService.create_comment(
                    incident=primary_incident,
                    author=actor_membership.user,
                    body=primary_msg,
                    is_internal=False,
                )
            except Exception:
                pass

            try:
                CommentService.create_comment(
                    incident=secondary,
                    author=actor_membership.user,
                    body=secondary_msg,
                    is_internal=False,
                )
            except Exception:
                pass

            # Audit logs on both records
            AuditLogService.log(
                organization=organization,
                actor=actor_membership.user,
                action=AuditAction.INCIDENT_MERGED,
                resource_type="incident",
                resource_id=str(primary_incident.id),
                changes={
                    "merged_secondary_id": str(secondary.id),
                    "secondary_number": secondary.incident_number,
                    "reason": reason,
                },
            )
            AuditLogService.log(
                organization=organization,
                actor=actor_membership.user,
                action=AuditAction.INCIDENT_MERGED,
                resource_type="incident",
                resource_id=str(secondary.id),
                changes={
                    "merged_into_id": str(primary_incident.id),
                    "primary_number": primary_incident.incident_number,
                    "reason": reason,
                },
            )

            RealtimeEventService.publish_incident_status_changed(
                secondary, old_status, IncidentStatus.CLOSED
            )
            merged_secondaries.append(secondary)

        RealtimeEventService.publish_incident_updated(primary_incident)

        return {
            "primary_incident": primary_incident,
            "merged_count": len(merged_secondaries),
            "merged_incident_ids": [str(s.id) for s in merged_secondaries],
        }


class CustomFieldService:
    """Business logic for Custom Incident Fields."""

    @staticmethod
    def validate_custom_fields(
        organization: Organization,
        custom_fields: dict | None,
        is_partial: bool = False,
    ) -> dict:
        if custom_fields is None:
            return {}
        if not isinstance(custom_fields, dict):
            raise IncidentValidationError(
                {"custom_fields": ["Custom fields must be a key-value dictionary."]},
                code="invalid_custom_fields",
            )

        definitions = CustomFieldDefinition.objects.filter(
            organization=organization, is_active=True
        )
        validated: dict = {}
        errors: dict = {}

        for defn in definitions:
            val = custom_fields.get(defn.field_key)

            if defn.is_required and not is_partial:
                if val is None or val == "":
                    errors[defn.field_key] = [f"Field '{defn.name}' is required."]
                    continue

            if val is None or val == "":
                if defn.is_required and (defn.field_key in custom_fields):
                    errors[defn.field_key] = [f"Field '{defn.name}' is required."]
                else:
                    if defn.field_key in custom_fields:
                        validated[defn.field_key] = None
                continue

            if defn.field_type == CustomFieldType.TEXT:
                validated[defn.field_key] = str(val).strip()
            elif defn.field_type == CustomFieldType.NUMBER:
                try:
                    if isinstance(val, int | float):
                        validated[defn.field_key] = val
                    else:
                        num_str = str(val).strip()
                        validated[defn.field_key] = (
                            float(num_str) if "." in num_str else int(num_str)
                        )
                except (ValueError, TypeError):
                    errors[defn.field_key] = [f"Field '{defn.name}' must be a valid number."]
            elif defn.field_type == CustomFieldType.BOOLEAN:
                if isinstance(val, bool):
                    validated[defn.field_key] = val
                elif str(val).strip().lower() in ("true", "1", "yes"):
                    validated[defn.field_key] = True
                elif str(val).strip().lower() in ("false", "0", "no"):
                    validated[defn.field_key] = False
                else:
                    errors[defn.field_key] = [f"Field '{defn.name}' must be a boolean value."]
            elif defn.field_type == CustomFieldType.DROPDOWN:
                val_str = str(val).strip()
                allowed_opts = [str(opt) for opt in (defn.options or [])]
                if allowed_opts and val_str not in allowed_opts:
                    errors[defn.field_key] = [
                        f"Invalid option '{val_str}' for field '{defn.name}'. Allowed options: {', '.join(allowed_opts)}."
                    ]
                else:
                    validated[defn.field_key] = val_str
            elif defn.field_type == CustomFieldType.DATE:
                try:
                    import datetime

                    date_str = str(val).strip()[:10]
                    datetime.date.fromisoformat(date_str)
                    validated[defn.field_key] = date_str
                except (ValueError, TypeError):
                    errors[defn.field_key] = [
                        f"Field '{defn.name}' must be a valid date formatted YYYY-MM-DD."
                    ]

        if errors:
            raise IncidentValidationError({"custom_fields": errors}, code="invalid_custom_fields")

        for k, v in custom_fields.items():
            if k not in validated and k not in errors:
                validated[k] = v

        return validated

    @staticmethod
    @transaction.atomic
    def create_definition(
        organization: Organization,
        actor_user,
        name: str,
        field_type: str = CustomFieldType.TEXT,
        field_key: str | None = None,
        options: list | None = None,
        is_required: bool = False,
        default_value: str | None = None,
    ) -> CustomFieldDefinition:
        from django.utils.text import slugify

        from audit_logs.models import AuditAction
        from audit_logs.services import AuditLogService

        if not user_has_permission(actor_user, organization, "incident_custom_field.manage"):
            raise IncidentValidationError(
                {"detail": "You do not have permission to manage custom incident fields."},
                code="permission_denied",
            )

        clean_name = name.strip() if name else ""
        if not clean_name:
            raise IncidentValidationError(
                {"name": ["Custom field name is required."]}, code="invalid_name"
            )

        if CustomFieldDefinition.objects.filter(
            organization=organization, name__iexact=clean_name
        ).exists():
            raise IncidentValidationError(
                {"name": ["A custom field with this name already exists in this organization."]},
                code="duplicate_name",
            )

        if not field_key:
            generated_key = slugify(clean_name).replace("-", "_")
        else:
            generated_key = slugify(field_key).replace("-", "_")

        if not generated_key:
            raise IncidentValidationError(
                {"field_key": ["A valid field key could not be generated."]},
                code="invalid_key",
            )

        if CustomFieldDefinition.objects.filter(
            organization=organization, field_key=generated_key
        ).exists():
            raise IncidentValidationError(
                {
                    "field_key": [
                        "A custom field with this key already exists in this organization."
                    ]
                },
                code="duplicate_key",
            )

        if field_type not in CustomFieldType.values:
            raise IncidentValidationError(
                {"field_type": [f"Invalid field type '{field_type}'."]},
                code="invalid_type",
            )

        clean_options = options or []
        if field_type == CustomFieldType.DROPDOWN and not clean_options:
            raise IncidentValidationError(
                {"options": ["Dropdown fields must provide at least one option."]},
                code="options_required",
            )

        definition = CustomFieldDefinition.objects.create(
            organization=organization,
            name=clean_name,
            field_key=generated_key,
            field_type=field_type,
            options=clean_options,
            is_required=bool(is_required),
            is_active=True,
            default_value=default_value.strip() if default_value else None,
        )

        AuditLogService.log(
            organization=organization,
            actor=actor_user,
            action=AuditAction.CUSTOM_FIELD_CREATED,
            resource_type="custom_field",
            resource_id=str(definition.id),
            changes={
                "name": definition.name,
                "field_key": definition.field_key,
                "field_type": definition.field_type,
                "is_required": definition.is_required,
            },
        )
        return definition

    @staticmethod
    @transaction.atomic
    def update_definition(
        definition: CustomFieldDefinition,
        actor_user,
        name: str | None = None,
        options: list | None = None,
        is_required: bool | None = None,
        is_active: bool | None = None,
        default_value: str | None = None,
    ) -> CustomFieldDefinition:
        from audit_logs.models import AuditAction
        from audit_logs.services import AuditLogService

        if not user_has_permission(
            actor_user, definition.organization, "incident_custom_field.manage"
        ):
            raise IncidentValidationError(
                {"detail": "You do not have permission to manage custom incident fields."},
                code="permission_denied",
            )

        changes: dict = {}
        if name is not None:
            clean_name = name.strip()
            if not clean_name:
                raise IncidentValidationError(
                    {"name": ["Custom field name cannot be empty."]},
                    code="invalid_name",
                )
            if (
                CustomFieldDefinition.objects.filter(
                    organization=definition.organization, name__iexact=clean_name
                )
                .exclude(id=definition.id)
                .exists()
            ):
                raise IncidentValidationError(
                    {
                        "name": [
                            "A custom field with this name already exists in this organization."
                        ]
                    },
                    code="duplicate_name",
                )
            if clean_name != definition.name:
                changes["name"] = clean_name
                definition.name = clean_name

        if options is not None:
            if definition.field_type == CustomFieldType.DROPDOWN and not options:
                raise IncidentValidationError(
                    {"options": ["Dropdown fields must provide at least one option."]},
                    code="options_required",
                )
            definition.options = options
            changes["options"] = options

        if is_required is not None:
            definition.is_required = is_required
            changes["is_required"] = is_required

        if is_active is not None:
            definition.is_active = is_active
            changes["is_active"] = is_active

        if default_value is not None:
            definition.default_value = default_value.strip() if default_value else None
            changes["default_value"] = definition.default_value

        definition.save()

        AuditLogService.log(
            organization=definition.organization,
            actor=actor_user,
            action=AuditAction.CUSTOM_FIELD_UPDATED,
            resource_type="custom_field",
            resource_id=str(definition.id),
            changes=changes,
        )
        return definition

    @staticmethod
    @transaction.atomic
    def delete_definition(definition: CustomFieldDefinition, actor_user) -> None:
        from audit_logs.models import AuditAction
        from audit_logs.services import AuditLogService

        if not user_has_permission(
            actor_user, definition.organization, "incident_custom_field.manage"
        ):
            raise IncidentValidationError(
                {"detail": "You do not have permission to delete custom incident fields."},
                code="permission_denied",
            )

        org = definition.organization
        def_id = str(definition.id)
        name = definition.name

        definition.delete()

        AuditLogService.log(
            organization=org,
            actor=actor_user,
            action=AuditAction.CUSTOM_FIELD_DELETED,
            resource_type="custom_field",
            resource_id=def_id,
            changes={"name": name},
        )


class RecurringIncidentService:
    """Business logic for Recurring Incident Schedules."""

    @staticmethod
    def calculate_next_run(frequency: str, interval_count: int = 1, from_time=None):
        import datetime

        from django.utils import timezone

        from dateutil.relativedelta import relativedelta

        base = from_time or timezone.now()
        interval = max(1, interval_count)

        if frequency == RecurringFrequency.DAILY:
            return base + datetime.timedelta(days=interval)
        elif frequency == RecurringFrequency.WEEKLY:
            return base + datetime.timedelta(weeks=interval)
        elif frequency == RecurringFrequency.MONTHLY:
            return base + relativedelta(months=interval)
        return base + datetime.timedelta(days=7 * interval)

    @staticmethod
    @transaction.atomic
    def create_schedule(
        organization: Organization,
        actor_user,
        title: str,
        description: str = "",
        priority: str = IncidentPriority.P3,
        category_id: str | None = None,
        assignee_membership_id: str | None = None,
        template_id: str | None = None,
        frequency: str = RecurringFrequency.WEEKLY,
        interval_count: int = 1,
        next_run_at=None,
    ) -> RecurringIncidentSchedule:
        from audit_logs.models import AuditAction
        from audit_logs.services import AuditLogService

        if not user_has_permission(actor_user, organization, "recurring_incident.manage"):
            raise IncidentValidationError(
                {"detail": "You do not have permission to manage recurring incident schedules."},
                code="permission_denied",
            )

        clean_title = title.strip() if title else ""
        if not clean_title:
            raise IncidentValidationError(
                {"title": ["Schedule title is required."]},
                code="invalid_title",
            )

        if priority not in IncidentPriority.values:
            raise IncidentValidationError(
                {"priority": [f"Invalid priority '{priority}'."]},
                code="invalid_priority",
            )

        if frequency not in RecurringFrequency.values:
            raise IncidentValidationError(
                {"frequency": [f"Invalid frequency '{frequency}'."]},
                code="invalid_frequency",
            )

        if interval_count < 1:
            raise IncidentValidationError(
                {"interval_count": ["Interval count must be at least 1."]},
                code="invalid_interval",
            )

        category = None
        if category_id:
            category = get_category(organization, category_id)
            if not category or not category.is_active:
                raise IncidentValidationError(
                    {"category": ["Category does not belong to this organization or is inactive."]},
                    code="invalid_category",
                )

        assignee = None
        if assignee_membership_id:
            try:
                assignee = Membership.objects.get(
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
                    {"assignee": ["Assignee must be an active member of this organization."]},
                    code="invalid_assignee",
                ) from None

        template = None
        if template_id:
            try:
                template = IncidentTemplate.objects.get(
                    id=template_id, organization=organization, is_active=True
                )
            except (
                IncidentTemplate.DoesNotExist,
                DjangoValidationError,
                TypeError,
                ValueError,
            ):
                raise IncidentValidationError(
                    {"template": ["Template does not exist or is inactive."]},
                    code="invalid_template",
                ) from None

        if not next_run_at:
            next_run_at = RecurringIncidentService.calculate_next_run(frequency, interval_count)

        schedule = RecurringIncidentSchedule.objects.create(
            organization=organization,
            title=clean_title,
            description=description.strip() if description else "",
            priority=priority,
            category=category,
            assignee=assignee,
            template=template,
            frequency=frequency,
            interval_count=interval_count,
            next_run_at=next_run_at,
            is_active=True,
            created_by=actor_user,
        )

        AuditLogService.log(
            organization=organization,
            actor=actor_user,
            action=AuditAction.RECURRING_SCHEDULE_CREATED,
            resource_type="recurring_schedule",
            resource_id=str(schedule.id),
            changes={
                "title": schedule.title,
                "frequency": schedule.frequency,
                "interval_count": schedule.interval_count,
                "priority": schedule.priority,
            },
        )
        return schedule

    @staticmethod
    @transaction.atomic
    def update_schedule(
        schedule: RecurringIncidentSchedule,
        actor_user,
        title: str | None = None,
        description: str | None = None,
        priority: str | None = None,
        category_id: str | None = None,
        assignee_membership_id: str | None = None,
        template_id: str | None = None,
        frequency: str | None = None,
        interval_count: int | None = None,
        next_run_at=None,
        is_active: bool | None = None,
    ) -> RecurringIncidentSchedule:
        from audit_logs.models import AuditAction
        from audit_logs.services import AuditLogService

        if not user_has_permission(actor_user, schedule.organization, "recurring_incident.manage"):
            raise IncidentValidationError(
                {"detail": "You do not have permission to manage recurring incident schedules."},
                code="permission_denied",
            )

        changes: dict = {}
        if title is not None:
            clean_title = title.strip()
            if not clean_title:
                raise IncidentValidationError(
                    {"title": ["Schedule title cannot be empty."]},
                    code="invalid_title",
                )
            changes["title"] = clean_title
            schedule.title = clean_title

        if description is not None:
            schedule.description = description.strip()

        if priority is not None:
            if priority not in IncidentPriority.values:
                raise IncidentValidationError(
                    {"priority": [f"Invalid priority '{priority}'."]},
                    code="invalid_priority",
                )
            changes["priority"] = priority
            schedule.priority = priority

        if category_id is not None:
            if category_id == "" or category_id is None:
                schedule.category = None
            else:
                cat = get_category(schedule.organization, category_id)
                if not cat or not cat.is_active:
                    raise IncidentValidationError(
                        {
                            "category": [
                                "Category does not belong to this organization or is inactive."
                            ]
                        },
                        code="invalid_category",
                    )
                schedule.category = cat

        if assignee_membership_id is not None:
            if assignee_membership_id == "" or assignee_membership_id is None:
                schedule.assignee = None
            else:
                try:
                    mem = Membership.objects.get(
                        id=assignee_membership_id,
                        organization=schedule.organization,
                        status=MembershipStatus.ACTIVE,
                    )
                    schedule.assignee = mem
                except (
                    Membership.DoesNotExist,
                    DjangoValidationError,
                    TypeError,
                    ValueError,
                ):
                    raise IncidentValidationError(
                        {"assignee": ["Assignee must be an active member of this organization."]},
                        code="invalid_assignee",
                    ) from None

        if template_id is not None:
            if template_id == "" or template_id is None:
                schedule.template = None
            else:
                try:
                    tmpl = IncidentTemplate.objects.get(
                        id=template_id,
                        organization=schedule.organization,
                        is_active=True,
                    )
                    schedule.template = tmpl
                except (
                    IncidentTemplate.DoesNotExist,
                    DjangoValidationError,
                    TypeError,
                    ValueError,
                ):
                    raise IncidentValidationError(
                        {"template": ["Template does not exist or is inactive."]},
                        code="invalid_template",
                    ) from None

        if frequency is not None:
            if frequency not in RecurringFrequency.values:
                raise IncidentValidationError(
                    {"frequency": [f"Invalid frequency '{frequency}'."]},
                    code="invalid_frequency",
                )
            changes["frequency"] = frequency
            schedule.frequency = frequency

        if interval_count is not None:
            if interval_count < 1:
                raise IncidentValidationError(
                    {"interval_count": ["Interval count must be at least 1."]},
                    code="invalid_interval",
                )
            changes["interval_count"] = interval_count
            schedule.interval_count = interval_count

        if next_run_at is not None:
            schedule.next_run_at = next_run_at

        if is_active is not None:
            changes["is_active"] = is_active
            schedule.is_active = is_active

        schedule.save()

        AuditLogService.log(
            organization=schedule.organization,
            actor=actor_user,
            action=AuditAction.RECURRING_SCHEDULE_UPDATED,
            resource_type="recurring_schedule",
            resource_id=str(schedule.id),
            changes=changes,
        )
        return schedule

    @staticmethod
    @transaction.atomic
    def delete_schedule(schedule: RecurringIncidentSchedule, actor_user) -> None:
        from audit_logs.models import AuditAction
        from audit_logs.services import AuditLogService

        if not user_has_permission(actor_user, schedule.organization, "recurring_incident.manage"):
            raise IncidentValidationError(
                {"detail": "You do not have permission to delete recurring incident schedules."},
                code="permission_denied",
            )

        org = schedule.organization
        sched_id = str(schedule.id)
        title = schedule.title

        schedule.delete()

        AuditLogService.log(
            organization=org,
            actor=actor_user,
            action=AuditAction.RECURRING_SCHEDULE_DELETED,
            resource_type="recurring_schedule",
            resource_id=sched_id,
            changes={"title": title},
        )

    @staticmethod
    @transaction.atomic
    def trigger_schedule(schedule: RecurringIncidentSchedule, actor_user=None) -> Incident:
        from django.utils import timezone

        from audit_logs.models import AuditAction
        from audit_logs.services import AuditLogService

        organization = schedule.organization

        reporter = None
        if schedule.created_by:
            if Membership.objects.filter(
                user=schedule.created_by,
                organization=organization,
                status=MembershipStatus.ACTIVE,
            ).exists():
                reporter = schedule.created_by

        if not reporter and actor_user:
            if Membership.objects.filter(
                user=actor_user,
                organization=organization,
                status=MembershipStatus.ACTIVE,
            ).exists():
                reporter = actor_user

        if not reporter:
            first_admin = (
                Membership.objects.filter(
                    organization=organization,
                    status=MembershipStatus.ACTIVE,
                    role__name="Admin",
                )
                .select_related("user")
                .first()
            )
            if first_admin:
                reporter = first_admin.user
            else:
                first_member = (
                    Membership.objects.filter(
                        organization=organization,
                        status=MembershipStatus.ACTIVE,
                    )
                    .select_related("user")
                    .first()
                )
                if first_member:
                    reporter = first_member.user

        if not reporter:
            raise IncidentValidationError(
                {"detail": "No active organization member available to act as incident reporter."},
                code="no_reporter",
            )

        current_date_str = timezone.now().strftime("%Y-%m-%d")
        incident_title = f"{schedule.title} ({current_date_str})"
        incident_desc = schedule.description

        if schedule.template:
            incident_title = (
                schedule.template.title_pattern.replace("{date}", current_date_str)
                if "{date}" in schedule.template.title_pattern
                else f"{schedule.template.title_pattern} ({current_date_str})"
            )
            incident_desc = schedule.template.incident_description or incident_desc

        incident = IncidentService.create_incident(
            organization=organization,
            reporter_user=reporter,
            title=incident_title,
            description=incident_desc,
            category_id=(str(schedule.category_id) if schedule.category_id else None),
            priority=schedule.priority,
            assignee_membership_id=(str(schedule.assignee_id) if schedule.assignee_id else None),
        )

        now = timezone.now()
        schedule.last_run_at = now
        next_run = RecurringIncidentService.calculate_next_run(
            schedule.frequency, schedule.interval_count, from_time=now
        )
        schedule.next_run_at = next_run
        schedule.save(update_fields=["last_run_at", "next_run_at", "updated_at"])

        AuditLogService.log(
            organization=organization,
            actor=actor_user or reporter,
            action=AuditAction.RECURRING_INCIDENT_TRIGGERED,
            resource_type="recurring_schedule",
            resource_id=str(schedule.id),
            changes={
                "incident_id": str(incident.id),
                "incident_number": incident.incident_number,
                "next_run_at": schedule.next_run_at.isoformat(),
            },
        )
        return incident

    @staticmethod
    def generate_due_incidents() -> list[Incident]:
        import logging

        from django.utils import timezone

        from incidents.selectors import get_due_recurring_schedules

        due_schedules = get_due_recurring_schedules(now=timezone.now())
        created_incidents: list[Incident] = []
        for schedule in due_schedules:
            try:
                inc = RecurringIncidentService.trigger_schedule(schedule)
                created_incidents.append(inc)
            except Exception:
                logging.getLogger(__name__).exception(
                    f"Failed to generate recurring incident for schedule {schedule.id}"
                )
        return created_incidents
