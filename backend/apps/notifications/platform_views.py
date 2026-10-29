"""
Platform Administration Views for Notifications & Delivery Management.

Provides platform-level controls for:
- Delivery monitoring and metrics across all organizations
- Manual retry for failed notification deliveries
- Notification template catalog, live preview, and test sends
- Platform-wide system announcements and broadcasts
"""

import logging

from django.contrib.auth import get_user_model
from django.db.models import Q
from django.template.loader import render_to_string
from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from drf_spectacular.utils import OpenApiParameter, extend_schema
from platform_admin.permissions import IsPlatformStaff

from .delivery import DeliveryDispatcher, EmailDeliveryAdapter
from .models import (
    DeliveryChannel,
    DeliveryStatus,
    Notification,
    NotificationDelivery,
    NotificationSeverity,
    NotificationType,
)
from .serializers import (
    NotificationDeliveryMetricsSerializer,
    NotificationDeliverySerializer,
    NotificationTemplatePreviewRequestSerializer,
    NotificationTemplatePreviewResponseSerializer,
    NotificationTemplateSerializer,
    NotificationTemplateTestSendSerializer,
    PlatformBroadcastSerializer,
)
from .services import NotificationService
from .tasks import retry_failed_deliveries, retry_single_delivery_task

User = get_user_model()


class StandardPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100


class PlatformNotificationDeliveryListView(generics.ListAPIView):
    """
    List notification deliveries across all organizations with advanced filtering.
    """

    permission_classes = (permissions.IsAuthenticated, IsPlatformStaff)
    serializer_class = NotificationDeliverySerializer
    pagination_class = StandardPagination

    @extend_schema(
        summary="List notification deliveries",
        description="Filter delivery records by channel, status, organization, type, or recipient.",
        parameters=[
            OpenApiParameter(
                name="status",
                description="Filter by status (PENDING, SENT, FAILED)",
                required=False,
                type=str,
            ),
            OpenApiParameter(
                name="channel",
                description="Filter by channel (EMAIL, IN_APP)",
                required=False,
                type=str,
            ),
            OpenApiParameter(
                name="organization_id",
                description="Filter by organization UUID",
                required=False,
                type=str,
            ),
            OpenApiParameter(
                name="notification_type",
                description="Filter by notification type",
                required=False,
                type=str,
            ),
            OpenApiParameter(
                name="search",
                description="Search recipient email or notification title",
                required=False,
                type=str,
            ),
        ],
    )
    def get_queryset(self):
        queryset = NotificationDelivery.objects.select_related(
            "notification",
            "notification__recipient",
            "notification__organization",
        ).order_by("-created_at")

        status_param = self.request.query_params.get("status")
        if status_param:
            queryset = queryset.filter(status=status_param.upper())

        channel_param = self.request.query_params.get("channel")
        if channel_param:
            queryset = queryset.filter(channel=channel_param.upper())

        org_id = self.request.query_params.get("organization_id")
        if org_id:
            if org_id.lower() in ["null", "none", "platform"]:
                queryset = queryset.filter(notification__organization__isnull=True)
            else:
                queryset = queryset.filter(notification__organization_id=org_id)

        ntype = self.request.query_params.get("notification_type")
        if ntype:
            queryset = queryset.filter(notification__notification_type=ntype.upper())

        search = self.request.query_params.get("search")
        if search:
            search = search.strip()
            queryset = queryset.filter(
                Q(notification__title__icontains=search)
                | Q(notification__recipient__email__icontains=search)
            )

        return queryset


class PlatformNotificationDeliveryMetricsView(APIView):
    """
    Aggregated delivery analytics and health metrics for the communication engine.
    """

    permission_classes = (permissions.IsAuthenticated, IsPlatformStaff)

    @extend_schema(
        summary="Get delivery monitoring metrics",
        description="Get delivery stats, success rates, and channel breakdowns.",
        responses={200: NotificationDeliveryMetricsSerializer},
    )
    def get(self, request):
        total = NotificationDelivery.objects.count()
        sent = NotificationDelivery.objects.filter(status=DeliveryStatus.SENT).count()
        failed = NotificationDelivery.objects.filter(status=DeliveryStatus.FAILED).count()
        pending = NotificationDelivery.objects.filter(status=DeliveryStatus.PENDING).count()

        success_rate = round((sent / total * 100.0), 2) if total > 0 else 100.0

        email_total = NotificationDelivery.objects.filter(channel=DeliveryChannel.EMAIL).count()
        email_sent = NotificationDelivery.objects.filter(
            channel=DeliveryChannel.EMAIL, status=DeliveryStatus.SENT
        ).count()
        email_failed = NotificationDelivery.objects.filter(
            channel=DeliveryChannel.EMAIL, status=DeliveryStatus.FAILED
        ).count()

        in_app_total = NotificationDelivery.objects.filter(channel=DeliveryChannel.IN_APP).count()
        in_app_sent = NotificationDelivery.objects.filter(
            channel=DeliveryChannel.IN_APP, status=DeliveryStatus.SENT
        ).count()
        in_app_failed = NotificationDelivery.objects.filter(
            channel=DeliveryChannel.IN_APP, status=DeliveryStatus.FAILED
        ).count()

        data = {
            "total_deliveries": total,
            "sent_count": sent,
            "failed_count": failed,
            "pending_count": pending,
            "success_rate_percent": success_rate,
            "email_total": email_total,
            "email_sent": email_sent,
            "email_failed": email_failed,
            "in_app_total": in_app_total,
            "in_app_sent": in_app_sent,
            "in_app_failed": in_app_failed,
        }

        serializer = NotificationDeliveryMetricsSerializer(data=data)
        serializer.is_valid(raise_exception=True)
        return Response(serializer.data)


class PlatformNotificationDeliveryRetryView(APIView):
    """
    Trigger manual retry of failed deliveries.
    """

    permission_classes = (permissions.IsAuthenticated, IsPlatformStaff)

    @extend_schema(
        summary="Retry failed deliveries",
        description="Manually retry a specific delivery or all eligible failed deliveries.",
        request={
            "application/json": {
                "type": "object",
                "properties": {"delivery_id": {"type": "string"}},
            }
        },
        responses={
            200: {
                "type": "object",
                "properties": {"message": {"type": "string"}, "retried_count": {"type": "integer"}},
            }
        },
    )
    def post(self, request):
        delivery_id = request.data.get("delivery_id")

        if delivery_id:
            try:
                delivery = NotificationDelivery.objects.select_related("notification").get(
                    id=delivery_id
                )
            except NotificationDelivery.DoesNotExist:
                return Response(
                    {"detail": f"Delivery {delivery_id} not found."},
                    status=status.HTTP_404_NOT_FOUND,
                )

            success = retry_single_delivery_task(str(delivery.id))
            delivery.refresh_from_db()
            return Response(
                {
                    "message": "Delivery retry processed.",
                    "success": success,
                    "status": delivery.status,
                    "retry_count": delivery.retry_count,
                }
            )

        retried_count = retry_failed_deliveries()
        return Response(
            {
                "message": f"Retried {retried_count} failed deliveries.",
                "retried_count": retried_count,
            }
        )


TEMPLATES_CATALOG = [
    {
        "notification_type": "WELCOME",
        "name": "Welcome Email",
        "category": "security",
        "description": "Sent to new users when their account is created or registered.",
        "subject_template": "Welcome to PulseDesk, {name}!",
        "template_prefix": "welcome",
        "supported_channels": ["EMAIL", "IN_APP"],
        "sample_context": {"name": "Alex Demo", "frontend_url": "http://localhost:5173"},
    },
    {
        "notification_type": "USER_INVITATION",
        "name": "Organization Invitation",
        "category": "security",
        "description": "Sent when an administrator invites a user to join an organization.",
        "subject_template": "Invitation to join {organization_name} on PulseDesk",
        "template_prefix": "user_invitation",
        "supported_channels": ["EMAIL", "IN_APP"],
        "sample_context": {
            "organization_name": "Alpha Corp",
            "action_url": "http://localhost:5173/accept-invite",
        },
    },
    {
        "notification_type": "PASSWORD_RESET",
        "name": "Password Reset Alert",
        "category": "security",
        "description": "Sent when a password reset is requested or completed.",
        "subject_template": "[Security Alert] Password Reset - PulseDesk",
        "template_prefix": "password_reset",
        "supported_channels": ["EMAIL", "IN_APP"],
        "sample_context": {"title": "Password Reset Alert", "message": "Password reset requested."},
    },
    {
        "notification_type": "SECURITY_ALERT",
        "name": "Security Alert",
        "category": "security",
        "description": "Urgent notification regarding account access or suspicious activity.",
        "subject_template": "[Security Alert] {title} - PulseDesk",
        "template_prefix": "security_alert",
        "supported_channels": ["EMAIL", "IN_APP"],
        "sample_context": {
            "title": "Unrecognized Login Detected",
            "message": "Login from new device detected.",
        },
    },
    {
        "notification_type": "SUBSCRIPTION_ACTIVATED",
        "name": "Subscription Activated",
        "category": "billing",
        "description": "Sent upon successful activation of an organization subscription plan.",
        "subject_template": "{title} - PulseDesk",
        "template_prefix": "subscription_confirmed",
        "supported_channels": ["EMAIL", "IN_APP"],
        "sample_context": {
            "title": "Subscription Activated",
            "message": "Professional Plan active.",
        },
    },
    {
        "notification_type": "SUBSCRIPTION_UPGRADED",
        "name": "Subscription Upgraded",
        "category": "billing",
        "description": "Sent when an organization upgrades their subscription plan.",
        "subject_template": "{title} - PulseDesk",
        "template_prefix": "subscription_confirmed",
        "supported_channels": ["EMAIL", "IN_APP"],
        "sample_context": {
            "title": "Plan Upgraded to Enterprise",
            "message": "Your upgrade is complete.",
        },
    },
    {
        "notification_type": "PAYMENT_RECEIVED",
        "name": "Payment Confirmed",
        "category": "billing",
        "description": "Sent when an online or bank transfer payment is confirmed.",
        "subject_template": "{title} - PulseDesk",
        "template_prefix": "payment_outcome",
        "supported_channels": ["EMAIL", "IN_APP"],
        "sample_context": {
            "title": "Payment Received: ETB 4,500",
            "message": "Payment processed successfully.",
        },
    },
    {
        "notification_type": "PAYMENT_REJECTED",
        "name": "Payment Rejected",
        "category": "billing",
        "description": "Sent when a manual bank transfer or online payment fails.",
        "subject_template": "{title} - PulseDesk",
        "template_prefix": "payment_outcome",
        "supported_channels": ["EMAIL", "IN_APP"],
        "sample_context": {
            "title": "Payment Rejected",
            "message": "Unable to verify transaction slip.",
        },
    },
    {
        "notification_type": "PAYMENT_REVIEW_REQUIRED",
        "name": "Payment Review Required",
        "category": "billing",
        "description": "Sent to administrators when a manual bank receipt is uploaded for review.",
        "subject_template": "[Action Required] {title} - PulseDesk",
        "template_prefix": "payment_review_alert",
        "supported_channels": ["EMAIL", "IN_APP"],
        "sample_context": {
            "title": "New Payment Awaiting Review",
            "message": "Receipt uploaded for review.",
        },
    },
    {
        "notification_type": "SLA_WARNING",
        "name": "SLA Warning Alert",
        "category": "operational",
        "description": "Operational alert when an incident resolution SLA threshold approaches.",
        "subject_template": "[WARNING] {title} - PulseDesk",
        "template_prefix": "sla_warning",
        "supported_channels": ["EMAIL", "IN_APP"],
        "sample_context": {
            "title": "SLA Warning: Payment Gateway",
            "message": "15 minutes until breach.",
        },
    },
    {
        "notification_type": "SLA_BREACH",
        "name": "SLA Breach Notification",
        "category": "operational",
        "description": "High-priority operational alert when an SLA is breached.",
        "subject_template": "[CRITICAL] {title} - PulseDesk",
        "template_prefix": "sla_breach",
        "supported_channels": ["EMAIL", "IN_APP"],
        "sample_context": {
            "title": "SLA Breached: Database Deadlock",
            "message": "Target exceeded by 10 mins.",
        },
    },
    {
        "notification_type": "ESCALATION_TRIGGERED",
        "name": "Incident Escalation",
        "category": "operational",
        "description": "Sent to on-call or management when an incident escalation policy fires.",
        "subject_template": "[CRITICAL] {title} - PulseDesk",
        "template_prefix": "escalation_triggered",
        "supported_channels": ["EMAIL", "IN_APP"],
        "sample_context": {
            "title": "Incident Escalated to Tier 2",
            "message": "Escalated automatically by policy.",
        },
    },
    {
        "notification_type": "INCIDENT_ASSIGNED",
        "name": "Incident Assignment",
        "category": "operational",
        "description": "Sent to a responder when an incident is assigned to them.",
        "subject_template": "{title} - PulseDesk",
        "template_prefix": "notification",
        "supported_channels": ["EMAIL", "IN_APP"],
        "sample_context": {
            "title": "Assigned: Major API Outage INC-102",
            "message": "You have been assigned as lead responder for INC-102.",
            "action_url": "http://localhost:5173/app/incidents",
        },
    },
    {
        "notification_type": "ORGANIZATION_STATUS_CHANGED",
        "name": "Organization Status Change",
        "category": "system",
        "description": "Sent to organization members when organization status is suspended, reactivated, or archived.",
        "subject_template": "{title} - PulseDesk",
        "template_prefix": "organization_status_changed",
        "supported_channels": ["EMAIL", "IN_APP"],
        "sample_context": {
            "title": "Organization Status Updated to Active",
            "message": "Your organization workspace status has been restored to active.",
            "organization_name": "Alpha Corp",
        },
    },
    {
        "notification_type": "SYSTEM_ANNOUNCEMENT",
        "name": "Platform Announcement",
        "category": "system",
        "description": "Platform-wide system announcement to all users or organizations.",
        "subject_template": "{title} - PulseDesk",
        "template_prefix": "notification",
        "supported_channels": ["EMAIL", "IN_APP"],
        "sample_context": {
            "title": "Scheduled Maintenance",
            "message": "Maintenance on Sunday 02:00 UTC.",
        },
    },
]

logger = logging.getLogger(__name__)


class PlatformNotificationTemplateListView(APIView):
    """
    List all available notification and email templates with supported channels and variables.
    """

    permission_classes = (permissions.IsAuthenticated, IsPlatformStaff)

    @extend_schema(
        summary="List notification templates",
        description="Catalogue of all notification and email templates in PulseDesk.",
        responses={200: NotificationTemplateSerializer(many=True)},
    )
    def get(self, request):
        serializer = NotificationTemplateSerializer(TEMPLATES_CATALOG, many=True)
        return Response(serializer.data)


class PlatformNotificationTemplatePreviewView(APIView):
    """
    Render a live preview of an email/notification template with contextual variables.
    """

    permission_classes = (permissions.IsAuthenticated, IsPlatformStaff)

    @extend_schema(
        summary="Preview notification template",
        description="Render the subject and HTML/text body of a template using custom or default context.",
        request=NotificationTemplatePreviewRequestSerializer,
        responses={200: NotificationTemplatePreviewResponseSerializer},
    )
    def post(self, request):
        serializer = NotificationTemplatePreviewRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        ntype = serializer.validated_data["notification_type"].upper()
        custom_context = serializer.validated_data.get("custom_context") or {}

        # Find matching template catalog entry
        template_entry = next(
            (t for t in TEMPLATES_CATALOG if t["notification_type"] == ntype), None
        )
        adapter = EmailDeliveryAdapter()
        prefix = (
            template_entry["template_prefix"]
            if template_entry
            else adapter._get_template_prefix(ntype)
        )

        # Baseline sample context merged with custom context
        full_context = dict(template_entry.get("sample_context", {})) if template_entry else {}
        full_context.update(custom_context)

        # Construct dummy notification with realistic defaults for rendering
        user = request.user
        recipient_user = User(
            email=full_context.get("email") or user.email,
            first_name=full_context.get("name") or getattr(user, "first_name", "") or "Alex",
        )

        default_metadata = {
            "name": recipient_user.first_name,
            "organization_name": full_context.get("organization_name") or "PulseDesk Platform",
            "action_url": full_context.get("action_url") or "http://localhost:5173/app",
            "incident_url": full_context.get("incident_url")
            or "http://localhost:5173/app/incidents",
            "plan_name": full_context.get("plan_name") or "Enterprise Plan",
            "billing_cycle": full_context.get("billing_cycle") or "monthly",
            "amount": full_context.get("amount") or "4,500.00",
            "currency": full_context.get("currency") or "ETB",
            "channel": full_context.get("channel") or "Telebirr",
            "transaction_ref": full_context.get("transaction_ref") or "TX-890214",
            "rejection_reason": full_context.get("rejection_reason")
            or "Verification completed by administrator.",
        }
        for k, v in default_metadata.items():
            if k not in full_context:
                full_context[k] = v

        notification = Notification(
            recipient=recipient_user,
            notification_type=ntype,
            title=full_context.get("title")
            or (template_entry["name"] if template_entry else f"Notification: {ntype}"),
            message=full_context.get("message")
            or "This is a preview of the notification message content.",
            severity=full_context.get("severity") or NotificationSeverity.INFO,
            metadata=full_context,
            created_at=timezone.now(),
        )

        context = adapter._build_email_context(notification)
        context.update(full_context)

        subject = adapter._build_email_subject(notification)
        try:
            html_content = render_to_string(f"emails/notifications/{prefix}.html", context)
        except Exception as e:
            logger.warning("Template HTML render exception for %s: %s", prefix, e)
            html_content = f"<html><body><h2>{notification.title}</h2><p>{notification.message}</p></body></html>"

        try:
            text_content = render_to_string(f"emails/notifications/{prefix}.txt", context)
        except Exception as e:
            logger.warning("Template TXT render exception for %s: %s", prefix, e)
            text_content = f"{notification.title}\n\n{notification.message}"

        resp_data = {
            "notification_type": ntype,
            "subject": subject,
            "html_content": html_content,
            "text_content": text_content,
        }
        return Response(resp_data)


class PlatformNotificationTemplateTestSendView(APIView):
    """
    Send a live test notification to the authenticated staff user or specified email.
    """

    permission_classes = (permissions.IsAuthenticated, IsPlatformStaff)

    @extend_schema(
        summary="Send test notification",
        description="Verify delivery pipelines by triggering a test notification.",
        request=NotificationTemplateTestSendSerializer,
        responses={
            200: {
                "type": "object",
                "properties": {
                    "message": {"type": "string"},
                    "notification_id": {"type": "string"},
                },
            }
        },
    )
    def post(self, request):
        serializer = NotificationTemplateTestSendSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        ntype = serializer.validated_data["notification_type"].upper()
        target_email = serializer.validated_data.get("target_email")
        channels = serializer.validated_data.get("channels") or ["EMAIL", "IN_APP"]

        recipient = request.user
        if target_email and target_email.strip():
            clean_email = target_email.strip().lower()
            target_user = User.objects.filter(email__iexact=clean_email).first()
            if target_user:
                recipient = target_user
            else:
                username_part = clean_email.split("@")[0]
                recipient, _ = User.objects.get_or_create(
                    email=clean_email,
                    defaults={
                        "username": username_part[:30],
                        "first_name": username_part.title(),
                        "is_active": True,
                    },
                )

        template_entry = next(
            (t for t in TEMPLATES_CATALOG if t["notification_type"] == ntype), None
        )
        title = f"[Test Delivery] {template_entry['name'] if template_entry else ntype}"
        message = (
            f"This is a verified test delivery dispatched by platform admin {request.user.email}."
        )

        notification = NotificationService.notify(
            recipient=recipient,
            notification_type=ntype,
            title=title,
            message=message,
            severity=NotificationSeverity.INFO,
            channels=channels,
            metadata={"is_test": True, "dispatched_by": request.user.email},
        )

        # Dispatch delivery synchronously so that the platform admin receives instant verification
        dispatcher = DeliveryDispatcher()
        delivery_results = dispatcher.deliver(notification, channels)

        email_success = (
            delivery_results.get(DeliveryChannel.EMAIL)
            if DeliveryChannel.EMAIL in channels
            else None
        )
        email_error = None
        if email_success is False:
            email_del = NotificationDelivery.objects.filter(
                notification=notification, channel=DeliveryChannel.EMAIL
            ).first()
            if email_del and email_del.error_message:
                email_error = email_del.error_message

        if email_error:
            if (
                "only send testing emails to your own email address" in email_error
                or "validation_error" in email_error
            ):
                msg = f"In-App delivered. Note: Resend test sandbox only allows sending to your account email (alemugetu78@gmail.com). Error: {email_error}"
            else:
                msg = f"In-App delivered, but Email delivery to {recipient.email} failed: {email_error}"
        else:
            msg = f"Test notification for {ntype} delivered successfully to {recipient.email} via {', '.join(channels)}."

        return Response(
            {
                "message": msg,
                "notification_id": str(notification.id),
                "channels": channels,
                "email_status": (
                    "SENT" if email_success else ("FAILED" if email_success is False else "SKIPPED")
                ),
                "email_error": email_error,
                "recipient_email": recipient.email,
            }
        )


class PlatformNotificationBroadcastView(APIView):
    """
    Send a platform-wide or organization-scoped announcement.
    """

    permission_classes = (permissions.IsAuthenticated, IsPlatformStaff)

    @extend_schema(
        summary="Broadcast system notification",
        description="Send an announcement to all platform users or all members of an organization.",
        request=PlatformBroadcastSerializer,
        responses={
            200: {
                "type": "object",
                "properties": {
                    "message": {"type": "string"},
                    "recipients_count": {"type": "integer"},
                },
            }
        },
    )
    def post(self, request):
        serializer = PlatformBroadcastSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        title = serializer.validated_data["title"]
        message = serializer.validated_data["message"]
        severity = serializer.validated_data.get("severity", "INFO")
        org_id = serializer.validated_data.get("organization_id")
        send_email = serializer.validated_data.get("send_email", False)

        channels = ["IN_APP"]
        if send_email:
            channels.append("EMAIL")

        org = None
        if org_id:
            from organizations.models import Organization

            try:
                org = Organization.objects.get(id=org_id)
                users = User.objects.filter(
                    memberships__organization=org, is_active=True
                ).distinct()
            except Organization.DoesNotExist:
                return Response(
                    {"detail": f"Organization {org_id} not found."},
                    status=status.HTTP_404_NOT_FOUND,
                )
        else:
            # Platform-wide broadcast to all active users
            users = User.objects.filter(is_active=True)

        recipients_count = 0
        for user in users:
            NotificationService.notify(
                recipient=user,
                notification_type=NotificationType.SYSTEM_ANNOUNCEMENT,
                title=title,
                message=message,
                severity=severity,
                organization=org,
                channels=channels,
                metadata={"broadcast": True, "broadcast_by": request.user.email},
            )
            recipients_count += 1

        return Response(
            {
                "message": f"Broadcast successfully dispatched to {recipients_count} user(s).",
                "recipients_count": recipients_count,
            }
        )
