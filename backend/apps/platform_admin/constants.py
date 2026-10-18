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
AUDIT_ACTION_ORG_UNARCHIVED: Final[str] = "organization.unarchived"

ORG_SUSPEND_SUCCESS_MSG: Final[str] = "Organization suspended successfully."
ORG_REACTIVATE_SUCCESS_MSG: Final[str] = "Organization reactivated successfully."
ORG_ARCHIVE_SUCCESS_MSG: Final[str] = "Organization archived successfully."
ORG_UNARCHIVE_SUCCESS_MSG: Final[str] = "Organization restored from archive successfully."


# Platform administrator management actions
AUDIT_ACTION_ADMIN_PROMOTED: Final[str] = "platform.admin_promoted"
AUDIT_ACTION_ADMIN_DEMOTED: Final[str] = "platform.admin_demoted"
AUDIT_ACTION_ADMIN_DEACTIVATED: Final[str] = "platform.admin_deactivated"
AUDIT_ACTION_ADMIN_CREATED: Final[str] = "platform.admin_created"

ADMIN_CREATE_SUCCESS_MSG: Final[str] = (
    "Platform administrator provisioned successfully."
)
ADMIN_UPDATE_SUCCESS_MSG: Final[str] = "Platform administrator updated successfully."
ADMIN_DEACTIVATE_SUCCESS_MSG: Final[str] = (
    "Platform administrator deactivated successfully."
)
ADMIN_SELF_DEMOTION_ERROR_MSG: Final[str] = (
    "You cannot demote or deactivate your own account."
)
ADMIN_LAST_SUPERUSER_ERROR_MSG: Final[str] = (
    "Cannot remove the last active platform superuser."
)
