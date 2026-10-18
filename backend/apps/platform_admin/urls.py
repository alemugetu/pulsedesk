"""URL routing for platform administration foundation."""

from django.urls import include, path
from platform_admin import views
from subscriptions import views as subscription_views

app_name = "platform_admin"

urlpatterns = [
    path("auth/status/", views.PlatformAuthStatusView.as_view(), name="auth-status"),
    path("health/", views.PlatformHealthView.as_view(), name="health"),
    path(
        "auth/superuser-check/",
        views.PlatformSuperuserCheckView.as_view(),
        name="superuser-check",
    ),
    path(
        "organizations/",
        views.PlatformOrganizationListView.as_view(),
        name="organization-list",
    ),
    path(
        "organizations/metrics/",
        views.PlatformOrganizationMetricsView.as_view(),
        name="organization-metrics",
    ),
    path(
        "organizations/<uuid:organization_id>/",
        views.PlatformOrganizationDetailView.as_view(),
        name="organization-detail",
    ),
    path(
        "organizations/<uuid:organization_id>/suspend/",
        views.PlatformOrganizationSuspendView.as_view(),
        name="organization-suspend",
    ),
    path(
        "organizations/<uuid:organization_id>/reactivate/",
        views.PlatformOrganizationReactivateView.as_view(),
        name="organization-reactivate",
    ),
    path(
        "organizations/<uuid:organization_id>/archive/",
        views.PlatformOrganizationArchiveView.as_view(),
        name="organization-archive",
    ),
    path(
        "organizations/<uuid:organization_id>/unarchive/",
        views.PlatformOrganizationUnarchiveView.as_view(),
        name="organization-unarchive",
    ),

    # Platform Administrators Management (Phase 01C)
    path(
        "administrators/",
        views.PlatformAdministratorListView.as_view(),
        name="administrator-list",
    ),
    path(
        "administrators/metrics/",
        views.PlatformAdministratorMetricsView.as_view(),
        name="administrator-metrics",
    ),
    path(
        "administrators/<uuid:user_id>/",
        views.PlatformAdministratorDetailView.as_view(),
        name="administrator-detail",
    ),
    # Platform Subscription & Plan Tier Management (Capability 03 - Phase 03A)
    path(
        "plans/",
        subscription_views.PlatformPlanListView.as_view(),
        name="plan-list",
    ),
    path(
        "plans/<uuid:plan_id>/",
        subscription_views.PlatformPlanDetailView.as_view(),
        name="plan-detail",
    ),
    path(
        "plans/<uuid:plan_id>/status/",
        subscription_views.PlatformPlanStatusView.as_view(),
        name="plan-status",
    ),
    path(
        "organizations/<uuid:organization_id>/subscription/",
        subscription_views.PlatformOrganizationSubscriptionView.as_view(),
        name="organization-subscription",
    ),
    # Platform Billing & Payments (Capability 04 - Phase 04A)
    path(
        "billing/",
        include("billing.platform_urls"),
    ),
    # Platform Notifications & Delivery (Capability 05 - Phase 05D)
    path(
        "notifications/",
        include("notifications.platform_urls"),
    ),
]

