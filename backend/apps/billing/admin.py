from django.contrib import admin

from billing.models import Invoice, PaymentMethodConfig, PaymentTransaction


@admin.register(PaymentMethodConfig)
class PaymentMethodConfigAdmin(admin.ModelAdmin):
    list_display = ("name", "code", "method_type", "is_active", "display_order")
    list_filter = ("method_type", "is_active")
    search_fields = ("name", "code", "account_name", "account_number")
    ordering = ("display_order", "name")


@admin.register(PaymentTransaction)
class PaymentTransactionAdmin(admin.ModelAdmin):
    list_display = (
        "tx_ref",
        "organization",
        "plan",
        "amount",
        "currency",
        "status",
        "payment_method_type",
        "created_at",
    )
    list_filter = ("status", "payment_method_type", "billing_cycle")
    search_fields = ("tx_ref", "organization__name", "gateway_reference")
    readonly_fields = ("created_at", "updated_at")


@admin.register(Invoice)
class InvoiceAdmin(admin.ModelAdmin):
    list_display = (
        "invoice_number",
        "organization",
        "amount",
        "currency",
        "status",
        "issued_at",
    )
    list_filter = ("status", "billing_cycle")
    search_fields = ("invoice_number", "organization__name")
    readonly_fields = ("created_at", "updated_at")
