import logging

from celery import shared_task

logger = logging.getLogger(__name__)


@shared_task(name="incidents.generate_recurring_incidents")
def generate_recurring_incidents():
    """
    Periodic Celery Beat sweep to generate due recurring incidents.
    Instantiates new incident tickets and advances next_run_at according to interval.
    """
    from incidents.services import RecurringIncidentService

    try:
        incidents = RecurringIncidentService.generate_due_incidents()
        msg = f"Generated {len(incidents)} recurring incidents successfully."
        logger.info(msg)
        return msg
    except Exception as exc:
        logger.exception("Failed to execute recurring incidents sweep")
        raise exc
