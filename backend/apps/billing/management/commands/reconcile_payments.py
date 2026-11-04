"""
Django management command to reconcile pending billing transactions with payment gateways.
"""

from __future__ import annotations

from typing import Any

from django.core.management.base import BaseCommand

from billing.reconciliation import PaymentReconciliationService


class Command(BaseCommand):
    help = "Reconcile pending payment transactions against payment gateways (e.g. Chapa)."

    def add_arguments(self, parser) -> None:
        parser.add_argument(
            "--older-than-minutes",
            type=int,
            default=15,
            help="Minimum age in minutes of pending transactions to reconcile (default: 15).",
        )
        parser.add_argument(
            "--max-records",
            type=int,
            default=50,
            help="Maximum number of transactions to reconcile in one pass (default: 50).",
        )
        parser.add_argument(
            "--auto-expire-hours",
            type=int,
            default=24,
            help="Hours before uncompleted pending transactions are expired/cancelled (default: 24).",
        )

    def handle(self, *args: Any, **options: Any) -> None:
        older_than = options["older_than_minutes"]
        max_records = options["max_records"]
        auto_expire = options["auto_expire_hours"]

        self.stdout.write(
            f"Starting billing reconciliation (older_than={older_than}m, max={max_records}, expire={auto_expire}h)..."
        )

        result = PaymentReconciliationService.reconcile_gateway_transactions(
            older_than_minutes=older_than,
            max_records=max_records,
            auto_expire_hours=auto_expire,
        )

        self.stdout.write(
            self.style.SUCCESS(
                f"Reconciliation completed successfully!\n"
                f"  Checked:       {result['checked']}\n"
                f"  Settled:       {result['settled']}\n"
                f"  Failed:        {result['failed']}\n"
                f"  Expired:       {result['expired']}\n"
                f"  Still Pending: {result['still_pending']}\n"
                f"  Errors:        {len(result['errors'])}"
            )
        )
        if result["settled_tx_refs"]:
            self.stdout.write(f"Settled Transactions: {', '.join(result['settled_tx_refs'])}")
