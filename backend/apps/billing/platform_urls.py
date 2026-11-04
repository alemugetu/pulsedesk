"""Platform-level URL patterns for Billing & Payment Administration."""

from django.urls import path

from billing import views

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
        "transactions/<str:transaction_id>/approve/",
        views.PlatformPaymentApproveView.as_view(),
        name="transaction-approve",
    ),
    path(
        "transactions/<str:transaction_id>/reject/",
        views.PlatformPaymentRejectView.as_view(),
        name="transaction-reject",
    ),
    path(
        "transactions/<str:transaction_id>/receipt/",
        views.PlatformReceiptStreamView.as_view(),
        name="transaction-receipt-stream",
    ),
    path(
        "reconciliation/",
        views.PlatformBillingReconciliationView.as_view(),
        name="reconciliation",
    ),
    path(
        "reconciliation/sync/",
        views.PlatformBillingReconciliationSyncView.as_view(),
        name="reconciliation-sync",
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
