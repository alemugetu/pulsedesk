from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from audit_logs.models import AuditAction, AuditLog
from incidents.models import (
    IncidentPriority,
    IncidentStatus,
)
from incidents.services import CategoryService, IncidentService
from organizations.models import Membership, MembershipStatus, Role
from organizations.services import OrganizationService

User = get_user_model()


class BulkCloneTemplatesTestCase(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(email="owner@example.com", password="Password123!")
        self.agent = User.objects.create_user(email="agent@example.com", password="Password123!")
        self.viewer = User.objects.create_user(email="viewer@example.com", password="Password123!")

        self.org = OrganizationService.create_organization(user=self.owner, name="Primary Corp")
        self.other_org_owner = User.objects.create_user(
            email="other_owner@example.com", password="Password123!"
        )
        self.other_org = OrganizationService.create_organization(
            user=self.other_org_owner, name="Other Corp"
        )

        self.agent_membership = self.add_member(self.org, self.agent, "agent")
        self.viewer_membership = self.add_member(self.org, self.viewer, "viewer")

        self.category = CategoryService.create_category(
            organization=self.org,
            name="Infrastructure",
            description="Hardware and cloud infrastructure",
        )

        self.incident_1 = IncidentService.create_incident(
            organization=self.org,
            reporter_user=self.owner,
            title="Database Outage 1",
            description="Primary database node is unresponsive",
            priority=IncidentPriority.P1,
            category_id=str(self.category.id),
        )
        self.incident_2 = IncidentService.create_incident(
            organization=self.org,
            reporter_user=self.owner,
            title="Database Outage 2",
            description="Secondary database node failover failed",
            priority=IncidentPriority.P2,
            category_id=str(self.category.id),
        )
        self.incident_3 = IncidentService.create_incident(
            organization=self.org,
            reporter_user=self.owner,
            title="Database Outage 3",
            description="Read replica replication lag high",
            priority=IncidentPriority.P3,
            category_id=str(self.category.id),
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
    # 1. Incident Template Tests
    # =========================================================================

    def test_create_incident_template_success(self):
        self.client.force_authenticate(user=self.owner)
        url = f"/api/v1/organizations/{self.org.id}/incident-templates/"
        data = {
            "name": "Database Incident Runbook",
            "description": "Standard template for database degradation or outage",
            "title_pattern": "[DB] {service} - Unresponsive",
            "incident_description": "## Symptoms\n\n## Impact\n\n## Mitigation Steps",
            "category_id": str(self.category.id),
            "default_priority": IncidentPriority.P1,
        }
        response = self.client.post(url, data, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["name"], "Database Incident Runbook")
        self.assertEqual(response.data["default_priority"], IncidentPriority.P1)
        self.assertEqual(response.data["category"]["id"], str(self.category.id))
        self.assertTrue(response.data["is_active"])

        # Check audit log
        self.assertTrue(
            AuditLog.objects.filter(
                organization=self.org,
                action=AuditAction.TEMPLATE_CREATED,
                resource_type="incident_template",
                actor=self.owner,
            ).exists()
        )

    def test_template_unique_name_per_organization(self):
        self.client.force_authenticate(user=self.owner)
        url = f"/api/v1/organizations/{self.org.id}/incident-templates/"
        data = {"name": "Security Breach Template"}
        resp1 = self.client.post(url, data, format="json")
        self.assertEqual(resp1.status_code, status.HTTP_201_CREATED)

        # Duplicate in same org should fail
        resp2 = self.client.post(url, data, format="json")
        self.assertEqual(resp2.status_code, status.HTTP_400_BAD_REQUEST)

        # Same name in other org should succeed
        self.client.force_authenticate(user=self.other_org_owner)
        other_url = f"/api/v1/organizations/{self.other_org.id}/incident-templates/"
        resp3 = self.client.post(other_url, data, format="json")
        self.assertEqual(resp3.status_code, status.HTTP_201_CREATED)

    def test_list_and_filter_templates(self):
        self.client.force_authenticate(user=self.owner)
        url = f"/api/v1/organizations/{self.org.id}/incident-templates/"
        self.client.post(url, {"name": "Active Template 1", "is_active": True}, format="json")
        resp2 = self.client.post(
            url, {"name": "Active Template 2", "is_active": True}, format="json"
        )
        t2_id = resp2.data["id"]

        # Deactivate template 2
        detail_url = f"/api/v1/organizations/{self.org.id}/incident-templates/{t2_id}/"
        self.client.patch(detail_url, {"is_active": False}, format="json")

        # List all
        resp_all = self.client.get(url)
        self.assertEqual(resp_all.status_code, status.HTTP_200_OK)
        self.assertEqual(len(resp_all.data), 2)

        # Filter is_active=true
        resp_active = self.client.get(f"{url}?is_active=true")
        self.assertEqual(len(resp_active.data), 1)
        self.assertEqual(resp_active.data[0]["name"], "Active Template 1")

    def test_template_permissions_enforcement(self):
        # Viewer cannot create template
        self.client.force_authenticate(user=self.viewer)
        url = f"/api/v1/organizations/{self.org.id}/incident-templates/"
        response = self.client.post(url, {"name": "Unauthorized Template"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

        # Agent can create template
        self.client.force_authenticate(user=self.agent)
        response2 = self.client.post(url, {"name": "Agent Template"}, format="json")
        self.assertEqual(response2.status_code, status.HTTP_201_CREATED)

    def test_delete_template(self):
        self.client.force_authenticate(user=self.owner)
        url = f"/api/v1/organizations/{self.org.id}/incident-templates/"
        create_resp = self.client.post(url, {"name": "Temporary Template"}, format="json")
        template_id = create_resp.data["id"]

        detail_url = f"/api/v1/organizations/{self.org.id}/incident-templates/{template_id}/"
        del_resp = self.client.delete(detail_url)
        self.assertEqual(del_resp.status_code, status.HTTP_204_NO_CONTENT)

        # Verify not found
        get_resp = self.client.get(detail_url)
        self.assertEqual(get_resp.status_code, status.HTTP_404_NOT_FOUND)

        # Verify audit log
        self.assertTrue(
            AuditLog.objects.filter(
                organization=self.org,
                action=AuditAction.TEMPLATE_DELETED,
                resource_type="incident_template",
                actor=self.owner,
            ).exists()
        )

    # =========================================================================
    # 2. Incident Cloning Tests
    # =========================================================================

    def test_clone_incident_default_values(self):
        self.client.force_authenticate(user=self.owner)
        clone_url = f"/api/v1/organizations/{self.org.id}/incidents/{self.incident_1.id}/clone/"
        response = self.client.post(clone_url, {}, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

        cloned_data = response.data
        self.assertNotEqual(cloned_data["id"], str(self.incident_1.id))
        self.assertNotEqual(cloned_data["incident_number"], self.incident_1.incident_number)
        self.assertEqual(cloned_data["title"], f"Clone: {self.incident_1.title}")
        self.assertEqual(cloned_data["description"], self.incident_1.description)
        self.assertEqual(cloned_data["priority"], self.incident_1.priority)
        self.assertEqual(cloned_data["category"]["id"], str(self.category.id))
        self.assertEqual(cloned_data["status"], IncidentStatus.OPEN)
        self.assertIsNone(cloned_data["resolved_at"])

        # Check audit log
        self.assertTrue(
            AuditLog.objects.filter(
                organization=self.org,
                action=AuditAction.INCIDENT_CLONED,
                resource_type="incident",
                resource_id=cloned_data["id"],
                actor=self.owner,
            ).exists()
        )

    def test_clone_incident_with_overrides(self):
        self.client.force_authenticate(user=self.agent)
        clone_url = f"/api/v1/organizations/{self.org.id}/incidents/{self.incident_1.id}/clone/"
        custom_data = {
            "title": "Custom Cloned Incident Title",
            "description": "Overridden description for the cloned incident.",
            "priority": IncidentPriority.P4,
        }
        response = self.client.post(clone_url, custom_data, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["title"], "Custom Cloned Incident Title")
        self.assertEqual(
            response.data["description"], "Overridden description for the cloned incident."
        )
        self.assertEqual(response.data["priority"], IncidentPriority.P4)
        self.assertEqual(response.data["reporter"]["id"], str(self.agent.id))

    def test_clone_cross_tenant_isolation(self):
        self.client.force_authenticate(user=self.other_org_owner)
        # Attempt to clone incident from primary org into other org url
        clone_url = (
            f"/api/v1/organizations/{self.other_org.id}/incidents/{self.incident_1.id}/clone/"
        )
        response = self.client.post(clone_url, {}, format="json")
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    # =========================================================================
    # 3. Bulk Incident Actions Tests
    # =========================================================================

    def test_bulk_status_transition_success(self):
        self.client.force_authenticate(user=self.owner)
        bulk_url = f"/api/v1/organizations/{self.org.id}/incidents/bulk/"
        incident_ids = [
            str(self.incident_1.id),
            str(self.incident_2.id),
            str(self.incident_3.id),
        ]
        data = {
            "incident_ids": incident_ids,
            "action": "set_status",
            "status": IncidentStatus.ACKNOWLEDGED,
        }
        response = self.client.post(bulk_url, data, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["total"], 3)
        self.assertEqual(response.data["succeeded"], 3)
        self.assertEqual(response.data["failed"], 0)

        # Refresh from db
        self.incident_1.refresh_from_db()
        self.incident_2.refresh_from_db()
        self.incident_3.refresh_from_db()
        self.assertEqual(self.incident_1.status, IncidentStatus.ACKNOWLEDGED)
        self.assertEqual(self.incident_2.status, IncidentStatus.ACKNOWLEDGED)
        self.assertEqual(self.incident_3.status, IncidentStatus.ACKNOWLEDGED)

        # Verify bulk audit log
        self.assertTrue(
            AuditLog.objects.filter(
                organization=self.org,
                action=AuditAction.INCIDENT_BULK_UPDATED,
                actor=self.owner,
            ).exists()
        )

    def test_bulk_status_transition_partial_failure_handled_gracefully(self):
        # Move incident_1 to ACKNOWLEDGED first
        self.client.force_authenticate(user=self.owner)
        detail_url = f"/api/v1/organizations/{self.org.id}/incidents/{self.incident_1.id}/"
        self.client.patch(detail_url, {"status": IncidentStatus.ACKNOWLEDGED}, format="json")

        bulk_url = f"/api/v1/organizations/{self.org.id}/incidents/bulk/"
        # Now try to transition incident_1, incident_2 to IN_PROGRESS.
        # incident_1 (ACKNOWLEDGED -> IN_PROGRESS) will SUCCEED.
        # incident_2 (OPEN -> IN_PROGRESS) will FAIL according to ALLOWED_TRANSITIONS.
        data = {
            "incident_ids": [str(self.incident_1.id), str(self.incident_2.id)],
            "action": "set_status",
            "status": IncidentStatus.IN_PROGRESS,
        }
        response = self.client.post(bulk_url, data, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["total"], 2)
        self.assertEqual(response.data["succeeded"], 1)
        self.assertEqual(response.data["failed"], 1)

        self.incident_1.refresh_from_db()
        self.incident_2.refresh_from_db()
        self.assertEqual(self.incident_1.status, IncidentStatus.IN_PROGRESS)
        self.assertEqual(self.incident_2.status, IncidentStatus.OPEN)

    def test_bulk_priority_change(self):
        self.client.force_authenticate(user=self.agent)
        bulk_url = f"/api/v1/organizations/{self.org.id}/incidents/bulk/"
        data = {
            "incident_ids": [str(self.incident_2.id), str(self.incident_3.id)],
            "action": "set_priority",
            "priority": IncidentPriority.P1,
        }
        response = self.client.post(bulk_url, data, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["succeeded"], 2)

        self.incident_2.refresh_from_db()
        self.incident_3.refresh_from_db()
        self.assertEqual(self.incident_2.priority, IncidentPriority.P1)
        self.assertEqual(self.incident_3.priority, IncidentPriority.P1)

    def test_bulk_assignee_change(self):
        self.client.force_authenticate(user=self.owner)
        bulk_url = f"/api/v1/organizations/{self.org.id}/incidents/bulk/"
        data = {
            "incident_ids": [str(self.incident_1.id), str(self.incident_2.id)],
            "action": "set_assignee",
            "assignee_id": str(self.agent_membership.id),
        }
        response = self.client.post(bulk_url, data, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["succeeded"], 2)

        self.incident_1.refresh_from_db()
        self.incident_2.refresh_from_db()
        self.assertEqual(self.incident_1.assignee_id, self.agent_membership.id)
        self.assertEqual(self.incident_2.assignee_id, self.agent_membership.id)

    def test_bulk_actions_validation_and_limits(self):
        self.client.force_authenticate(user=self.owner)
        bulk_url = f"/api/v1/organizations/{self.org.id}/incidents/bulk/"

        # Empty incident_ids
        resp1 = self.client.post(
            bulk_url,
            {"incident_ids": [], "action": "set_priority", "priority": "P1"},
            format="json",
        )
        self.assertEqual(resp1.status_code, status.HTTP_400_BAD_REQUEST)

        # Missing required parameter for action
        resp2 = self.client.post(
            bulk_url,
            {"incident_ids": [str(self.incident_1.id)], "action": "set_status"},
            format="json",
        )
        self.assertEqual(resp2.status_code, status.HTTP_400_BAD_REQUEST)
