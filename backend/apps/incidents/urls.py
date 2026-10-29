from django.urls import path

from incidents import views

app_name = "incidents"

urlpatterns = [
    # Incident categories list / create
    path(
        "incident-categories/",
        views.IncidentCategoryListCreateView.as_view(),
        name="category-list",
    ),
    # Incident category detail / update
    path(
        "incident-categories/<uuid:category_id>/",
        views.IncidentCategoryDetailView.as_view(),
        name="category-detail",
    ),
    # Incident templates list / create
    path(
        "incident-templates/",
        views.IncidentTemplateListCreateView.as_view(),
        name="template-list",
    ),
    # Incident template detail / patch / delete
    path(
        "incident-templates/<uuid:template_id>/",
        views.IncidentTemplateDetailView.as_view(),
        name="template-detail",
    ),
    # Incidents list / create
    path(
        "incidents/",
        views.IncidentListCreateView.as_view(),
        name="incident-list",
    ),
    # Bulk incident actions
    path(
        "incidents/bulk/",
        views.IncidentBulkActionView.as_view(),
        name="incident-bulk",
    ),
    # Duplicate detection (pre-creation query)
    path(
        "incidents/detect-duplicates/",
        views.IncidentDuplicateDetectionView.as_view(),
        name="incident-detect-duplicates",
    ),
    # Incident clone
    path(
        "incidents/<uuid:incident_id>/clone/",
        views.IncidentCloneView.as_view(),
        name="incident-clone",
    ),
    # Incident detail / patch
    path(
        "incidents/<uuid:incident_id>/",
        views.IncidentDetailView.as_view(),
        name="incident-detail",
    ),
    # Incident watchers (list / toggle)
    path(
        "incidents/<uuid:incident_id>/watchers/",
        views.IncidentWatchersView.as_view(),
        name="incident-watchers",
    ),
    path(
        "incidents/<uuid:incident_id>/watch/",
        views.IncidentWatchersView.as_view(),
        name="incident-watch-toggle",
    ),
    # Incident timeline / unified activity feed
    path(
        "incidents/<uuid:incident_id>/timeline/",
        views.IncidentTimelineView.as_view(),
        name="incident-timeline",
    ),
    # Incident relationships (list / create)
    path(
        "incidents/<uuid:incident_id>/relationships/",
        views.IncidentRelationshipListCreateView.as_view(),
        name="incident-relationships",
    ),
    # Incident relationship detail / delete
    path(
        "incidents/<uuid:incident_id>/relationships/<uuid:relationship_id>/",
        views.IncidentRelationshipDetailView.as_view(),
        name="incident-relationship-detail",
    ),
    # Incident merge
    path(
        "incidents/<uuid:incident_id>/merge/",
        views.IncidentMergeView.as_view(),
        name="incident-merge",
    ),
    # Incident duplicate candidates
    path(
        "incidents/<uuid:incident_id>/duplicates/",
        views.IncidentDuplicateDetectionView.as_view(),
        name="incident-duplicates",
    ),
    # Custom fields list / create
    path(
        "custom-fields/",
        views.CustomFieldDefinitionListCreateView.as_view(),
        name="custom-field-list",
    ),
    # Custom field detail / patch / delete
    path(
        "custom-fields/<uuid:field_id>/",
        views.CustomFieldDefinitionDetailView.as_view(),
        name="custom-field-detail",
    ),
    # Recurring schedules list / create
    path(
        "recurring-schedules/",
        views.RecurringIncidentScheduleListCreateView.as_view(),
        name="recurring-schedule-list",
    ),
    # Recurring schedule detail / patch / delete
    path(
        "recurring-schedules/<uuid:schedule_id>/",
        views.RecurringIncidentScheduleDetailView.as_view(),
        name="recurring-schedule-detail",
    ),
    # Recurring schedule manual trigger
    path(
        "recurring-schedules/<uuid:schedule_id>/trigger/",
        views.RecurringIncidentScheduleTriggerView.as_view(),
        name="recurring-schedule-trigger",
    ),
]
