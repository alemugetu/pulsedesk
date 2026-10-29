from django.urls import include, path

from billing import views

app_name = "billing"

urlpatterns = [
    path("platform/", include("billing.platform_urls")),
    path("webhooks/chapa/", views.ChapaWebhookView.as_view(), name="chapa-webhook"),
]
