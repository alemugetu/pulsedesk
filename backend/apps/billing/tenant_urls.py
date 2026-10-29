"""Tenant-scoped URL patterns for Billing & Payment Operations."""

from django.urls import path

from billing import views

app_name = "tenant_billing"

urlpatterns = [
    path(
        "history/",
        views.OrganizationBillingHistoryView.as_view(),
        name="history",
    ),
    path(
        "transactions/<str:transaction_id>/",
        views.OrganizationPaymentTransactionDetailView.as_view(),
        name="transaction-detail",
    ),
    path(
        "initiate/",
        views.OrganizationInitiatePaymentView.as_view(),
        name="initiate",
    ),
    path(
        "payment-methods/",
        views.OrganizationPaymentMethodsView.as_view(),
        name="payment-methods",
    ),
    path(
        "plans/",
        views.OrganizationAvailablePlansView.as_view(),
        name="available-plans",
    ),
    path(
        "invoices/",
        views.OrganizationInvoicesView.as_view(),
        name="invoices",
    ),
    path(
        "invoices/<str:invoice_id>/",
        views.OrganizationInvoiceDetailView.as_view(),
        name="invoice-detail",
    ),
    # Chapa Integration (Phase 04B)
    path(
        "chapa/initialize/",
        views.OrganizationChapaInitializeView.as_view(),
        name="chapa-initialize",
    ),
    path(
        "chapa/verify/",
        views.OrganizationChapaVerifyView.as_view(),
        name="chapa-verify",
    ),
    # Manual Payment & Receipts (Phase 04C)
    path(
        "manual/initiate/",
        views.OrganizationManualPaymentInitiateView.as_view(),
        name="manual-initiate",
    ),
    path(
        "transactions/<str:transaction_id>/receipt/",
        views.OrganizationReceiptView.as_view(),
        name="transaction-receipt",
    ),
]
