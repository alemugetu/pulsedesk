from billing import views
from django.urls import include, path

app_name = "billing"

urlpatterns = [
    path("platform/", include("billing.platform_urls")),
    path("webhooks/chapa/", views.ChapaWebhookView.as_view(), name="chapa-webhook"),
]
