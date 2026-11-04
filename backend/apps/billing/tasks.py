"""
Celery asynchronous and periodic tasks for Billing & Payment Operations.
"""

from __future__ import annotations

import logging
from typing import Any

from celery import shared_task

logger = logging.getLogger(__name__)


@shared_task(name="billing.reconcile_gateway_payments")
def reconcile_gateway_payments(
    older_than_minutes: int = 15,
    max_records: int = 50,
) -> dict[str, Any]:
    """
    Periodic task to sweep and reconcile pending gateway payments.
    Ensures dropped webhooks or abandoned checkout sessions are automatically reconciled.
    """
    from billing.reconciliation import PaymentReconciliationService

    logger.info("Executing scheduled billing gateway reconciliation sweep...")
    result = PaymentReconciliationService.reconcile_gateway_transactions(
        older_than_minutes=older_than_minutes,
        max_records=max_records,
    )
    logger.info(
        "Scheduled billing reconciliation finished: %s",
        result,
    )
    return result
