"""
Django management command to run an SLA monitoring and automatic escalation cycle.

Usage:
    python manage.py monitor_sla
"""

from django.core.management.base import BaseCommand

from sla.services import SLAMonitoringService


class Command(BaseCommand):
    help = "Run an authoritative SLA monitoring evaluation cycle and trigger due escalations."

    def handle(self, *args, **options):
        self.stdout.write(self.style.NOTICE("Running SLA monitoring and escalation pass..."))
        result = SLAMonitoringService.run()
        summary = result.to_dict()
        self.stdout.write(
            self.style.SUCCESS(
                f"SLA monitoring pass completed: "
                f"{summary.get('examined', 0)} examined, "
                f"{summary.get('breaches', 0)} breaches, "
                f"{summary.get('escalations', 0)} escalations executed, "
                f"{summary.get('warnings', 0)} warnings, "
                f"{summary.get('skipped', 0)} skipped."
            )
        )
