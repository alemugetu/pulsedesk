"""URL routing for platform administration foundation."""

from django.urls import path
from platform_admin import views

app_name = "platform_admin"

urlpatterns = [
    path("auth/status/", views.PlatformAuthStatusView.as_view(), name="auth-status"),
    path(
        "auth/superuser-check/",
        views.PlatformSuperuserCheckView.as_view(),
        name="superuser-check",
    ),
]
