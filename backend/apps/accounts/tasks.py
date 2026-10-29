"""
Celery tasks for the accounts application.
Handles asynchronous email delivery so HTTP requests are never blocked.
"""

from __future__ import annotations

import logging

from django.contrib.auth import get_user_model

from celery import shared_task

logger = logging.getLogger("celery.task")
User = get_user_model()


@shared_task(
    bind=True,
    name="accounts.send_verification_email",
    max_retries=3,
    default_retry_delay=60,
)
def send_verification_email_task(self, user_id: str, verification_token: str) -> bool:
    """
    Send verification email to user asynchronously via Celery worker.

    Args:
        user_id: UUID of user to verify.
        verification_token: Signed verification token.

    Returns:
        bool: True if email sent successfully.
    """
    from accounts.email_services import EmailService

    try:
        user = User.objects.get(id=user_id)
    except User.DoesNotExist:
        logger.warning(
            "User %s does not exist, skipping verification email",
            user_id,
            extra={"task_name": self.name, "task_id": self.request.id},
        )
        return False

    try:
        EmailService.send_verification_email(user, verification_token)
        return True
    except Exception as exc:
        logger.error(
            "Failed to send verification email for user %s: %s",
            user_id,
            exc,
            extra={
                "task_name": self.name,
                "task_id": self.request.id,
                "retry_count": self.request.retries,
            },
            exc_info=True,
        )
        raise self.retry(exc=exc)
