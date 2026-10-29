from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from audit_logs.models import AuditAction, AuditLog
from comments.models import Comment
from incidents.models import (
    IncidentPriority,
    IncidentRelationship,
    IncidentRelationshipType,
    IncidentStatus,
    IncidentWatcher,
)
from incidents.services import (
    CategoryService,
    IncidentRelationshipService,
    IncidentService,
    IncidentWatcherService,
)
from organizations.models import Membership, MembershipStatus, Role
from organizations.services import OrganizationService

User = get_user_model()


class IncidentRelationshipsMergingDuplicatesTestCase(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(email="owner@example.com", password="Password123!")
        self.agent = User.objects.create_user(email="agent@example.com", password="Password123!")
        self.viewer = User.objects.create_user(email="viewer@example.com", password="Password123!")

        self.org = OrganizationService.create_organization(user=self.owner, name="Acme Tech")
        self.other_org_owner = User.objects.create_user(
            email="other_owner@example.com", password="Password123!"
        )
        self.other_org = OrganizationService.create_organization(
            user=self.other_org_owner, name="Competitor Tech"
        )

        self.agent_membership = self.add_member(self.org, self.agent, "agent")
        self.viewer_membership = self.add_member(self.org, self.viewer, "viewer")

        self.category_db = CategoryService.create_category(
            organization=self.org,
            name="Database",
            description="Database infrastructure issues",
        )
        self.category_net = CategoryService.create_category(
            organization=self.org,
            name="Networking",
            description="Network and DNS issues",
        )

        # Incident 1: Primary database issue
        self.inc_1 = IncidentService.create_incident(
            organization=self.org,
            reporter_user=self.owner,
            title="Database Connection Pool Exhaustion in Production",
            description="Active PostgreSQL connection pool reached maximum limits causing timeouts",
            priority=IncidentPriority.P1,
            category_id=str(self.category_db.id),
        )

        # Incident 2: Secondary / related database issue
        self.inc_2 = IncidentService.create_incident(
            organization=self.org,
            reporter_user=self.agent,
            title="Database Connection Pool Exhaustion and Timeouts",
            description="Database pool max limit exceeded causing client errors",
            priority=IncidentPriority.P2,
            category_id=str(self.category_db.id),
        )

        # Incident 3: Unrelated network issue
        self.inc_3 = IncidentService.create_incident(
            organization=self.org,
            reporter_user=self.owner,
            title="Core DNS resolver latency elevated",
            description="DNS queries timing out intermittently in eu-west-1",
            priority=IncidentPriority.P3,
            category_id=str(self.category_net.id),
        )

        # Incident in other organization
        self.other_inc = IncidentService.create_incident(
            organization=self.other_org,
            reporter_user=self.other_org_owner,
            title="Other Org Incident",
            description="Private data for other organization",
            priority=IncidentPriority.P2,
        )

    def add_member(self, org, user, role_slug):
        role = Role.objects.get(organization=org, slug=role_slug, is_system_role=True)
        return Membership.objects.create(
            user=user,
            organization=org,
            role=role,
            status=MembershipStatus.ACTIVE,
        )

    # =========================================================================
    # 1. Incident Relationships Tests
    # =========================================================================

    def test_create_relationship_success_and_reciprocal_query(self):
        self.client.force_authenticate(user=self.owner)
        url = f"/api/v1/organizations/{self.org.id}/incidents/{self.inc_1.id}/relationships/"
        data = {
            "target_incident_id": str(self.inc_2.id),
            "relationship_type": IncidentRelationshipType.BLOCKS,
        }
        response = self.client.post(url, data, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["relationship_type"], "BLOCKS")
        self.assertEqual(response.data["is_source"], True)
        self.assertEqual(response.data["related_incident"]["id"], str(self.inc_2.id))

        # Check Audit Log was generated
        audit = AuditLog.objects.filter(
            organization=self.org,
            action=AuditAction.RELATIONSHIP_CREATED,
        ).first()
        self.assertIsNotNone(audit)
        self.assertEqual(audit.changes["source_incident_number"], self.inc_1.incident_number)
        self.assertEqual(audit.changes["target_incident_number"], self.inc_2.incident_number)

        # Query relationships from source incident perspective
        resp_source = self.client.get(url)
        self.assertEqual(resp_source.status_code, status.HTTP_200_OK)
        self.assertEqual(len(resp_source.data), 1)
        self.assertEqual(resp_source.data[0]["relationship_type"], "BLOCKS")
        self.assertEqual(resp_source.data[0]["is_source"], True)
        self.assertEqual(resp_source.data[0]["related_incident"]["id"], str(self.inc_2.id))

        # Query relationships from target incident perspective (Reciprocal check)
        target_url = f"/api/v1/organizations/{self.org.id}/incidents/{self.inc_2.id}/relationships/"
        resp_target = self.client.get(target_url)
        self.assertEqual(resp_target.status_code, status.HTTP_200_OK)
        self.assertEqual(len(resp_target.data), 1)
        # BLOCKS reciprocal is IS_BLOCKED_BY
        self.assertEqual(resp_target.data[0]["relationship_type"], "IS_BLOCKED_BY")
        self.assertEqual(resp_target.data[0]["is_source"], False)
        self.assertEqual(resp_target.data[0]["related_incident"]["id"], str(self.inc_1.id))

    def test_create_relationship_self_rejection(self):
        self.client.force_authenticate(user=self.owner)
        url = f"/api/v1/organizations/{self.org.id}/incidents/{self.inc_1.id}/relationships/"
        data = {
            "target_incident_id": str(self.inc_1.id),
            "relationship_type": IncidentRelationshipType.RELATES_TO,
        }
        response = self.client.post(url, data, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_create_relationship_cross_tenant_rejection(self):
        self.client.force_authenticate(user=self.owner)
        url = f"/api/v1/organizations/{self.org.id}/incidents/{self.inc_1.id}/relationships/"
        data = {
            "target_incident_id": str(self.other_inc.id),
            "relationship_type": IncidentRelationshipType.RELATES_TO,
        }
        response = self.client.post(url, data, format="json")
        # Should return 404 because target_incident cannot be found in self.org
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_create_duplicate_relationship_rejection(self):
        self.client.force_authenticate(user=self.owner)
        url = f"/api/v1/organizations/{self.org.id}/incidents/{self.inc_1.id}/relationships/"
        data = {
            "target_incident_id": str(self.inc_3.id),
            "relationship_type": IncidentRelationshipType.CAUSES,
        }
        first_resp = self.client.post(url, data, format="json")
        self.assertEqual(first_resp.status_code, status.HTTP_201_CREATED)

        # Second attempt with same relationship
        second_resp = self.client.post(url, data, format="json")
        self.assertEqual(second_resp.status_code, status.HTTP_400_BAD_REQUEST)

    def test_delete_relationship_success(self):
        rel = IncidentRelationshipService.create_relationship(
            organization=self.org,
            actor_user=self.owner,
            source_incident=self.inc_1,
            target_incident=self.inc_3,
            relationship_type=IncidentRelationshipType.RELATES_TO,
        )

        self.client.force_authenticate(user=self.owner)
        url = (
            f"/api/v1/organizations/{self.org.id}/incidents/{self.inc_1.id}/relationships/{rel.id}/"
        )
        response = self.client.delete(url)
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)

        self.assertFalse(IncidentRelationship.objects.filter(id=rel.id).exists())

        audit = AuditLog.objects.filter(
            organization=self.org,
            action=AuditAction.RELATIONSHIP_DELETED,
        ).first()
        self.assertIsNotNone(audit)

    def test_relationship_permission_denied_for_viewer(self):
        self.client.force_authenticate(user=self.viewer)
        url = f"/api/v1/organizations/{self.org.id}/incidents/{self.inc_1.id}/relationships/"
        data = {
            "target_incident_id": str(self.inc_2.id),
            "relationship_type": IncidentRelationshipType.RELATES_TO,
        }
        response = self.client.post(url, data, format="json")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    # =========================================================================
    # 2. Incident Merging Tests
    # =========================================================================

    def test_merge_incidents_success(self):
        # Setup watchers
        IncidentWatcherService.add_watcher(self.inc_1, self.owner)
        IncidentWatcherService.add_watcher(self.inc_2, self.agent)
        IncidentWatcherService.add_watcher(self.inc_2, self.viewer)

        self.client.force_authenticate(user=self.owner)
        url = f"/api/v1/organizations/{self.org.id}/incidents/{self.inc_1.id}/merge/"
        data = {
            "secondary_incident_ids": [str(self.inc_2.id)],
            "reason": "Duplicate report of the same root cause",
        }
        response = self.client.post(url, data, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["merged_count"], 1)
        self.assertIn(str(self.inc_2.id), response.data["merged_incident_ids"])

        # Refresh secondary incident
        self.inc_2.refresh_from_db()
        self.assertEqual(self.inc_2.status, IncidentStatus.CLOSED)
        self.assertEqual(self.inc_2.merged_into_id, self.inc_1.id)
        self.assertIsNotNone(self.inc_2.resolved_at)

        # Check watchers were transferred to primary incident
        primary_watcher_ids = set(
            IncidentWatcher.objects.filter(incident=self.inc_1).values_list("user_id", flat=True)
        )
        self.assertIn(self.owner.id, primary_watcher_ids)
        self.assertIn(self.agent.id, primary_watcher_ids)
        self.assertIn(self.viewer.id, primary_watcher_ids)

        # Check duplicate relationship created
        rel_exists = IncidentRelationship.objects.filter(
            source_incident=self.inc_2,
            target_incident=self.inc_1,
            relationship_type=IncidentRelationshipType.DUPLICATE_OF,
        ).exists()
        self.assertTrue(rel_exists)

        # Check system comments created on both
        primary_comment = Comment.objects.filter(incident=self.inc_1).first()
        self.assertIsNotNone(primary_comment)
        self.assertIn(self.inc_2.incident_number, primary_comment.body)
        self.assertIn("Duplicate report of the same root cause", primary_comment.body)

        secondary_comment = Comment.objects.filter(incident=self.inc_2).first()
        self.assertIsNotNone(secondary_comment)
        self.assertIn(self.inc_1.incident_number, secondary_comment.body)

        # Check Audit Logs created for both
        primary_audit = AuditLog.objects.filter(
            organization=self.org,
            resource_id=str(self.inc_1.id),
            action=AuditAction.INCIDENT_MERGED,
        ).first()
        self.assertIsNotNone(primary_audit)
        self.assertEqual(primary_audit.changes["merged_secondary_id"], str(self.inc_2.id))

        secondary_audit = AuditLog.objects.filter(
            organization=self.org,
            resource_id=str(self.inc_2.id),
            action=AuditAction.INCIDENT_MERGED,
        ).first()
        self.assertIsNotNone(secondary_audit)
        self.assertEqual(secondary_audit.changes["merged_into_id"], str(self.inc_1.id))

    def test_merge_self_rejection(self):
        self.client.force_authenticate(user=self.owner)
        url = f"/api/v1/organizations/{self.org.id}/incidents/{self.inc_1.id}/merge/"
        data = {
            "secondary_incident_ids": [str(self.inc_1.id)],
            "reason": "Self merge should fail",
        }
        response = self.client.post(url, data, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_merge_already_merged_rejection(self):
        self.client.force_authenticate(user=self.owner)
        url = f"/api/v1/organizations/{self.org.id}/incidents/{self.inc_1.id}/merge/"
        data = {
            "secondary_incident_ids": [str(self.inc_2.id)],
            "reason": "First merge",
        }
        first_resp = self.client.post(url, data, format="json")
        self.assertEqual(first_resp.status_code, status.HTTP_200_OK)

        # Attempt to merge inc_2 into inc_3
        url_inc3 = f"/api/v1/organizations/{self.org.id}/incidents/{self.inc_3.id}/merge/"
        second_resp = self.client.post(url_inc3, data, format="json")
        self.assertEqual(second_resp.status_code, status.HTTP_400_BAD_REQUEST)

    def test_merge_permission_denied_for_viewer(self):
        self.client.force_authenticate(user=self.viewer)
        url = f"/api/v1/organizations/{self.org.id}/incidents/{self.inc_1.id}/merge/"
        data = {
            "secondary_incident_ids": [str(self.inc_2.id)],
        }
        response = self.client.post(url, data, format="json")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    # =========================================================================
    # 3. Duplicate Detection Tests
    # =========================================================================

    def test_detect_duplicates_pre_creation_query(self):
        self.client.force_authenticate(user=self.owner)
        url = f"/api/v1/organizations/{self.org.id}/incidents/detect-duplicates/"
        response = self.client.get(
            url,
            {
                "title": "Postgres Database Connection Pool Exhaustion",
                "category_id": str(self.category_db.id),
            },
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        results = response.data["results"]
        self.assertGreaterEqual(len(results), 1)

        # Both inc_1 and inc_2 have high similarity to this title
        matched_ids = [r["incident"]["id"] for r in results]
        self.assertIn(str(self.inc_1.id), matched_ids)
        self.assertIn(str(self.inc_2.id), matched_ids)

        top_match = results[0]
        self.assertGreaterEqual(top_match["similarity_score"], 0.4)
        self.assertTrue(len(top_match["match_reasons"]) > 0)

    def test_detect_duplicates_for_existing_incident(self):
        self.client.force_authenticate(user=self.owner)
        url = f"/api/v1/organizations/{self.org.id}/incidents/{self.inc_1.id}/duplicates/"
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        results = response.data["results"]

        # inc_1 itself should NOT be returned in its own duplicate candidates
        matched_ids = [r["incident"]["id"] for r in results]
        self.assertNotIn(str(self.inc_1.id), matched_ids)

        # inc_2 should be detected as a duplicate of inc_1
        self.assertIn(str(self.inc_2.id), matched_ids)
