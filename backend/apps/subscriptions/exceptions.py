"""
Custom exceptions for subscription and entitlement enforcement.
Startup Capability 03 — Phase 03C: Tenant Entitlement Enforcement.
"""

from typing import Any

from rest_framework import status
from rest_framework.exceptions import APIException


class EntitlementLimitExceeded(APIException):
    """
    Raised when an action exceeds the tenant's commercial plan quotas (e.g. agent seats, teams).
    Returns 403 Forbidden with machine-readable error code and capacity metadata.
    """

    status_code = status.HTTP_403_FORBIDDEN
    default_detail = "Subscription plan capacity limit reached."
    default_code = "SEAT_LIMIT_EXCEEDED"

    def __init__(
        self,
        detail: str | None = None,
        code: str = "SEAT_LIMIT_EXCEEDED",
        current_count: int = 0,
        limit: int = 0,
        extra: dict[str, Any] | None = None,
    ):
        detail_msg = detail or self.default_detail
        payload: dict[str, Any] = {
            "detail": detail_msg,
            "code": code,
            "current_count": current_count,
            "limit": limit,
        }
        if extra:
            payload.update(extra)
        super().__init__(detail=payload, code=code)


class FeatureNotEntitled(APIException):
    """
    Raised when a tenant attempts to use a feature not entitled by their current plan.
    Returns 403 Forbidden with machine-readable error code and feature key.
    """

    status_code = status.HTTP_403_FORBIDDEN
    default_detail = (
        "This capability is not included in your current subscription plan."
    )
    default_code = "FEATURE_NOT_INCLUDED"

    def __init__(
        self,
        feature_name: str,
        detail: str | None = None,
        code: str = "FEATURE_NOT_INCLUDED",
    ):
        detail_msg = (
            detail
            or f"The feature '{feature_name}' is not included in your current subscription plan."
        )
        payload = {
            "detail": detail_msg,
            "code": code,
            "feature": feature_name,
        }
        super().__init__(detail=payload, code=code)


class SubscriptionInactiveError(APIException):
    """
    Raised when an operation requires an active subscription but the tenant's subscription
    is past due, canceled, or expired.
    """

    status_code = status.HTTP_403_FORBIDDEN
    default_detail = "Your subscription is currently inactive, expired, or past due."
    default_code = "SUBSCRIPTION_INACTIVE"

    def __init__(
        self,
        detail: str | None = None,
        status_value: str | None = None,
    ):
        payload = {
            "detail": detail or self.default_detail,
            "code": self.default_code,
            "subscription_status": status_value,
        }
        super().__init__(detail=payload, code=self.default_code)
