from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Q

from incidents.models import Incident


def get_comments(incident: Incident, requesting_user=None, include_internal: bool = True):
    """
    Return all comments for an incident.

    Comments are automatically tenant-isolated through the incident's
    organization relationship. The incident must be validated to belong
    to the requesting organization before calling this selector.

    Internal notes (is_internal=True) are strictly private to the author who
    created them and are hidden from all other users.

    Args:
        incident: The incident to get comments for
        requesting_user: The user requesting the comments
        include_internal: Whether internal notes should be evaluated

    Returns:
        QuerySet of comments ordered by creation time
    """
    from comments.models import Comment

    qs = (
        Comment.objects.filter(incident=incident)
        .select_related("author", "incident")
        .prefetch_related("mentioned_users")
        .order_by("created_at")
    )

    if (
        not include_internal
        or requesting_user is None
        or not getattr(requesting_user, "is_authenticated", False)
    ):
        qs = qs.filter(is_internal=False)
    else:
        # Public comments are visible to all; internal notes are visible only to their author
        qs = qs.filter(Q(is_internal=False) | Q(is_internal=True, author=requesting_user))

    return qs


def get_comment(incident: Incident, comment_id, requesting_user=None):
    """
    Retrieve a single comment by UUID scoped to an incident.

    Ensures tenant isolation by validating the comment belongs to
    the specified incident (which is already organization-scoped).

    Internal notes are only returned if the requesting_user is the author.

    Args:
        incident: The incident the comment should belong to
        comment_id: UUID of the comment
        requesting_user: The user requesting the comment

    Returns:
        Comment instance or None if not found or unauthorized
    """
    from comments.models import Comment

    try:
        comment = (
            Comment.objects.select_related("author", "incident")
            .prefetch_related("mentioned_users")
            .get(
                id=comment_id,
                incident=incident,
            )
        )
        if comment.is_internal:
            if (
                requesting_user is None
                or not getattr(requesting_user, "is_authenticated", False)
                or comment.author_id != requesting_user.id
            ):
                return None
        return comment
    except (Comment.DoesNotExist, DjangoValidationError, TypeError, ValueError):
        return None
