"""URL configuration for subscriptions app."""

from django.urls import path

from subscriptions import views

app_name = "subscriptions"

urlpatterns = [
    path("plans/", views.PlatformPlanListView.as_view(), name="plan-list"),
    path(
        "plans/<uuid:plan_id>/",
        views.PlatformPlanDetailView.as_view(),
        name="plan-detail",
    ),
    path(
        "plans/<uuid:plan_id>/status/",
        views.PlatformPlanStatusView.as_view(),
        name="plan-status",
    ),
    path(
        "organizations/<uuid:organization_id>/subscription/",
        views.PlatformOrganizationSubscriptionView.as_view(),
        name="organization-subscription",
    ),
]
