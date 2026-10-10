"""Default root URL dispatcher for billing."""

from django.urls import include, path

app_name = "billing"

urlpatterns = [
    path("platform/", include("billing.platform_urls")),
]
