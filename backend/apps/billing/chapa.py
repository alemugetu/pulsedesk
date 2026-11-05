"""
Chapa Payment Gateway Client & Integration Service.
Startup Capability 04 — Billing & Payment Operations (Phase 04B).

Provides:
1. ChapaClient: Low-level HTTP client for Chapa initialize & verify endpoints with HMAC signature validation.
2. ChapaService: High-level domain service integrating Chapa with PaymentTransaction lifecycle,
   idempotent webhook handling, and server-side verification before subscription activation.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import logging
from decimal import Decimal
from typing import Any

from django.conf import settings
from django.core.exceptions import ValidationError

import requests
from billing.models import PaymentTransaction, PaymentTransactionStatus
from billing.services import BillingService

logger = logging.getLogger(__name__)


class ChapaAPIError(Exception):
    """Custom exception raised when Chapa gateway returns an error response."""

    def __init__(self, message: Any, status_code: int = 400, response_data: dict | None = None):
        if isinstance(message, dict):
            flat_errors = []
            for field, errs in message.items():
                if isinstance(errs, list):
                    flat_errors.append(f"{field}: {', '.join(str(e) for e in errs)}")
                else:
                    flat_errors.append(f"{field}: {errs}")
            formatted_message = (
                "; ".join(flat_errors) if flat_errors else "Payment gateway validation error."
            )
        else:
            formatted_message = str(message)

        super().__init__(formatted_message)
        self.message = formatted_message
        self.status_code = status_code
        self.response_data = response_data or {}


class ChapaClient:
    """Low-level API client for Chapa payment gateway."""

    def __init__(
        self,
        secret_key: str | None = None,
        api_url: str | None = None,
        timeout: int = 15,
    ) -> None:
        self.secret_key = secret_key or getattr(settings, "CHAPA_SECRET_KEY", "")
        base_url = (
            api_url
            or getattr(settings, "CHAPA_API_URL", "https://api.chapa.co/v1")
            or "https://api.chapa.co/v1"
        )
        self.api_url = str(base_url).rstrip("/")
        self.timeout = timeout

    @property
    def headers(self) -> dict[str, str]:
        return {
            "Authorization": f"Bearer {self.secret_key}",
            "Content-Type": "application/json",
        }

    def initialize_transaction(
        self,
        amount: str | Decimal,
        currency: str,
        email: str,
        first_name: str,
        last_name: str,
        tx_ref: str,
        callback_url: str,
        return_url: str,
        customization: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """
        Initiate checkout on Chapa and obtain hosted checkout URL.
        POST /transaction/initialize
        """
        endpoint = f"{self.api_url}/transaction/initialize"
        # Chapa constraint: customization.title must not exceed 16 characters.
        custom_dict = dict(customization) if customization else {}
        raw_title = custom_dict.get("title") or "PulseDesk"
        safe_title = str(raw_title).strip()[:16]

        raw_desc = custom_dict.get("description") or f"Subscription ref {tx_ref}"
        safe_desc = str(raw_desc).strip()[:100]

        payload: dict[str, Any] = {
            "amount": str(amount),
            "currency": currency,
            "email": email,
            "first_name": first_name or "PulseDesk",
            "last_name": last_name or "Customer",
            "tx_ref": tx_ref,
            "callback_url": callback_url,
            "return_url": return_url,
            "customization": {
                "title": safe_title,
                "description": safe_desc,
            },
        }

        try:
            response = requests.post(
                endpoint,
                json=payload,
                headers=self.headers,
                timeout=self.timeout,
            )
        except requests.RequestException as exc:
            logger.error("Chapa initialize request failed: %s", exc)
            raise ChapaAPIError(f"Network error connecting to payment gateway: {exc}") from exc

        try:
            data = response.json()
        except ValueError as exc:
            logger.error(
                "Chapa returned invalid JSON (status=%s): %s", response.status_code, response.text
            )
            raise ChapaAPIError("Payment gateway returned an invalid response.") from exc

        if response.status_code != 200 or data.get("status") != "success":
            message = data.get("message") or "Chapa payment initialization failed."
            logger.warning("Chapa initialize error (status=%s): %s", response.status_code, data)
            raise ChapaAPIError(message, status_code=response.status_code, response_data=data)

        return data.get("data", {})

    def verify_transaction(self, tx_ref: str) -> dict[str, Any]:
        """
        Verify transaction status directly with Chapa server.
        GET /transaction/verify/<tx_ref>
        """
        endpoint = f"{self.api_url}/transaction/verify/{tx_ref}"

        try:
            response = requests.get(
                endpoint,
                headers=self.headers,
                timeout=self.timeout,
            )
        except requests.RequestException as exc:
            logger.error("Chapa verify request failed for tx_ref=%s: %s", tx_ref, exc)
            raise ChapaAPIError(f"Network error verifying payment with gateway: {exc}") from exc

        try:
            data = response.json()
        except ValueError as exc:
            logger.error(
                "Chapa verify returned invalid JSON (status=%s): %s",
                response.status_code,
                response.text,
            )
            raise ChapaAPIError("Payment gateway returned invalid verification data.") from exc

        if response.status_code != 200:
            message = (
                data.get("message")
                or f"Chapa verification failed with code {response.status_code}."
            )
            logger.warning("Chapa verify error (status=%s): %s", response.status_code, data)
            raise ChapaAPIError(message, status_code=response.status_code, response_data=data)

        return data

    @staticmethod
    def verify_webhook_signature(
        raw_body: bytes,
        signature_header: str | None,
        secret_key: str | None = None,
    ) -> bool:
        """
        Validate Chapa HMAC SHA-256 signature to prevent webhook spoofing.
        """
        if not signature_header:
            return False

        secret = (
            secret_key
            or getattr(settings, "CHAPA_WEBHOOK_SECRET", "")
            or getattr(settings, "CHAPA_SECRET_KEY", "")
        )
        if not secret:
            logger.warning("No Chapa webhook secret configured for signature validation.")
            return False

        computed = hmac.new(
            secret.encode("utf-8"),
            raw_body,
            hashlib.sha256,
        ).hexdigest()

        return hmac.compare_digest(computed.lower(), signature_header.lower())


class ChapaService:
    """Domain service managing Chapa checkout, verification, and webhooks."""

    client = ChapaClient()

    @classmethod
    def initialize_payment(
        cls,
        transaction: PaymentTransaction,
        user=None,
        return_url: str | None = None,
        callback_url: str | None = None,
    ) -> tuple[str, PaymentTransaction]:
        """
        Initiate Chapa checkout for a pending transaction.
        Returns (checkout_url, transaction).
        """
        if transaction.is_settled:
            raise ValidationError(f"Transaction '{transaction.tx_ref}' is already settled.")

        if transaction.amount <= Decimal("0.00"):
            raise ValidationError("Payment amount must be greater than zero.")

        frontend_base = getattr(settings, "FRONTEND_BASE_URL", "http://localhost:5173").rstrip("/")
        ret_url = (
            return_url
            or f"{frontend_base}/app/billing/payment-callback?tx_ref={transaction.tx_ref}&org_id={transaction.organization.id}"
        )
        cb_url = (
            callback_url
            or f"{getattr(settings, 'BACKEND_BASE_URL', 'http://localhost:8000').rstrip('/')}/api/v1/billing/webhooks/chapa/"
        )

        # Ensure email passes Chapa's validation (replace .test/.local development domains)
        user_email = (getattr(user, "email", "") or "").strip()
        if "@" in user_email:
            local_part, domain = user_email.split("@", 1)
            if domain.endswith((".test", ".local", ".example", ".invalid")):
                user_email = f"{local_part}@pulsedesk.com"
        email = user_email or f"billing-{transaction.organization.slug[:10]}@pulsedesk.com"

        first_name = (
            (getattr(user, "first_name", "") or "").strip()
            or transaction.organization.name
            or "PulseDesk"
        )
        last_name = (getattr(user, "last_name", "") or "").strip() or "Customer"

        # Chapa imposes a strict max 16-character limit on customization.title
        custom_title = "PulseDesk"

        data = cls.client.initialize_transaction(
            amount=transaction.amount,
            currency=transaction.currency,
            email=email,
            first_name=first_name[:30],
            last_name=last_name[:30],
            tx_ref=transaction.tx_ref,
            callback_url=cb_url,
            return_url=ret_url,
            customization={
                "title": custom_title,
                "description": f"Subscription for {transaction.organization.name}"[:100],
            },
        )

        checkout_url = data.get("checkout_url", "")
        if not checkout_url:
            raise ChapaAPIError("Chapa did not return a valid checkout_url.")

        transaction.metadata["checkout_url"] = checkout_url
        transaction.metadata["chapa_initialized_data"] = data
        transaction.save(update_fields=["metadata", "updated_at"])

        logger.info(
            "Chapa payment initialized: tx_ref=%s checkout_url=%s",
            transaction.tx_ref,
            checkout_url,
        )
        return checkout_url, transaction

    @classmethod
    def verify_and_settle(
        cls,
        tx_ref: str,
        actor=None,
        request=None,
    ) -> PaymentTransaction:
        """
        Perform server-side transaction verification with Chapa API.
        Only transitions transaction to SUCCESSFUL and activates subscription if
        Chapa confirms success and amount matches.
        """
        transaction = (
            PaymentTransaction.objects.select_related("organization", "plan")
            .filter(tx_ref=tx_ref)
            .first()
        )
        if not transaction:
            raise ValidationError(f"Payment transaction with tx_ref '{tx_ref}' does not exist.")

        # Idempotency guard (Rule 7): If already settled, do not process again
        if transaction.is_settled:
            logger.info("Transaction '%s' already settled; skipping duplicate settlement.", tx_ref)
            return transaction

        # Query Chapa API server-side (Rule 1: Never trust frontend redirect alone)
        chapa_response = cls.client.verify_transaction(tx_ref)
        data = chapa_response.get("data", {})
        status_val = str(data.get("status", "")).lower()

        gateway_ref = str(data.get("reference", "")) or str(data.get("transaction_id", ""))

        if status_val == "success":
            # Amount verification to prevent underpayment/tampering
            verified_amount = Decimal(str(data.get("amount", "0")))
            if abs(verified_amount - transaction.amount) > Decimal("0.01"):
                err_msg = f"Amount mismatch for {tx_ref}: expected {transaction.amount}, got {verified_amount}"
                logger.error(err_msg)
                BillingService.transition_status(
                    transaction_obj=transaction,
                    new_status=PaymentTransactionStatus.FAILED,
                    actor=actor,
                    gateway_reference=gateway_ref,
                    failure_reason=err_msg,
                    metadata_update={"chapa_verify_raw": data},
                    request=request,
                )
                raise ValidationError(err_msg)

            # Settle transaction and automatically activate subscription
            settled_tx = BillingService.transition_status(
                transaction_obj=transaction,
                new_status=PaymentTransactionStatus.SUCCESSFUL,
                actor=actor,
                gateway_reference=gateway_ref,
                notes="Verified via Chapa API server-side",
                metadata_update={
                    "chapa_verify_raw": data,
                    "payment_method": data.get("payment_method"),
                },
                request=request,
            )
            logger.info("Chapa payment verified and settled successfully for tx_ref=%s", tx_ref)
            return settled_tx

        elif status_val in {"failed", "cancelled"}:
            failed_tx = BillingService.transition_status(
                transaction_obj=transaction,
                new_status=PaymentTransactionStatus.FAILED,
                actor=actor,
                gateway_reference=gateway_ref,
                failure_reason=f"Chapa verification reported status '{status_val}'.",
                metadata_update={"chapa_verify_raw": data},
                request=request,
            )
            logger.warning("Chapa payment failed for tx_ref=%s status=%s", tx_ref, status_val)
            return failed_tx

        else:
            # Still pending on Chapa side
            logger.info(
                "Chapa payment tx_ref=%s is in intermediate state '%s'.", tx_ref, status_val
            )
            return transaction

    @classmethod
    def handle_webhook(
        cls,
        raw_body: bytes,
        signature: str | None,
        request=None,
    ) -> tuple[bool, str, PaymentTransaction | None]:
        """
        Handle asynchronous signed webhook from Chapa with idempotency.
        """
        # Validate HMAC signature (Rule 2)
        if not cls.client.verify_webhook_signature(raw_body, signature):
            logger.warning("Chapa webhook signature verification failed.")
            return False, "Invalid signature", None

        try:
            payload = json.loads(raw_body.decode("utf-8"))
        except (ValueError, UnicodeDecodeError):
            logger.warning("Invalid JSON in Chapa webhook payload.")
            return False, "Invalid payload", None

        tx_ref = payload.get("tx_ref")
        if not tx_ref:
            logger.warning("Chapa webhook missing tx_ref.")
            return False, "Missing tx_ref", None

        # Verify and settle transaction idempotently
        try:
            tx = cls.verify_and_settle(tx_ref=tx_ref, request=request)
            return True, "Webhook processed successfully", tx
        except ValidationError as exc:
            logger.warning("Validation error processing webhook for tx_ref=%s: %s", tx_ref, exc)
            return False, str(exc), None
