"""
Notification Service —

Service layer for notification creation and management.

Responsibilities:
- Validate organization and recipient membership
- Resolve user notification preferences
- Create notification records
- Determine enabled delivery channels
- Coordinate with delivery dispatcher
- Enqueue asynchronous delivery via Celery

Design decisions:
- All business logic is kept in the service layer, not in API views.
- Delivery is enqueued after transaction commit to ensure data consistency.
- Critical notifications (SLA breaches, escalations) always include in-app delivery.
- User preferences are respected but can be overridden for critical events.
"""

from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Q

from organizations.models import Membership, MembershipStatus, Organization

from .delivery import DeliveryDispatcher
from .models import (
    Notification,
    NotificationPreference,
    NotificationType,
)

User = get_user_model()


class NotificationService:
    """
    Service for creating and managing notifications.

    Coordinates the entire notification lifecycle from creation to delivery.
    Supports both organization-scoped and platform-level notifications.
    """

    def __init__(self):
        self.dispatcher = DeliveryDispatcher()

    def create_notification(
        self,
        organization: Organization | None,
        recipient,
        notification_type: str,
        title: str,
        message: str,
        severity: str = "INFO",
        incident_id: str | None = None,
        escalation_event_id: str | None = None,
        metadata: dict | None = None,
        force_delivery: bool = False,
        channels: list[str] | None = None,
    ) -> Notification:
        """
        Create a notification and enqueue delivery.

        Args:
            organization: The organization that owns the notification (or None for platform-level)
            recipient: The user who should receive the notification
            notification_type: Type of notification (from NotificationType choices)
            title: Notification title
            message: Detailed notification message
            severity: Severity level (from NotificationSeverity choices)
            incident_id: Optional related incident ID
            escalation_event_id: Optional related escalation event ID
            metadata: Optional dictionary of structured context
            force_delivery: If True, bypass user preferences and deliver to all channels
            channels: Optional explicit list of delivery channels (bypasses preference lookup)

        Returns:
            The created Notification instance

        Raises:
            ValueError: If recipient is not a member of the organization and not platform staff
        """
        # Validate recipient membership (when organization is specified, except for user invitations)
        if (
            notification_type != NotificationType.USER_INVITATION
            and not self._validate_recipient_membership(organization, recipient)
        ):
            org_name = organization.name if organization else "None"
            raise ValueError(f"User {recipient.email} is not a member of organization {org_name}")

        # Create notification record
        notification = Notification.objects.create(
            organization=organization,
            recipient=recipient,
            notification_type=notification_type,
            title=title,
            message=message,
            severity=severity,
            incident_id=incident_id,
            escalation_event_id=escalation_event_id,
            metadata=metadata or {},
        )

        # Determine enabled channels
        if channels is not None:
            delivery_channels = list(channels)
        else:
            # Get user preferences for this organization (or global fallback)
            preferences, _ = NotificationPreference.get_or_create(organization, recipient)
            delivery_channels = self._determine_channels(
                preferences,
                notification_type,
                severity,
                force_delivery,
            )

        # Enqueue delivery after transaction commit
        transaction.on_commit(lambda: self._enqueue_delivery(notification.id, delivery_channels))

        # Publish realtime notification event for important notifications if org context exists
        self._publish_notification_event(notification, incident_id)

        return notification

    @classmethod
    def notify(
        cls,
        recipient,
        notification_type: str,
        title: str,
        message: str,
        organization: Organization | None = None,
        severity: str = "INFO",
        incident_id: str | None = None,
        escalation_event_id: str | None = None,
        metadata: dict | None = None,
        force_delivery: bool = False,
        channels: list[str] | None = None,
    ) -> Notification:
        """Convenience method for creating a notification with optional organization."""
        service = cls()
        return service.create_notification(
            organization=organization,
            recipient=recipient,
            notification_type=notification_type,
            title=title,
            message=message,
            severity=severity,
            incident_id=incident_id,
            escalation_event_id=escalation_event_id,
            metadata=metadata,
            force_delivery=force_delivery,
            channels=channels,
        )

    def notify_platform_admins(
        self,
        notification_type: str,
        title: str,
        message: str,
        severity: str = "INFO",
        metadata: dict | None = None,
        force_delivery: bool = False,
        channels: list[str] | None = None,
    ) -> list[Notification]:
        """Broadcast a notification to all active platform staff and superusers."""
        admin_users = (
            User.objects.filter(is_active=True)
            .filter(Q(is_superuser=True) | Q(is_staff=True))
            .distinct()
        )

        notifications = []
        for admin in admin_users:
            notif = self.create_notification(
                organization=None,
                recipient=admin,
                notification_type=notification_type,
                title=title,
                message=message,
                severity=severity,
                metadata=metadata,
                force_delivery=force_delivery,
                channels=channels,
            )
            notifications.append(notif)
        return notifications

    def notify_organization_admins(
        self,
        organization: Organization,
        notification_type: str,
        title: str,
        message: str,
        severity: str = "INFO",
        metadata: dict | None = None,
        force_delivery: bool = False,
        channels: list[str] | None = None,
    ) -> list[Notification]:
        """Broadcast a notification to all active owners/admins of an organization."""
        memberships = (
            Membership.objects.filter(
                organization=organization,
                status=MembershipStatus.ACTIVE,
            )
            .filter(
                Q(role__slug__in=["organization-owner", "admin", "owner", "org-admin"])
                | Q(user__is_superuser=True)
            )
            .select_related("user")
        )

        # If no explicit admin membership found (e.g. test setups), fallback to all active members
        if not memberships.exists():
            memberships = Membership.objects.filter(
                organization=organization,
                status=MembershipStatus.ACTIVE,
            ).select_related("user")

        notifications = []
        seen_user_ids = set()
        for membership in memberships:
            if membership.user_id in seen_user_ids:
                continue
            seen_user_ids.add(membership.user_id)
            notif = self.create_notification(
                organization=organization,
                recipient=membership.user,
                notification_type=notification_type,
                title=title,
                message=message,
                severity=severity,
                metadata=metadata,
                force_delivery=force_delivery,
                channels=channels,
            )
            notifications.append(notif)
        return notifications

    def _validate_recipient_membership(
        self,
        organization: Organization | None,
        recipient,
    ) -> bool:
        """
        Validate that the recipient is an active member of the organization,
        or permit recipient if notification is platform-level or recipient is staff.
        """
        if organization is None:
            return True

        if getattr(recipient, "is_superuser", False) or getattr(recipient, "is_staff", False):
            return True

        return Membership.objects.filter(
            organization=organization,
            user=recipient,
            status=MembershipStatus.ACTIVE,
        ).exists()

    def _determine_channels(
        self,
        preferences: NotificationPreference,
        notification_type: str,
        severity: str,
        force_delivery: bool,
    ) -> list[str]:
        """
        Determine which delivery channels should be used.

        Args:
            preferences: User's notification preferences
            notification_type: Type of notification
            severity: Severity level
            force_delivery: Whether to bypass preferences

        Returns:
            List of enabled channel identifiers
        """
        channels = []

        if force_delivery:
            return ["EMAIL", "IN_APP"]

        # Respect user preferences
        if preferences.email_enabled:
            channels.append("EMAIL")
        if preferences.in_app_enabled:
            channels.append("IN_APP")

        # Critical notifications always include in-app delivery
        if severity == "CRITICAL" and "IN_APP" not in channels:
            channels.append("IN_APP")

        # Operational escalations always include in-app delivery
        if notification_type == NotificationType.ESCALATION_TRIGGERED and "IN_APP" not in channels:
            channels.append("IN_APP")

        # Security-critical events always deliver to both email and in-app
        if notification_type in {
            NotificationType.SECURITY_ALERT,
            NotificationType.PASSWORD_RESET,
        }:
            if "IN_APP" not in channels:
                channels.append("IN_APP")
            if "EMAIL" not in channels:
                channels.append("EMAIL")

        return channels

    def _enqueue_delivery(self, notification_id: str, channels: list[str]) -> None:
        """
        Enqueue asynchronous notification delivery via Celery.

        Args:
            notification_id: The notification ID to deliver
            channels: List of channels to deliver through
        """
        from .tasks import deliver_notification_task

        deliver_notification_task.delay(notification_id, channels)

    def _publish_notification_event(
        self,
        notification: Notification,
        incident_id: str | None,
    ) -> None:
        """
        Publish realtime notification event for important notifications.

        Only publishes for critical/important notification types to avoid noise.

        Args:
            notification: The notification that was created
            incident_id: Optional incident ID for context
        """
        from realtime.services import RealtimeEventService

        try:
            # Get incident number if incident_id is provided
            incident_number = None
            if incident_id:
                from incidents.models import Incident

                try:
                    incident = Incident.objects.get(id=incident_id)
                    incident_number = incident.incident_number
                except Incident.DoesNotExist:
                    pass

            RealtimeEventService.publish_notification_created(
                notification_id=str(notification.id),
                notification_type=notification.notification_type,
                incident_id=incident_id,
                incident_number=incident_number,
                organization_id=(
                    str(notification.organization_id) if notification.organization_id else None
                ),
                recipient_id=str(notification.recipient_id),
                title=notification.title,
                message=notification.message,
                severity=notification.severity,
            )
        except Exception:
            # Log error but don't fail notification creation
            import logging

            logger = logging.getLogger(__name__)
            logger.exception(
                "Failed to publish notification event for notification %s",
                notification.id,
                extra={
                    "notification_id": str(notification.id),
                    "event": "realtime_error",
                },
            )

    def create_sla_warning_notification(
        self,
        organization: Organization,
        recipient,
        incident_id: str,
        incident_title: str,
        deadline_str: str,
    ) -> Notification:
        """
        Create an SLA warning notification.

        Args:
            organization: The organization
            recipient: The user to notify
            incident_id: The incident ID
            incident_title: The incident title
            deadline_str: Formatted deadline string

        Returns:
            The created Notification instance
        """
        title = f"SLA Warning: {incident_title}"
        message = (
            f"Incident {incident_id} is approaching its SLA deadline. "
            f"Deadline: {deadline_str}. Please acknowledge or resolve the incident."
        )

        return self.create_notification(
            organization=organization,
            recipient=recipient,
            notification_type="SLA_WARNING",
            title=title,
            message=message,
            severity="WARNING",
            incident_id=incident_id,
        )

    def create_sla_breach_notification(
        self,
        organization: Organization,
        recipient,
        incident_id: str,
        incident_title: str,
        deadline_str: str,
    ) -> Notification:
        """
        Create an SLA breach notification.

        Args:
            organization: The organization
            recipient: The user to notify
            incident_id: The incident ID
            incident_title: The incident title
            deadline_str: Formatted deadline string

        Returns:
            The created Notification instance
        """
        title = f"SLA Breached: {incident_title}"
        message = (
            f"Incident {incident_id} has breached its SLA deadline. "
            f"Deadline was: {deadline_str}. Immediate attention required."
        )

        return self.create_notification(
            organization=organization,
            recipient=recipient,
            notification_type="SLA_BREACH",
            title=title,
            message=message,
            severity="CRITICAL",
            incident_id=incident_id,
            force_delivery=True,  # Force delivery for critical SLA breaches
        )

    def create_escalation_notification(
        self,
        organization: Organization,
        recipient,
        escalation_event_id: str,
        incident_id: str,
        incident_title: str,
        escalation_level: int,
        target_type: str,
    ) -> Notification:
        """
        Create an escalation triggered notification.

        Args:
            organization: The organization
            recipient: The user to notify
            escalation_event_id: The escalation event ID
            incident_id: The incident ID
            incident_title: The incident title
            escalation_level: The escalation level number
            target_type: The escalation target type

        Returns:
            The created Notification instance
        """
        title = f"Escalation Level {escalation_level}: {incident_title}"
        message = (
            f"Incident {incident_id} has escalated to level {escalation_level}. "
            f"Target: {target_type}. Please take appropriate action."
        )

        return self.create_notification(
            organization=organization,
            recipient=recipient,
            notification_type="ESCALATION_TRIGGERED",
            title=title,
            message=message,
            severity="CRITICAL",
            incident_id=incident_id,
            escalation_event_id=escalation_event_id,
            force_delivery=True,  # Force delivery for escalations
        )
