"""
Notification Event Bus and Dispatching — Phase 05A

Centralized communication and event dispatching for PulseDesk platform.
Coordinates notification dispatch for user lifecycle, billing, subscriptions,
security, and operational events.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from typing import TYPE_CHECKING, Any

from django.contrib.auth import get_user_model

from .models import Notification, NotificationSeverity, NotificationType
from .services import NotificationService

if TYPE_CHECKING:
    from organizations.models import Organization

User = get_user_model()
logger = logging.getLogger(__name__)


@dataclass
class NotificationEvent:
    """Standardized event envelope for platform notifications."""

    event_type: str
    title: str
    message: str
    recipient: Any = None  # User instance or None if broadcasting to admins
    organization: Organization | None = None
    severity: str = NotificationSeverity.INFO
    metadata: dict[str, Any] = field(default_factory=dict)
    force_delivery: bool = False
    incident_id: str | None = None
    escalation_event_id: str | None = None


def dispatch_notification_event(event: NotificationEvent) -> Notification | list[Notification]:
    """
    Dispatch a notification event via NotificationService.

    If recipient is provided, creates a single notification.
    If recipient is None and event is platform-level, broadcasts to platform admins.
    """
    service = NotificationService()

    if event.recipient is not None:
        return service.create_notification(
            organization=event.organization,
            recipient=event.recipient,
            notification_type=event.event_type,
            title=event.title,
            message=event.message,
            severity=event.severity,
            incident_id=event.incident_id,
            escalation_event_id=event.escalation_event_id,
            metadata=event.metadata,
            force_delivery=event.force_delivery,
        )

    # Broadcast to platform admins if no recipient specified
    return service.notify_platform_admins(
        notification_type=event.event_type,
        title=event.title,
        message=event.message,
        severity=event.severity,
        metadata=event.metadata,
        force_delivery=event.force_delivery,
    )


# ---------------------------------------------------------------------------
# High-Level Event Triggers
# ---------------------------------------------------------------------------


def send_welcome_notification(user, organization: Organization | None = None) -> Notification:
    """Send a welcome notification to a newly registered or onboarded user."""
    title = "Welcome to PulseDesk!"
    message = (
        f"Hello {user.first_name or user.email}, welcome to PulseDesk! "
        "Your account is ready. Explore the operations dashboard and configure your profile."
    )
    event = NotificationEvent(
        event_type=NotificationType.WELCOME,
        recipient=user,
        organization=organization,
        title=title,
        message=message,
        severity=NotificationSeverity.INFO,
        metadata={"user_id": str(user.id), "email": user.email},
    )
    return dispatch_notification_event(event)  # type: ignore[return-value]


def send_user_invitation(
    user,
    organization: Organization,
    inviter=None,
    role_name: str | None = None,
    action_url: str | None = None,
) -> Notification:
    """Send an invitation email to a user to join an organization."""
    inviter_email = (
        getattr(inviter, "email", str(inviter)) if inviter else "An organization administrator"
    )
    role_str = role_name or "Member"
    title = f"Invitation to join {organization.name}"
    message = (
        f"{inviter_email} has invited you to join organization {organization.name} as {role_str}."
    )
    metadata = {
        "organization_id": str(organization.id),
        "organization_name": organization.name,
        "inviter_email": inviter_email,
        "role_name": role_str,
        "action_url": action_url or f"/app/accept-invite?org={organization.id}",
    }
    event = NotificationEvent(
        event_type=NotificationType.USER_INVITATION,
        recipient=user,
        organization=organization,
        title=title,
        message=message,
        severity=NotificationSeverity.INFO,
        metadata=metadata,
        force_delivery=True,
    )
    return dispatch_notification_event(event)  # type: ignore[return-value]


def send_security_alert(
    user,
    action: str,
    ip_address: str | None = None,
    details: str | None = None,
) -> Notification:
    """Send a critical security alert (e.g. password change, new device login)."""
    title = f"Security Alert: {action}"
    ip_text = f" from IP address {ip_address}" if ip_address else ""
    detail_text = f" Details: {details}." if details else ""
    message = (
        f"A security event was detected on your account: {action}{ip_text}.{detail_text} "
        "If this was not you, please secure your account immediately."
    )
    event = NotificationEvent(
        event_type=NotificationType.SECURITY_ALERT,
        recipient=user,
        organization=None,
        title=title,
        message=message,
        severity=NotificationSeverity.CRITICAL,
        force_delivery=True,
        metadata={
            "action": action,
            "ip_address": ip_address,
            "details": details,
        },
    )
    return dispatch_notification_event(event)  # type: ignore[return-value]


def send_password_reset_alert(user, ip_address: str | None = None) -> Notification:
    """Send an alert confirming password reset requested or updated."""
    title = "Password Reset Notification"
    ip_text = f" from IP {ip_address}" if ip_address else ""
    message = (
        f"Your PulseDesk password was recently changed or reset{ip_text}. "
        "If you did not perform this action, contact security support right away."
    )
    event = NotificationEvent(
        event_type=NotificationType.PASSWORD_RESET,
        recipient=user,
        organization=None,
        title=title,
        message=message,
        severity=NotificationSeverity.CRITICAL,
        force_delivery=True,
        metadata={"ip_address": ip_address},
    )
    return dispatch_notification_event(event)  # type: ignore[return-value]


def send_subscription_notification(
    organization: Organization,
    event_type: str,
    plan_name: str,
    recipient=None,
) -> list[Notification] | Notification:
    """Send subscription status notifications (ACTIVATED or UPGRADED)."""
    action_text = (
        "upgraded to" if event_type == NotificationType.SUBSCRIPTION_UPGRADED else "activated on"
    )
    title = f"Subscription {event_type.replace('_', ' ').title()}: {plan_name}"
    message = (
        f"Organization {organization.name} has successfully {action_text} the {plan_name} plan. "
        "All associated features and entitlements are now active."
    )
    metadata = {
        "organization_id": str(organization.id),
        "plan_name": plan_name,
        "event_type": event_type,
    }

    service = NotificationService()
    if recipient:
        return service.create_notification(
            organization=organization,
            recipient=recipient,
            notification_type=event_type,
            title=title,
            message=message,
            severity=NotificationSeverity.INFO,
            metadata=metadata,
        )
    return service.notify_organization_admins(
        organization=organization,
        notification_type=event_type,
        title=title,
        message=message,
        severity=NotificationSeverity.INFO,
        metadata=metadata,
    )


def send_payment_outcome_notification(
    organization: Organization,
    recipient,
    transaction_ref: str,
    status: str,
    amount: Any,
    currency: str,
    rejection_reason: str | None = None,
) -> Notification:
    """Send a notification regarding payment outcome (RECEIVED, REJECTED)."""
    is_settled = status.upper() in {"COMPLETED", "SETTLED", "SUCCESS"}
    event_type = (
        NotificationType.PAYMENT_RECEIVED if is_settled else NotificationType.PAYMENT_REJECTED
    )
    severity = NotificationSeverity.INFO if is_settled else NotificationSeverity.WARNING

    if is_settled:
        title = f"Payment Confirmed ({currency} {amount})"
        message = (
            f"Your payment of {currency} {amount} (Ref: {transaction_ref}) "
            f"for {organization.name} has been confirmed."
        )
    else:
        title = f"Payment Verification Rejected ({currency} {amount})"
        reason_text = f" Reason: {rejection_reason}." if rejection_reason else ""
        message = (
            f"Your payment transaction (Ref: {transaction_ref}) for {organization.name} "
            f"could not be verified.{reason_text} Please review and resubmit."
        )

    metadata = {
        "transaction_ref": transaction_ref,
        "status": status,
        "amount": str(amount),
        "currency": currency,
        "rejection_reason": rejection_reason,
    }

    event = NotificationEvent(
        event_type=event_type,
        recipient=recipient,
        organization=organization,
        title=title,
        message=message,
        severity=severity,
        metadata=metadata,
    )
    return dispatch_notification_event(event)  # type: ignore[return-value]


def send_payment_review_alert(
    organization: Organization,
    transaction_ref: str,
    amount: Any,
    currency: str,
    channel: str | None = None,
) -> list[Notification]:
    """Alert platform administrators that a manual payment transaction requires verification."""
    title = f"Payment Review Required: {organization.name}"
    channel_text = f" via {channel}" if channel else ""
    message = (
        f"A manual bank/wallet transfer{channel_text} for {currency} {amount} "
        f"(Ref: {transaction_ref}) was submitted by {organization.name} and is awaiting review."
    )
    metadata = {
        "organization_id": str(organization.id),
        "transaction_ref": transaction_ref,
        "amount": str(amount),
        "currency": currency,
        "channel": channel,
        "action_url": f"/app/platform/billing?tx_ref={transaction_ref}",
    }

    event = NotificationEvent(
        event_type=NotificationType.PAYMENT_REVIEW_REQUIRED,
        recipient=None,  # Broadcast to platform staff
        organization=None,
        title=title,
        message=message,
        severity=NotificationSeverity.WARNING,
        metadata=metadata,
    )
    return dispatch_notification_event(event)


def send_organization_status_notification(
    organization: Organization,
    new_status: str,
    reason: str | None = None,
) -> list[Notification]:
    """Notify organization administrators when tenant lifecycle status changes (e.g. SUSPENDED, ARCHIVED, ACTIVE)."""
    title = f"Organization Status Updated: {new_status}"
    reason_text = f" Reason: {reason}." if reason else ""
    message = (
        f"The status of {organization.name} has been transitioned to {new_status}.{reason_text}"
    )
    metadata = {
        "organization_id": str(organization.id),
        "status": new_status,
        "reason": reason,
    }

    service = NotificationService()
    return service.notify_organization_admins(
        organization=organization,
        notification_type=NotificationType.ORGANIZATION_STATUS_CHANGED,
        title=title,
        message=message,
        severity=(
            NotificationSeverity.WARNING
            if new_status in {"SUSPENDED", "ARCHIVED"}
            else NotificationSeverity.INFO
        ),
        metadata=metadata,
        force_delivery=True,
    )
