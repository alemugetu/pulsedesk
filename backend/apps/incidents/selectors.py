from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import (
    Count,
    Exists,
    IntegerField,
    OuterRef,
    Q,
    Subquery,
    Value,
)
from django.db.models.functions import Coalesce
from django.utils.dateparse import parse_datetime

from incidents.models import (
    CustomFieldDefinition,
    Incident,
    IncidentCategory,
    IncidentRelationship,
    IncidentRelationshipType,
    IncidentTemplate,
    IncidentWatcher,
    RecurringIncidentSchedule,
)
from organizations.models import Membership, Organization

# ---------------------------------------------------------------------------
# Filter / search / ordering constants
# ---------------------------------------------------------------------------

#: Valid choices for the sla_state filter (derived from IncidentSLA fields).
VALID_SLA_STATES = ("BREACHED", "ON_TRACK", "COMPLETED")

#: Allowlisted ordering fields — never trust raw client input for order_by().
ALLOWED_ORDERING_FIELDS: dict[str, str] = {
    "created_at": "created_at",
    "-created_at": "-created_at",
    "updated_at": "updated_at",
    "-updated_at": "-updated_at",
    "priority": "priority",
    "-priority": "-priority",
    "status": "status",
    "-status": "-status",
    "sla_deadline": "sla__response_deadline",
    "-sla_deadline": "-sla__response_deadline",
    "incident_number": "incident_number",
    "-incident_number": "-incident_number",
}


def get_categories(organization: Organization, is_active: bool | None = None):
    """
    Return all incident categories scoped to an organization.
    """
    qs = IncidentCategory.objects.filter(organization=organization)
    if is_active is not None:
        qs = qs.filter(is_active=is_active)
    return qs.order_by("name")


def get_category(organization: Organization, category_id) -> IncidentCategory | None:
    """
    Retrieve a single incident category scoped to an organization.
    """
    try:
        return IncidentCategory.objects.get(
            id=category_id,
            organization=organization,
        )
    except (
        IncidentCategory.DoesNotExist,
        DjangoValidationError,
        TypeError,
        ValueError,
    ):
        return None


def get_incident_templates(organization: Organization, is_active: bool | None = None):
    """
    Return incident templates scoped to an organization with optimized joins.
    """
    qs = IncidentTemplate.objects.filter(organization=organization).select_related(
        "category", "created_by"
    )
    if is_active is not None:
        qs = qs.filter(is_active=is_active)
    return qs.order_by("name")


def get_incident_template(organization: Organization, template_id: str) -> IncidentTemplate | None:
    """
    Retrieve a single incident template scoped to an organization.
    """
    try:
        return IncidentTemplate.objects.select_related("category", "created_by").get(
            id=template_id,
            organization=organization,
        )
    except (
        IncidentTemplate.DoesNotExist,
        DjangoValidationError,
        TypeError,
        ValueError,
    ):
        return None


def get_incidents(
    organization: Organization,
    status: str | None = None,
    priority: str | None = None,
    category_id: str | None = None,
    assignee_id: str | None = None,
):
    """
    Return queryset of incidents for an organization with optimized joins.
    Avoids N+1 queries — includes SLA tracking record.
    """
    qs = (
        Incident.objects.filter(organization=organization)
        .select_related(
            "category",
            "reporter",
            "assignee",
            "assignee__user",
            "assignee__role",
            "sla",
            "sla__policy",
        )
        .order_by("-created_at")
    )

    if status:
        qs = qs.filter(status=status)
    if priority:
        qs = qs.filter(priority=priority)
    if category_id:
        qs = qs.filter(category_id=category_id)
    if assignee_id:
        qs = qs.filter(assignee_id=assignee_id)

    return qs


def get_incident(organization: Organization, incident_id) -> Incident | None:
    """
    Retrieve a single incident by UUID scoped to an organization.
    Includes SLA tracking record.
    """
    try:
        return Incident.objects.select_related(
            "category",
            "reporter",
            "assignee",
            "assignee__user",
            "assignee__role",
            "sla",
            "sla__policy",
        ).get(id=incident_id, organization=organization)
    except (Incident.DoesNotExist, DjangoValidationError, TypeError, ValueError):
        return None


def get_incident_by_number(organization: Organization, incident_number: str) -> Incident | None:
    """
    Retrieve a single incident by human-readable incident number scoped to an organization.
    Includes SLA tracking record.
    """
    try:
        return Incident.objects.select_related(
            "category",
            "reporter",
            "assignee",
            "assignee__user",
            "assignee__role",
            "sla",
            "sla__policy",
        ).get(incident_number=incident_number, organization=organization)
    except (Incident.DoesNotExist, DjangoValidationError, TypeError, ValueError):
        return None


def get_assigned_incidents(organization: Organization, membership: Membership):
    """
    Return incidents assigned to a specific membership within an organization.
    """
    return get_incidents(organization=organization, assignee_id=str(membership.id))


# ---------------------------------------------------------------------------
# Phase 13.4 — Search, filtering, sorting
# ---------------------------------------------------------------------------


def _resolve_assignee_filter(organization: Organization, assignee_id: str) -> str | None:
    """Validate that *assignee_id* is an active membership in this org.

    Returns the string UUID when valid, or ``None`` when the caller should
    silently return an empty result set (cross-tenant / invalid UUID).
    """
    try:
        exists = Membership.objects.filter(
            id=assignee_id,
            organization=organization,
            status="ACTIVE",
        ).exists()
    except (DjangoValidationError, TypeError, ValueError):
        return None
    return assignee_id if exists else None


def _resolve_category_filter(organization: Organization, category_id: str) -> str | None:
    """Validate that *category_id* is an active category in this org."""
    try:
        exists = IncidentCategory.objects.filter(
            id=category_id,
            organization=organization,
            is_active=True,
        ).exists()
    except (DjangoValidationError, TypeError, ValueError):
        return None
    return category_id if exists else None


def _parse_ordering(ordering_param: str) -> list[str]:
    """Parse a comma-separated ordering string into validated ORM fields.

    Only fields present in ``ALLOWED_ORDERING_FIELDS`` are accepted.
    Unknown tokens are silently ignored so that invalid values never
    reach ``order_by()``.
    """
    order_clauses: list[str] = []
    for part in ordering_param.split(","):
        part = part.strip()
        if part in ALLOWED_ORDERING_FIELDS:
            order_clauses.append(ALLOWED_ORDERING_FIELDS[part])
    return order_clauses


def _parse_dt_param(value: str):
    """Parse an ISO-8601 datetime from a URL query parameter.

    URL query-string decoding turns ``+`` into a space, so a value like
    ``2026-01-01T00:00:00+00:00`` arrives as
    ``2026-01-01T00:00:00 00:00``.  We try the raw string first, then
    attempt to restore the ``+`` before the timezone offset.
    """
    dt = parse_datetime(value)
    if dt is not None:
        return dt
    # Try restoring '+' from space (URL-encoded timezone offset).
    dt = parse_datetime(value.replace(" ", "+", 1))
    return dt


def filter_incidents(
    organization: Organization,
    *,
    search: str | None = None,
    status: str | None = None,
    priority: str | None = None,
    assignee_id: str | None = None,
    category_id: str | None = None,
    created_after: str | None = None,
    created_before: str | None = None,
    sla_state: str | None = None,
    team_id: str | None = None,
    ordering: str | None = None,
    requesting_user=None,
):
    """Return a filtered, searched, and sorted queryset of incidents.

    This is the single query entry-point for the incident list API.
    All filtering, text search, and ordering happens in PostgreSQL
    (or SQLite during tests) — never in Python.

    Tenant isolation is enforced: every row belongs to *organization*.
    Foreign-key filters (assignee, category) are validated against the
    organization scope so that cross-tenant UUIDs return empty results
    without leaking existence information.
    """
    # -- Base query with eager joins (prevents N+1) --------------------
    qs = Incident.objects.filter(organization=organization).select_related(
        "category",
        "reporter",
        "assignee",
        "assignee__user",
        "assignee__role",
        "sla",
        "sla__policy",
    )

    # Annotate watcher statistics to guarantee 0 extra queries (avoids N+1)
    watchers_subquery = (
        IncidentWatcher.objects.filter(incident=OuterRef("pk"))
        .values("incident")
        .annotate(c=Count("id"))
        .values("c")
    )
    qs = qs.annotate(
        watchers_annotated_count=Coalesce(
            Subquery(watchers_subquery, output_field=IntegerField()), Value(0)
        )
    )

    if requesting_user and getattr(requesting_user, "is_authenticated", False):
        qs = qs.annotate(
            user_is_watching=Exists(
                IncidentWatcher.objects.filter(incident=OuterRef("pk"), user=requesting_user)
            )
        )
    else:
        qs = qs.annotate(user_is_watching=Value(False))

    # -- Text search (title, description, incident_number) -------------
    if search:
        qs = qs.filter(
            Q(title__icontains=search)
            | Q(description__icontains=search)
            | Q(incident_number__icontains=search)
        )

    # -- Status filter -------------------------------------------------
    if status:
        qs = qs.filter(status=status)

    # -- Priority filter -----------------------------------------------
    if priority:
        qs = qs.filter(priority=priority)

    # -- Assignee filter (with tenant validation) ----------------------
    if assignee_id:
        resolved = _resolve_assignee_filter(organization, assignee_id)
        if resolved is None:
            return qs.none()
        qs = qs.filter(assignee_id=resolved)

    # -- Category filter (with tenant validation) ----------------------
    if category_id:
        resolved = _resolve_category_filter(organization, category_id)
        if resolved is None:
            return qs.none()
        qs = qs.filter(category_id=resolved)

    # -- Date-range filter ---------------------------------------------
    if created_after:
        dt = _parse_dt_param(created_after)
        if dt is not None:
            qs = qs.filter(created_at__gte=dt)
    if created_before:
        dt = _parse_dt_param(created_before)
        if dt is not None:
            qs = qs.filter(created_at__lte=dt)

    # -- SLA state filter (delegates to IncidentSLA data) --------------
    if sla_state:
        if sla_state == "BREACHED":
            qs = qs.filter(Q(sla__response_breached=True) | Q(sla__resolution_breached=True))
        elif sla_state == "ON_TRACK":
            qs = qs.filter(
                sla__isnull=False,
                sla__response_breached=False,
                sla__resolution_breached=False,
            ).filter(
                Q(sla__response_completed_at__isnull=True)
                | Q(sla__resolution_completed_at__isnull=True)
            )
        elif sla_state == "COMPLETED":
            qs = qs.filter(
                sla__response_completed_at__isnull=False,
                sla__resolution_completed_at__isnull=False,
            )
        else:
            # Unknown SLA state — return nothing rather than ignoring.
            return qs.none()

    # -- Team filter (no Team model exists yet) -----------------------
    if team_id:
        # No Team model in the current schema.  Return empty rather than
        # silently ignoring the parameter.
        return qs.none()

    # -- Ordering (allowlisted, safe) ---------------------------------
    order_clauses: list[str] = []
    if ordering:
        order_clauses = _parse_ordering(ordering)
    # Deterministic secondary ordering tiebreaker
    if "-created_at" not in order_clauses and "created_at" not in order_clauses:
        order_clauses.append("-created_at")
    qs = qs.order_by(*order_clauses)

    return qs


def get_incident_timeline(
    incident: Incident,
    requesting_user=None,
    category: str | None = None,
    ordering: str = "-created_at",
) -> list[dict]:
    """
    Return an aggregated, chronological timeline / activity feed for an incident.
    Integrates incident audit logs, comments (with internal note filtering),
    attachments, and escalation events.
    """
    from attachments.models import Attachment
    from audit_logs.models import AuditAction, AuditLog
    from comments.models import Comment
    from organizations.selectors import user_has_permission

    can_view_internal = True
    if requesting_user is not None:
        can_view_internal = user_has_permission(
            requesting_user, incident.organization, "incident.view_internal_notes"
        )

    timeline_events: list[dict] = []

    # 1. Audit logs for this incident
    audit_logs = (
        AuditLog.objects.filter(
            organization=incident.organization,
            resource_type="incident",
            resource_id=str(incident.id),
        )
        .select_related("actor")
        .order_by("created_at")
    )

    for log in audit_logs:
        actor_data = {"id": str(log.actor.id), "email": log.actor.email} if log.actor else None
        action = log.action

        event_type = "system"
        event_category = "status"
        title = "Incident event"
        description = ""

        if action == AuditAction.INCIDENT_CREATED:
            event_type = "created"
            event_category = "status"
            title = (
                f"Incident {log.changes.get('incident_number', incident.incident_number)} created"
            )
            description = log.changes.get("title", incident.title)
        elif action == AuditAction.INCIDENT_STATUS_CHANGED:
            event_type = "status_change"
            event_category = "status"
            new_st = log.changes.get("new_status", "")
            old_st = log.changes.get("old_status", "")
            title = f"Status changed to {new_st}"
            description = f"Transitioned from {old_st} to {new_st}"
        elif action == AuditAction.INCIDENT_RESOLVED:
            event_type = "status_change"
            event_category = "status"
            title = "Incident marked as Resolved"
            description = "Incident successfully resolved."
        elif action == AuditAction.INCIDENT_CLOSED:
            event_type = "status_change"
            event_category = "status"
            title = "Incident Closed"
            description = "Incident closed."
        elif action == AuditAction.INCIDENT_PRIORITY_CHANGED:
            event_type = "priority_change"
            event_category = "status"
            old_p = log.changes.get("old_priority", "")
            new_p = log.changes.get("new_priority", incident.priority)
            title = f"Priority changed to {new_p}"
            description = f"Priority updated from {old_p} to {new_p}"
        elif action == AuditAction.INCIDENT_ASSIGNED:
            event_type = "assignment"
            event_category = "assignment"
            title = "Incident assigned"
            description = "Assignee updated"
        elif action == AuditAction.INCIDENT_UPDATED:
            event_type = "updated"
            event_category = "status"
            title = "Incident updated"
            description = ", ".join(f"{k}: {v}" for k, v in log.changes.items())
        elif action == AuditAction.INCIDENT_WATCHED:
            event_type = "watch"
            event_category = "system"
            title = "Watcher subscribed"
            description = f"{log.changes.get('user_email', 'User')} is now watching this incident"
        elif action == AuditAction.INCIDENT_UNWATCHED:
            event_type = "watch"
            event_category = "system"
            title = "Watcher unsubscribed"
            description = f"{log.changes.get('user_email', 'User')} stopped watching this incident"

        timeline_events.append(
            {
                "id": f"audit-{log.id}",
                "event_type": event_type,
                "category": event_category,
                "title": title,
                "description": description,
                "actor": actor_data,
                "created_at": log.created_at.isoformat(),
                "is_internal": False,
                "metadata": log.changes or {},
            }
        )

    # 2. Comments
    comments = (
        Comment.objects.filter(incident=incident)
        .select_related("author")
        .prefetch_related("mentioned_users")
        .order_by("created_at")
    )
    if (
        not can_view_internal
        or requesting_user is None
        or not getattr(requesting_user, "is_authenticated", False)
    ):
        comments = comments.filter(is_internal=False)
    else:
        # Internal notes are strictly visible ONLY to their author
        from django.db.models import Q

        comments = comments.filter(
            Q(is_internal=False) | Q(is_internal=True, author=requesting_user)
        )

    for c in comments:
        actor_data = {"id": str(c.author.id), "email": c.author.email} if c.author else None
        timeline_events.append(
            {
                "id": f"comment-{c.id}",
                "event_type": "comment",
                "category": "comment",
                "title": "Internal note" if c.is_internal else "Public comment",
                "description": c.body,
                "actor": actor_data,
                "created_at": c.created_at.isoformat(),
                "is_internal": c.is_internal,
                "metadata": {
                    "comment_id": str(c.id),
                    "is_internal": c.is_internal,
                    "mentions": [u.email for u in c.mentioned_users.all()],
                },
            }
        )

    # 3. Attachments
    attachments = (
        Attachment.objects.filter(incident=incident)
        .select_related("uploader")
        .order_by("created_at")
    )
    for att in attachments:
        actor_data = (
            {"id": str(att.uploader.id), "email": att.uploader.email} if att.uploader else None
        )
        timeline_events.append(
            {
                "id": f"attachment-{att.id}",
                "event_type": "attachment",
                "category": "attachment",
                "title": f"Attachment uploaded: {att.original_filename}",
                "description": f"File size: {att.file_size} bytes ({att.content_type})",
                "actor": actor_data,
                "created_at": att.created_at.isoformat(),
                "is_internal": False,
                "metadata": {
                    "attachment_id": str(att.id),
                    "original_filename": att.original_filename,
                    "content_type": att.content_type,
                    "file_size": att.file_size,
                },
            }
        )

    # 4. Escalations
    try:
        from escalation.models import EscalationEvent

        esc_events = (
            EscalationEvent.objects.filter(incident_escalation__incident=incident)
            .select_related("incident_escalation")
            .order_by("triggered_at")
        )
        for esc in esc_events:
            trigger_display = (
                esc.get_trigger_type_display()
                if hasattr(esc, "get_trigger_type_display")
                else esc.trigger_type
            )
            timeline_events.append(
                {
                    "id": f"escalation-{esc.id}",
                    "event_type": "escalation",
                    "category": "escalation",
                    "title": f"Escalation Level {esc.level} Triggered",
                    "description": f"Trigger: {trigger_display} · Target: {esc.target_type}",
                    "actor": None,
                    "created_at": (esc.triggered_at or esc.created_at).isoformat(),
                    "is_internal": False,
                    "metadata": {
                        "level_number": esc.level,
                        "trigger_type": esc.trigger_type,
                        "target_type": esc.target_type,
                        "target_reference": esc.target_reference,
                        "status": esc.status,
                    },
                }
            )
    except Exception:
        pass

    # Filter by category if requested
    if category and category.lower() != "all":
        cat_lower = category.lower()
        timeline_events = [e for e in timeline_events if e["category"] == cat_lower]

    # Sort
    reverse = not ordering.startswith("+") and not ordering == "created_at"
    timeline_events.sort(key=lambda x: x["created_at"], reverse=reverse)

    return timeline_events


def get_incident_relationships(incident: Incident) -> list[dict]:
    """
    Return all relationships where the incident is either source or target,
    resolving the reciprocal relationship_type when the incident is the target.
    """
    source_rels = IncidentRelationship.objects.filter(source_incident=incident).select_related(
        "target_incident", "target_incident__category", "created_by"
    )

    target_rels = IncidentRelationship.objects.filter(target_incident=incident).select_related(
        "source_incident", "source_incident__category", "created_by"
    )

    results = []

    for rel in source_rels:
        results.append(
            {
                "id": str(rel.id),
                "relationship_type": rel.relationship_type,
                "raw_relationship_type": rel.relationship_type,
                "is_source": True,
                "related_incident": {
                    "id": str(rel.target_incident.id),
                    "incident_number": rel.target_incident.incident_number,
                    "title": rel.target_incident.title,
                    "status": rel.target_incident.status,
                    "priority": rel.target_incident.priority,
                    "category": (
                        {
                            "id": str(rel.target_incident.category.id),
                            "name": rel.target_incident.category.name,
                        }
                        if rel.target_incident.category
                        else None
                    ),
                },
                "created_by": (
                    {
                        "id": str(rel.created_by.id),
                        "email": rel.created_by.email,
                    }
                    if rel.created_by
                    else None
                ),
                "created_at": rel.created_at.isoformat(),
            }
        )

    for rel in target_rels:
        results.append(
            {
                "id": str(rel.id),
                "relationship_type": IncidentRelationshipType.get_inverse(rel.relationship_type),
                "raw_relationship_type": rel.relationship_type,
                "is_source": False,
                "related_incident": {
                    "id": str(rel.source_incident.id),
                    "incident_number": rel.source_incident.incident_number,
                    "title": rel.source_incident.title,
                    "status": rel.source_incident.status,
                    "priority": rel.source_incident.priority,
                    "category": (
                        {
                            "id": str(rel.source_incident.category.id),
                            "name": rel.source_incident.category.name,
                        }
                        if rel.source_incident.category
                        else None
                    ),
                },
                "created_by": (
                    {
                        "id": str(rel.created_by.id),
                        "email": rel.created_by.email,
                    }
                    if rel.created_by
                    else None
                ),
                "created_at": rel.created_at.isoformat(),
            }
        )

    results.sort(key=lambda x: x["created_at"], reverse=True)
    return results


def get_incident_relationship(
    organization: Organization, relationship_id: str
) -> IncidentRelationship | None:
    try:
        return IncidentRelationship.objects.select_related(
            "source_incident", "target_incident"
        ).get(id=relationship_id, organization=organization)
    except (
        IncidentRelationship.DoesNotExist,
        DjangoValidationError,
        TypeError,
        ValueError,
    ):
        return None


def _tokenize(text: str) -> set[str]:
    import re

    stop_words = {
        "the",
        "a",
        "an",
        "is",
        "in",
        "to",
        "of",
        "and",
        "or",
        "for",
        "on",
        "at",
        "by",
        "from",
        "with",
        "this",
        "that",
        "it",
        "as",
        "be",
        "are",
        "was",
        "were",
    }
    words = re.findall(r"\w+", text.lower())
    return {w for w in words if len(w) > 1 and w not in stop_words}


def get_potential_duplicates(
    organization: Organization,
    title: str,
    incident: Incident | None = None,
    description: str = "",
    category_id: str | None = None,
    limit: int = 5,
) -> list[dict]:
    """
    Find candidate duplicate incidents in the organization based on title,
    description, and category similarity.
    """
    clean_title = title.strip()
    if not clean_title:
        return []

    query_tokens = _tokenize(clean_title)
    if not query_tokens:
        return []

    desc_tokens = _tokenize(description) if description else set()

    # Query active/recent incidents in the organization
    candidates_qs = Incident.objects.filter(
        organization=organization,
        merged_into__isnull=True,
    ).select_related("category")

    if incident:
        candidates_qs = candidates_qs.exclude(id=incident.id)

    candidates = candidates_qs.order_by("-created_at")[:100]

    matches = []

    for cand in candidates:
        cand_title_tokens = _tokenize(cand.title)
        if not cand_title_tokens:
            continue

        intersection = query_tokens & cand_title_tokens
        union = query_tokens | cand_title_tokens
        jaccard = len(intersection) / len(union) if union else 0.0

        reasons = []

        # Description similarity
        desc_sim = 0.0
        if desc_tokens and cand.description:
            cand_desc_tokens = _tokenize(cand.description)
            if cand_desc_tokens:
                desc_intersection = desc_tokens & cand_desc_tokens
                desc_union = desc_tokens | cand_desc_tokens
                desc_sim = len(desc_intersection) / len(desc_union) if desc_union else 0.0

        # Category bonus
        category_match = False
        if category_id and cand.category_id and str(cand.category_id) == str(category_id):
            category_match = True
            reasons.append("Matching category")
        elif cand.category and incident and incident.category_id == cand.category_id:
            category_match = True
            reasons.append("Matching category")

        # Score computation
        score = jaccard * 0.7 + desc_sim * 0.15
        if category_match:
            score += 0.15

        if jaccard >= 0.7:
            reasons.insert(0, f"Very high title similarity ({int(jaccard * 100)}%)")
        elif jaccard >= 0.4:
            reasons.insert(0, f"Title similarity ({int(jaccard * 100)}%)")
        elif intersection:
            common_words = ", ".join(list(intersection)[:3])
            reasons.insert(0, f"Shared keywords: {common_words}")

        if score >= 0.35:
            matches.append(
                {
                    "incident": {
                        "id": str(cand.id),
                        "incident_number": cand.incident_number,
                        "title": cand.title,
                        "status": cand.status,
                        "priority": cand.priority,
                        "category": (
                            {
                                "id": str(cand.category.id),
                                "name": cand.category.name,
                            }
                            if cand.category
                            else None
                        ),
                        "created_at": cand.created_at.isoformat(),
                    },
                    "similarity_score": round(min(1.0, score), 2),
                    "match_reasons": reasons,
                }
            )

    matches.sort(key=lambda x: float(str(x["similarity_score"])), reverse=True)
    return matches[:limit]


def get_custom_field_definitions(organization: Organization, is_active: bool | None = None):
    qs = CustomFieldDefinition.objects.filter(organization=organization)
    if is_active is not None:
        qs = qs.filter(is_active=is_active)
    return qs.order_by("name")


def get_custom_field_definition(
    organization: Organization, field_id: str
) -> CustomFieldDefinition | None:
    try:
        return CustomFieldDefinition.objects.get(id=field_id, organization=organization)
    except (
        CustomFieldDefinition.DoesNotExist,
        DjangoValidationError,
        TypeError,
        ValueError,
    ):
        return None


def get_custom_field_definition_by_key(
    organization: Organization, field_key: str
) -> CustomFieldDefinition | None:
    try:
        return CustomFieldDefinition.objects.get(field_key=field_key, organization=organization)
    except (
        CustomFieldDefinition.DoesNotExist,
        DjangoValidationError,
        TypeError,
        ValueError,
    ):
        return None


def get_recurring_schedules(organization: Organization, is_active: bool | None = None):
    qs = RecurringIncidentSchedule.objects.filter(organization=organization).select_related(
        "category", "assignee", "assignee__user", "template", "created_by"
    )
    if is_active is not None:
        qs = qs.filter(is_active=is_active)
    return qs.order_by("next_run_at")


def get_recurring_schedule(
    organization: Organization, schedule_id: str
) -> RecurringIncidentSchedule | None:
    try:
        return RecurringIncidentSchedule.objects.select_related(
            "category", "assignee", "assignee__user", "template", "created_by"
        ).get(id=schedule_id, organization=organization)
    except (
        RecurringIncidentSchedule.DoesNotExist,
        DjangoValidationError,
        TypeError,
        ValueError,
    ):
        return None


def get_due_recurring_schedules(now=None):
    from django.utils import timezone

    current_time = now or timezone.now()
    return RecurringIncidentSchedule.objects.filter(
        is_active=True, next_run_at__lte=current_time
    ).select_related(
        "organization",
        "category",
        "assignee",
        "assignee__user",
        "template",
        "created_by",
    )
