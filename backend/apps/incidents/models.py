from typing import ClassVar

from django.conf import settings
from django.db import models
from django.utils.text import slugify

from common.models import BaseModel
from organizations.models import Membership, Organization


class IncidentCategory(BaseModel):
    """
    Organization-scoped category for classifying incidents.
    """

    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="incident_categories",
    )
    name = models.CharField(max_length=255)
    slug = models.SlugField(max_length=255)
    description = models.TextField(blank=True, default="")
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "incident_categories"
        verbose_name = "Incident Category"
        verbose_name_plural = "Incident Categories"
        ordering: ClassVar = ["name"]
        constraints: ClassVar = [
            models.UniqueConstraint(
                fields=["organization", "slug"],
                name="unique_category_slug_per_organization",
            ),
            models.UniqueConstraint(
                fields=["organization", "name"],
                name="unique_category_name_per_organization",
            ),
        ]
        indexes: ClassVar = [
            models.Index(fields=["organization", "is_active"]),
            models.Index(fields=["organization", "slug"]),
        ]

    def __str__(self) -> str:
        return f"{self.organization_id} / {self.name}"

    @staticmethod
    def normalize_slug(value: str) -> str:
        return slugify(value).lower()


class IncidentStatus(models.TextChoices):
    OPEN = "OPEN", "Open"
    ACKNOWLEDGED = "ACKNOWLEDGED", "Acknowledged"
    IN_PROGRESS = "IN_PROGRESS", "In Progress"
    RESOLVED = "RESOLVED", "Resolved"
    CLOSED = "CLOSED", "Closed"


class IncidentPriority(models.TextChoices):
    P1 = "P1", "P1 — Critical"
    P2 = "P2", "P2 — High"
    P3 = "P3", "P3 — Medium"
    P4 = "P4", "P4 — Low"


class IncidentImpact(models.TextChoices):
    HIGH = "HIGH", "High"
    MEDIUM = "MEDIUM", "Medium"
    LOW = "LOW", "Low"


class IncidentUrgency(models.TextChoices):
    HIGH = "HIGH", "High"
    MEDIUM = "MEDIUM", "Medium"
    LOW = "LOW", "Low"


def calculate_priority_from_matrix(impact: str, urgency: str) -> str:
    """
    ITIL standard Priority Matrix calculation based on Impact and Urgency.
    High + High = P1
    High + Medium / Medium + High = P2
    High + Low / Medium + Medium / Low + High = P3
    Medium + Low / Low + Medium / Low + Low = P4
    """
    imp = impact.upper() if impact else ""
    urg = urgency.upper() if urgency else ""

    if imp == IncidentImpact.HIGH and urg == IncidentUrgency.HIGH:
        return IncidentPriority.P1
    elif (imp == IncidentImpact.HIGH and urg == IncidentUrgency.MEDIUM) or (
        imp == IncidentImpact.MEDIUM and urg == IncidentUrgency.HIGH
    ):
        return IncidentPriority.P2
    elif (
        (imp == IncidentImpact.HIGH and urg == IncidentUrgency.LOW)
        or (imp == IncidentImpact.MEDIUM and urg == IncidentUrgency.MEDIUM)
        or (imp == IncidentImpact.LOW and urg == IncidentUrgency.HIGH)
    ):
        return IncidentPriority.P3
    else:
        return IncidentPriority.P4


class Incident(BaseModel):
    """
    Central operational entity representing an incident within an organization.
    """

    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="incidents",
    )
    incident_number = models.CharField(max_length=32)
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    status = models.CharField(
        max_length=20,
        choices=IncidentStatus.choices,
        default=IncidentStatus.OPEN,
    )
    priority = models.CharField(
        max_length=15,
        choices=IncidentPriority.choices,
        default=IncidentPriority.P3,
    )
    category = models.ForeignKey(
        IncidentCategory,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="incidents",
    )
    reporter = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="reported_incidents",
    )
    assignee = models.ForeignKey(
        Membership,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="assigned_incidents",
    )
    resolved_at = models.DateTimeField(null=True, blank=True)
    merged_into = models.ForeignKey(
        "self",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="merged_incidents",
    )
    impact = models.CharField(
        max_length=20,
        choices=IncidentImpact.choices,
        null=True,
        blank=True,
    )
    urgency = models.CharField(
        max_length=20,
        choices=IncidentUrgency.choices,
        null=True,
        blank=True,
    )
    custom_fields = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = "incidents"
        verbose_name = "Incident"
        verbose_name_plural = "Incidents"
        ordering: ClassVar = ["-created_at"]
        constraints: ClassVar = [
            models.UniqueConstraint(
                fields=["organization", "incident_number"],
                name="unique_incident_number_per_organization",
            )
        ]
        indexes: ClassVar = [
            models.Index(fields=["organization", "status"]),
            models.Index(fields=["organization", "priority"]),
            models.Index(fields=["organization", "created_at"]),
            models.Index(fields=["organization", "incident_number"]),
            models.Index(fields=["organization", "assignee"]),
        ]

    def __str__(self) -> str:
        return f"{self.incident_number}: {self.title}"


class IncidentWatcher(BaseModel):
    """
    Organization-scoped subscriber / watcher for an incident.

    Watchers receive notifications when incident status, priority, or comments update.
    """

    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="incident_watchers",
    )
    incident = models.ForeignKey(
        Incident,
        on_delete=models.CASCADE,
        related_name="watchers",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="watched_incidents",
    )

    class Meta:
        db_table = "incident_watchers"
        verbose_name = "Incident Watcher"
        verbose_name_plural = "Incident Watchers"
        ordering: ClassVar = ["-created_at"]
        constraints: ClassVar = [
            models.UniqueConstraint(
                fields=["incident", "user"],
                name="unique_incident_watcher",
            )
        ]
        indexes: ClassVar = [
            models.Index(fields=["organization", "incident"]),
            models.Index(fields=["user"]),
        ]

    def __str__(self) -> str:
        return f"{self.user.email} watching {self.incident.incident_number}"


class IncidentTemplate(BaseModel):
    """
    Organization-scoped template for standard incident creation.
    Stores pre-configured title pattern, runbook description, category, and default priority.
    """

    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="incident_templates",
    )
    name = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    title_pattern = models.CharField(max_length=255)
    incident_description = models.TextField(blank=True, default="")
    category = models.ForeignKey(
        IncidentCategory,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="incident_templates",
    )
    default_priority = models.CharField(
        max_length=15,
        choices=IncidentPriority.choices,
        default=IncidentPriority.P3,
    )
    is_active = models.BooleanField(default=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="created_incident_templates",
    )

    class Meta:
        db_table = "incident_templates"
        verbose_name = "Incident Template"
        verbose_name_plural = "Incident Templates"
        ordering: ClassVar = ["name"]
        constraints: ClassVar = [
            models.UniqueConstraint(
                fields=["organization", "name"],
                name="unique_template_name_per_organization",
            )
        ]
        indexes: ClassVar = [
            models.Index(fields=["organization", "is_active"]),
            models.Index(fields=["organization", "name"]),
        ]

    def __str__(self) -> str:
        return f"{self.organization_id} / {self.name}"


class IncidentRelationshipType(models.TextChoices):
    RELATES_TO = "RELATES_TO", "Relates to"
    BLOCKS = "BLOCKS", "Blocks"
    IS_BLOCKED_BY = "IS_BLOCKED_BY", "Is blocked by"
    DUPLICATE_OF = "DUPLICATE_OF", "Duplicate of"
    CAUSED_BY = "CAUSED_BY", "Caused by"
    CAUSES = "CAUSES", "Causes"

    @classmethod
    def get_inverse(cls, relationship_type: str) -> str:
        """Return the reciprocal relationship type."""
        inverses: dict[str, str] = {
            str(cls.BLOCKS.value): str(cls.IS_BLOCKED_BY.value),
            str(cls.IS_BLOCKED_BY.value): str(cls.BLOCKS.value),
            str(cls.CAUSES.value): str(cls.CAUSED_BY.value),
            str(cls.CAUSED_BY.value): str(cls.CAUSES.value),
            str(cls.RELATES_TO.value): str(cls.RELATES_TO.value),
            str(cls.DUPLICATE_OF.value): str(cls.DUPLICATE_OF.value),
        }
        return inverses.get(str(relationship_type), str(cls.RELATES_TO.value))


class IncidentRelationship(BaseModel):
    """
    Organization-scoped relationship linking two incidents together.
    Supports relationship types such as BLOCKS, RELATES_TO, DUPLICATE_OF, etc.
    """

    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="incident_relationships",
    )
    source_incident = models.ForeignKey(
        Incident,
        on_delete=models.CASCADE,
        related_name="source_relationships",
    )
    target_incident = models.ForeignKey(
        Incident,
        on_delete=models.CASCADE,
        related_name="target_relationships",
    )
    relationship_type = models.CharField(
        max_length=30,
        choices=IncidentRelationshipType.choices,
        default=IncidentRelationshipType.RELATES_TO,
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="created_incident_relationships",
    )

    class Meta:
        db_table = "incident_relationships"
        verbose_name = "Incident Relationship"
        verbose_name_plural = "Incident Relationships"
        ordering: ClassVar = ["-created_at"]
        constraints: ClassVar = [
            models.UniqueConstraint(
                fields=["source_incident", "target_incident", "relationship_type"],
                name="unique_incident_relationship",
            ),
            models.CheckConstraint(
                condition=~models.Q(source_incident=models.F("target_incident")),
                name="prevent_self_relationship",
            ),
        ]
        indexes: ClassVar = [
            models.Index(fields=["organization", "source_incident"]),
            models.Index(fields=["organization", "target_incident"]),
            models.Index(fields=["relationship_type"]),
        ]

    def __str__(self) -> str:
        return f"{self.source_incident.incident_number} {self.relationship_type} {self.target_incident.incident_number}"


class CustomFieldType(models.TextChoices):
    TEXT = "TEXT", "Text"
    NUMBER = "NUMBER", "Number"
    BOOLEAN = "BOOLEAN", "Boolean"
    DROPDOWN = "DROPDOWN", "Dropdown"
    DATE = "DATE", "Date"


class CustomFieldDefinition(BaseModel):
    """
    Definition for organization-scoped dynamic incident metadata fields.
    """

    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="custom_field_definitions",
    )
    name = models.CharField(max_length=100)
    field_key = models.SlugField(max_length=100)
    field_type = models.CharField(
        max_length=20,
        choices=CustomFieldType.choices,
        default=CustomFieldType.TEXT,
    )
    options = models.JSONField(default=list, blank=True)
    is_required = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    default_value = models.CharField(max_length=255, null=True, blank=True)

    class Meta:
        db_table = "incident_custom_field_definitions"
        verbose_name = "Custom Field Definition"
        verbose_name_plural = "Custom Field Definitions"
        ordering: ClassVar = ["name"]
        constraints: ClassVar = [
            models.UniqueConstraint(
                fields=["organization", "name"],
                name="unique_custom_field_name_per_organization",
            ),
            models.UniqueConstraint(
                fields=["organization", "field_key"],
                name="unique_custom_field_key_per_organization",
            ),
        ]
        indexes: ClassVar = [
            models.Index(fields=["organization", "is_active"]),
            models.Index(fields=["organization", "field_key"]),
        ]

    def __str__(self) -> str:
        return f"{self.organization_id} / {self.name} ({self.field_type})"


class RecurringFrequency(models.TextChoices):
    DAILY = "DAILY", "Daily"
    WEEKLY = "WEEKLY", "Weekly"
    MONTHLY = "MONTHLY", "Monthly"


class RecurringIncidentSchedule(BaseModel):
    """
    Recurring incident schedule configured per organization.
    Runs periodically to automatically instantiate tickets.
    """

    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="recurring_incident_schedules",
    )
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    priority = models.CharField(
        max_length=15,
        choices=IncidentPriority.choices,
        default=IncidentPriority.P3,
    )
    category = models.ForeignKey(
        IncidentCategory,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="recurring_schedules",
    )
    assignee = models.ForeignKey(
        Membership,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="recurring_schedules",
    )
    template = models.ForeignKey(
        "IncidentTemplate",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="recurring_schedules",
    )
    frequency = models.CharField(
        max_length=20,
        choices=RecurringFrequency.choices,
        default=RecurringFrequency.WEEKLY,
    )
    interval_count = models.PositiveIntegerField(default=1)
    next_run_at = models.DateTimeField()
    last_run_at = models.DateTimeField(null=True, blank=True)
    is_active = models.BooleanField(default=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_recurring_schedules",
    )

    class Meta:
        db_table = "incident_recurring_schedules"
        verbose_name = "Recurring Incident Schedule"
        verbose_name_plural = "Recurring Incident Schedules"
        ordering: ClassVar = ["next_run_at"]
        indexes: ClassVar = [
            models.Index(fields=["organization", "is_active", "next_run_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.organization_id} / {self.title} ({self.frequency})"
