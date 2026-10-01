"""Constants for platform administration and security."""

from typing import Final

PLATFORM_STAFF_ROLE_NAME: Final[str] = "Platform Staff"
PLATFORM_SUPERUSER_ROLE_NAME: Final[str] = "Platform Superuser"

PLATFORM_AUTH_SUCCESS_MSG: Final[str] = "Platform authority verified."
PLATFORM_STAFF_REQUIRED_MSG: Final[str] = "Platform staff authority required."
PLATFORM_SUPERUSER_REQUIRED_MSG: Final[str] = "Platform superuser authority required."

# Organization actions
AUDIT_ACTION_ORG_SUSPENDED: Final[str] = "organization.suspended"
AUDIT_ACTION_ORG_REACTIVATED: Final[str] = "organization.reactivated"
AUDIT_ACTION_ORG_ARCHIVED: Final[str] = "organization.archived"

ORG_SUSPEND_SUCCESS_MSG: Final[str] = "Organization suspended successfully."
ORG_REACTIVATE_SUCCESS_MSG: Final[str] = "Organization reactivated successfully."
ORG_ARCHIVE_SUCCESS_MSG: Final[str] = "Organization archived successfully."
