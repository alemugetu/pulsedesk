from unittest.mock import patch

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from comments.services import CommentService
from incidents.models import IncidentPriority, IncidentStatus, IncidentWatcher
from incidents.services import IncidentService, IncidentWatcherService
from organizations.models import Membership, MembershipStatus, Role
from organizations.services import OrganizationService

User = get_user_model()


class IncidentWatchersAndTimelineTest(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(email="owner@example.com", password="Password123!")
        self.agent = User.objects.create_user(email="agent@example.com", password="Password123!")
        self.viewer = User.objects.create_user(email="viewer@example.com", password="Password123!")

        self.org = OrganizationService.create_organization(user=self.owner, name="Watchers Corp")

        self.add_member(self.agent, "agent")
        self.add_member(self.viewer, "viewer")

        self.incident = IncidentService.create_incident(
            organization=self.org,
            reporter_user=self.owner,
            title="Database Connection Latency",
            description="DB queries timing out in production.",
            priority=IncidentPriority.P2,
        )

        self.watchers_url = (
            f"/api/v1/organizations/{self.org.id}/incidents/{self.incident.id}/watchers/"
        )
        self.watch_url = f"/api/v1/organizations/{self.org.id}/incidents/{self.incident.id}/watch/"
        self.timeline_url = (
            f"/api/v1/organizations/{self.org.id}/incidents/{self.incident.id}/timeline/"
        )
        self.comments_url = (
            f"/api/v1/organizations/{self.org.id}/incidents/{self.incident.id}/comments/"
        )

    def add_member(self, user, role_slug):
        role = Role.objects.get(organization=self.org, slug=role_slug, is_system_role=True)
        Membership.objects.create(
            user=user,
            organization=self.org,
            role=role,
            status=MembershipStatus.ACTIVE,
        )

    # -------------------------------------------------------------------------
    # Watcher Service & API Tests
    # -------------------------------------------------------------------------

    def test_watcher_service_add_and_remove(self):
        # Initial state: not watching
        self.assertFalse(IncidentWatcherService.is_watching(self.incident, self.agent))

        # Add watcher
        watcher = IncidentWatcherService.add_watcher(self.incident, self.agent, actor=self.owner)
        self.assertIsNotNone(watcher)
        self.assertTrue(IncidentWatcherService.is_watching(self.incident, self.agent))

        # Adding again is idempotent
        watcher2 = IncidentWatcherService.add_watcher(self.incident, self.agent, actor=self.owner)
        self.assertEqual(watcher.id, watcher2.id)
        self.assertEqual(
            IncidentWatcher.objects.filter(incident=self.incident, user=self.agent).count(), 1
        )

        # Remove watcher
        removed = IncidentWatcherService.remove_watcher(self.incident, self.agent, actor=self.owner)
        self.assertTrue(removed)
        self.assertFalse(IncidentWatcherService.is_watching(self.incident, self.agent))

        # Removing again returns False
        removed2 = IncidentWatcherService.remove_watcher(
            self.incident, self.agent, actor=self.owner
        )
        self.assertFalse(removed2)

    def test_watchers_api_list_and_toggle(self):
        self.client.force_authenticate(user=self.agent)

        # Initially agent is not watching
        res = self.client.get(self.watchers_url)
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["is_watching"], False)
        self.assertEqual(res.data["watchers_count"], 0)

        # Toggle watch -> start watching
        res_toggle = self.client.post(self.watch_url, format="json")
        self.assertEqual(res_toggle.status_code, status.HTTP_200_OK)
        self.assertEqual(res_toggle.data["is_watching"], True)
        self.assertEqual(res_toggle.data["watchers_count"], 1)

        # Check watchers list
        res_list = self.client.get(self.watchers_url)
        self.assertEqual(res_list.data["is_watching"], True)
        self.assertEqual(res_list.data["watchers_count"], 1)
        self.assertEqual(len(res_list.data["watchers"]), 1)
        self.assertEqual(res_list.data["watchers"][0]["user"]["id"], str(self.agent.id))

        # Toggle watch -> stop watching
        res_unwatch = self.client.post(self.watch_url, format="json")
        self.assertEqual(res_unwatch.status_code, status.HTTP_200_OK)
        self.assertEqual(res_unwatch.data["is_watching"], False)
        self.assertEqual(res_unwatch.data["watchers_count"], 0)

    @patch("notifications.services.NotificationService.notify")
    def test_notify_watchers_respects_internal_note_permissions(self, mock_notify):
        # Both agent and viewer watch the incident
        IncidentWatcherService.add_watcher(self.incident, self.agent)
        IncidentWatcherService.add_watcher(self.incident, self.viewer)

        # 1. Dispatch a public change (e.g. status transition)
        IncidentWatcherService.notify_watchers(
            incident=self.incident,
            notification_type="incident.updated",
            title="Incident Updated",
            message="Priority changed to P1",
            exclude_user=self.owner,
            is_internal=False,
        )
        # Both agent and viewer should be notified
        called_recipients = {call.kwargs.get("recipient") for call in mock_notify.call_args_list}
        self.assertIn(self.agent, called_recipients)
        self.assertIn(self.viewer, called_recipients)

        mock_notify.reset_mock()

        # 2. Dispatch an internal note notification
        IncidentWatcherService.notify_watchers(
            incident=self.incident,
            notification_type="comment.created",
            title="Internal Note Added",
            message="Secret database password reset link",
            exclude_user=self.owner,
            is_internal=True,
        )
        # Internal notes are strictly private to the author; other watchers (even agents/developers) must NOT be notified!
        internal_called_recipients = {
            call.kwargs.get("recipient") for call in mock_notify.call_args_list
        }
        self.assertEqual(len(internal_called_recipients), 0)

    # -------------------------------------------------------------------------
    # Internal Notes Security Tests
    # -------------------------------------------------------------------------

    def test_viewer_cannot_post_internal_note(self):
        self.client.force_authenticate(user=self.viewer)

        # Viewer can post public comment
        res_public = self.client.post(
            self.comments_url,
            {"body": "Hello from customer", "is_internal": False},
            format="json",
        )
        self.assertEqual(res_public.status_code, status.HTTP_201_CREATED)

        # Viewer cannot post internal note
        res_internal = self.client.post(
            self.comments_url,
            {"body": "Sneaky internal note", "is_internal": True},
            format="json",
        )
        self.assertEqual(res_internal.status_code, status.HTTP_403_FORBIDDEN)

    def test_viewer_does_not_see_internal_comments(self):
        # Agent creates a public comment and an internal comment
        CommentService.create_comment(
            incident=self.incident,
            author=self.agent,
            body="Public response for everyone",
            is_internal=False,
        )
        CommentService.create_comment(
            incident=self.incident,
            author=self.agent,
            body="Internal note: Root cause is missing index",
            is_internal=True,
        )

        # Agent views comments -> sees both 2 comments in paginated results
        self.client.force_authenticate(user=self.agent)
        res_agent = self.client.get(self.comments_url)
        self.assertEqual(res_agent.status_code, status.HTTP_200_OK)
        self.assertEqual(res_agent.data["count"], 2)
        self.assertEqual(len(res_agent.data["results"]), 2)

        # Viewer views comments -> sees only 1 comment (public one)
        self.client.force_authenticate(user=self.viewer)
        res_viewer = self.client.get(self.comments_url)
        self.assertEqual(res_viewer.status_code, status.HTTP_200_OK)
        self.assertEqual(res_viewer.data["count"], 1)
        self.assertEqual(len(res_viewer.data["results"]), 1)
        self.assertEqual(res_viewer.data["results"][0]["body"], "Public response for everyone")

    # -------------------------------------------------------------------------
    # Timeline / Activity Feed Tests
    # -------------------------------------------------------------------------

    def test_timeline_aggregates_events_and_filters_categories(self):
        # Create comment and status transition
        CommentService.create_comment(
            incident=self.incident,
            author=self.agent,
            body="Investigating DB replica lag.",
            is_internal=False,
        )
        agent_membership = Membership.objects.get(organization=self.org, user=self.agent)
        IncidentService.transition_incident_status(
            incident=self.incident,
            actor_membership=agent_membership,
            new_status=IncidentStatus.ACKNOWLEDGED,
        )

        self.client.force_authenticate(user=self.agent)

        # GET timeline all
        res_all = self.client.get(self.timeline_url)
        self.assertEqual(res_all.status_code, status.HTTP_200_OK)
        self.assertIsInstance(res_all.data, list)
        self.assertGreaterEqual(len(res_all.data), 2)

        # Filter category=comment
        res_comments = self.client.get(f"{self.timeline_url}?category=comment")
        self.assertEqual(res_comments.status_code, status.HTTP_200_OK)
        for ev in res_comments.data:
            self.assertEqual(ev["category"], "comment")

        # Filter category=status
        res_status = self.client.get(f"{self.timeline_url}?category=status")
        self.assertEqual(res_status.status_code, status.HTTP_200_OK)
        for ev in res_status.data:
            self.assertEqual(ev["category"], "status")

    def test_timeline_masks_internal_notes_for_unauthorized_users(self):
        CommentService.create_comment(
            incident=self.incident,
            author=self.agent,
            body="Confidential internal analysis",
            is_internal=True,
        )
        CommentService.create_comment(
            incident=self.incident,
            author=self.agent,
            body="Public update: services recovering",
            is_internal=False,
        )

        # Agent sees both comments in timeline
        self.client.force_authenticate(user=self.agent)
        res_agent = self.client.get(f"{self.timeline_url}?category=comment")
        self.assertEqual(len(res_agent.data), 2)

        # Viewer sees only public comment in timeline
        self.client.force_authenticate(user=self.viewer)
        res_viewer = self.client.get(f"{self.timeline_url}?category=comment")
        self.assertEqual(len(res_viewer.data), 1)
        self.assertEqual(res_viewer.data[0]["description"], "Public update: services recovering")

        # Another developer (active member with full permissions) who is NOT the author also cannot see the internal note
        other_dev = User.objects.create_user(email="other_dev@test.com", password="Password123!")
        self.add_member(other_dev, "agent")
        self.client.force_authenticate(user=other_dev)
        res_other_dev = self.client.get(f"{self.timeline_url}?category=comment")
        self.assertEqual(len(res_other_dev.data), 1)
        self.assertEqual(res_other_dev.data[0]["description"], "Public update: services recovering")

    def test_timeline_includes_escalation_events(self):
        """Verify that escalation events are properly aggregated in the incident timeline."""
        from django.utils import timezone

        from escalation.models import (
            EscalationEvent,
            EscalationEventStatus,
            EscalationPolicy,
            EscalationTargetType,
            EscalationTriggerType,
            IncidentEscalation,
        )

        esc_policy = EscalationPolicy.objects.create(
            organization=self.org,
            name="Timeline Escalation Policy",
            is_active=True,
            is_default=True,
        )
        incident_esc = IncidentEscalation.objects.create(
            incident=self.incident,
            policy=esc_policy,
            trigger_type=EscalationTriggerType.RESPONSE_BREACH,
            current_level=1,
        )
        EscalationEvent.objects.create(
            incident_escalation=incident_esc,
            level=1,
            trigger_type=EscalationTriggerType.RESPONSE_BREACH,
            triggered_at=timezone.now(),
            target_type=EscalationTargetType.ASSIGNEE,
            status=EscalationEventStatus.EXECUTED,
        )

        self.client.force_authenticate(user=self.agent)
        res = self.client.get(f"{self.timeline_url}?category=escalation")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data), 1)
        self.assertEqual(res.data[0]["event_type"], "escalation")
        self.assertEqual(res.data[0]["title"], "Escalation Level 1 Triggered")
        self.assertEqual(res.data[0]["metadata"]["level_number"], 1)
