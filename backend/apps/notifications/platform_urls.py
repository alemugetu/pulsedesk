"""
Platform-level URL patterns for Notifications & Delivery Management.
"""

from django.urls import path

from . import platform_views

app_name = "platform_notifications"

urlpatterns = [
    path(
        "deliveries/",
        platform_views.PlatformNotificationDeliveryListView.as_view(),
        name="deliveries",
    ),
    path(
        "deliveries/metrics/",
        platform_views.PlatformNotificationDeliveryMetricsView.as_view(),
        name="delivery-metrics",
    ),
    path(
        "deliveries/retry/",
        platform_views.PlatformNotificationDeliveryRetryView.as_view(),
        name="delivery-retry",
    ),
    path(
        "templates/",
        platform_views.PlatformNotificationTemplateListView.as_view(),
        name="templates",
    ),
    path(
        "templates/preview/",
        platform_views.PlatformNotificationTemplatePreviewView.as_view(),
        name="template-preview",
    ),
    path(
        "templates/test-send/",
        platform_views.PlatformNotificationTemplateTestSendView.as_view(),
        name="template-test-send",
    ),
    path(
        "broadcast/",
        platform_views.PlatformNotificationBroadcastView.as_view(),
        name="broadcast",
    ),
]
