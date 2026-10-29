"""Celery tasks for subscription lifecycle management."""

from __future__ import annotations

import logging

from django.utils import timezone

from celery import shared_task
from subscriptions.models import Subscription, SubscriptionStatus

logger = logging.getLogger("celery.task")


@shared_task(name="subscriptions.expire_overdue_trials")
def expire_overdue_trials() -> dict[str, int]:
    """
    Periodic task to sweep and expire overdue trial subscriptions.

    Transitions subscriptions with status=TRIALING and trial_end in the past
    to status=EXPIRED.
    """
    now = timezone.now()
    overdue_subs = Subscription.objects.filter(
        status=SubscriptionStatus.TRIALING,
        trial_end__isnull=False,
        trial_end__lt=now,
    )
    count = overdue_subs.update(status=SubscriptionStatus.EXPIRED, updated_at=now)
    if count:
        logger.info("Automatically expired %d overdue trial subscription(s).", count)
    return {"expired": count}
