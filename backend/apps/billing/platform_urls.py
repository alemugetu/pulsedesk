"""Platform-level URL patterns for Billing & Payment Administration."""

from billing import views
from django.urls import path

app_name = "platform_billing"

urlpatterns = [
    path(
        "transactions/",
        views.PlatformPaymentTransactionListView.as_view(),
        name="transactions",
    ),
    path(
        "transactions/<str:transaction_id>/",
        views.PlatformPaymentTransactionDetailView.as_view(),
        name="transaction-detail",
    ),
    path(
        "payment-methods/",
        views.PlatformPaymentMethodListView.as_view(),
        name="payment-methods",
    ),
    path(
        "payment-methods/<uuid:config_id>/",
        views.PlatformPaymentMethodDetailView.as_view(),
        name="payment-method-detail",
    ),
]
