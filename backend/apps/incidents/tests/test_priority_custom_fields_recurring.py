from datetime import timedelta

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from audit_logs.models import AuditAction, AuditLog
from incidents.models import (
    CustomFieldDefinition,
    CustomFieldType,
    Incident,
    IncidentImpact,
    IncidentPriority,
    IncidentUrgency,
    RecurringFrequency,
    RecurringIncidentSchedule,
    calculate_priority_from_matrix,
)
from incidents.services import (
    CategoryService,
    CustomFieldService,
    IncidentService,
    RecurringIncidentService,
)
from incidents.tasks import generate_recurring_incidents
from organizations.models import Membership, MembershipStatus, Role
from organizations.services import OrganizationService

User = get_user_model()


class PriorityCustomFieldsRecurringTestCase(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(email="owner@example.com", password="Password123!")
        self.agent = User.objects.create_user(email="agent@example.com", password="Password123!")
        self.viewer = User.objects.create_user(email="viewer@example.com", password="Password123!")

        self.org = OrganizationService.create_organization(user=self.owner, name="Acme Tech")
        self.other_owner = User.objects.create_user(
            email="other_owner@example.com", password="Password123!"
        )
        self.other_org = OrganizationService.create_organization(
            user=self.other_owner, name="Other Org"
        )

        self.agent_membership = self.add_member(self.org, self.agent, "agent")
        self.viewer_membership = self.add_member(self.org, self.viewer, "viewer")

        self.category = CategoryService.create_category(
            organization=self.org,
            name="Infrastructure",
            description="Core infra issues",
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
    # 1. ITIL Priority Matrix Automation Tests
    # =========================================================================

    def test_priority_matrix_pure_function(self):
        self.assertEqual(
            calculate_priority_from_matrix(IncidentImpact.HIGH, IncidentUrgency.HIGH),
            IncidentPriority.P1,
        )
        self.assertEqual(
            calculate_priority_from_matrix(IncidentImpact.HIGH, IncidentUrgency.MEDIUM),
            IncidentPriority.P2,
        )
        self.assertEqual(
            calculate_priority_from_matrix(IncidentImpact.MEDIUM, IncidentUrgency.HIGH),
            IncidentPriority.P2,
        )
        self.assertEqual(
            calculate_priority_from_matrix(IncidentImpact.HIGH, IncidentUrgency.LOW),
            IncidentPriority.P3,
        )
        self.assertEqual(
            calculate_priority_from_matrix(IncidentImpact.MEDIUM, IncidentUrgency.MEDIUM),
            IncidentPriority.P3,
        )
        self.assertEqual(
            calculate_priority_from_matrix(IncidentImpact.LOW, IncidentUrgency.HIGH),
            IncidentPriority.P3,
        )
        self.assertEqual(
            calculate_priority_from_matrix(IncidentImpact.MEDIUM, IncidentUrgency.LOW),
            IncidentPriority.P4,
        )
        self.assertEqual(
            calculate_priority_from_matrix(IncidentImpact.LOW, IncidentUrgency.MEDIUM),
            IncidentPriority.P4,
        )
        self.assertEqual(
            calculate_priority_from_matrix(IncidentImpact.LOW, IncidentUrgency.LOW),
            IncidentPriority.P4,
        )

    def test_incident_create_api_priority_automation_and_override(self):
        self.client.force_authenticate(user=self.owner)
        url = f"/api/v1/organizations/{self.org.id}/incidents/"

        # 1. High Impact + High Urgency without explicit priority -> Automatically P1
        payload_p1 = {
            "title": "Major Outage",
            "impact": IncidentImpact.HIGH,
            "urgency": IncidentUrgency.HIGH,
        }
        res_p1 = self.client.post(url, payload_p1, format="json")
        self.assertEqual(res_p1.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res_p1.data["priority"], IncidentPriority.P1)
        self.assertEqual(res_p1.data["impact"], IncidentImpact.HIGH)
        self.assertEqual(res_p1.data["urgency"], IncidentUrgency.HIGH)

        # 2. Low Impact + Low Urgency without explicit priority -> Automatically P4
        payload_p4 = {
            "title": "Minor Typo",
            "impact": IncidentImpact.LOW,
            "urgency": IncidentUrgency.LOW,
        }
        res_p4 = self.client.post(url, payload_p4, format="json")
        self.assertEqual(res_p4.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res_p4.data["priority"], IncidentPriority.P4)

        # 3. Explicit priority override preserved
        payload_override = {
            "title": "Critical Override",
            "impact": IncidentImpact.LOW,
            "urgency": IncidentUrgency.LOW,
            "priority": IncidentPriority.P1,
        }
        res_override = self.client.post(url, payload_override, format="json")
        self.assertEqual(res_override.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res_override.data["priority"], IncidentPriority.P1)

    def test_incident_update_priority_matrix_recomputation(self):
        self.client.force_authenticate(user=self.owner)
        # Create an incident initially at Low + Low (P4)
        inc = IncidentService.create_incident(
            organization=self.org,
            reporter_user=self.owner,
            title="Initial Low Issue",
            impact=IncidentImpact.LOW,
            urgency=IncidentUrgency.LOW,
        )
        self.assertEqual(inc.priority, IncidentPriority.P4)

        # Patch impact & urgency to High + High without passing priority -> recomputes to P1
        patch_url = f"/api/v1/organizations/{self.org.id}/incidents/{inc.id}/"
        res = self.client.patch(
            patch_url,
            {"impact": IncidentImpact.HIGH, "urgency": IncidentUrgency.HIGH},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["priority"], IncidentPriority.P1)
        self.assertEqual(res.data["impact"], IncidentImpact.HIGH)
        self.assertEqual(res.data["urgency"], IncidentUrgency.HIGH)

        inc.refresh_from_db()
        self.assertEqual(inc.priority, IncidentPriority.P1)

        # Verify audit log was emitted
        audit = AuditLog.objects.filter(
            organization=self.org,
            action=AuditAction.INCIDENT_PRIORITY_CHANGED,
            resource_id=str(inc.id),
        ).first()
        self.assertIsNotNone(audit)
        self.assertEqual(audit.changes["old_priority"], IncidentPriority.P4)
        self.assertEqual(audit.changes["new_priority"], IncidentPriority.P1)

    # =========================================================================
    # 2. Custom Incident Fields Tests
    # =========================================================================

    def test_custom_field_definition_crud(self):
        self.client.force_authenticate(user=self.owner)
        url = f"/api/v1/organizations/{self.org.id}/custom-fields/"

        # Create dropdown custom field
        dropdown_payload = {
            "name": "Environment Tier",
            "field_type": CustomFieldType.DROPDOWN,
            "options": ["production", "staging", "development"],
            "is_required": True,
        }
        res = self.client.post(url, dropdown_payload, format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data["name"], "Environment Tier")
        self.assertEqual(res.data["field_key"], "environment_tier")
        self.assertEqual(res.data["field_type"], CustomFieldType.DROPDOWN)
        self.assertEqual(res.data["is_required"], True)
        field_id = res.data["id"]

        # Duplicate field name rejected
        res_dup = self.client.post(url, dropdown_payload, format="json")
        self.assertEqual(res_dup.status_code, status.HTTP_400_BAD_REQUEST)

        # List custom fields
        list_res = self.client.get(url)
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(list_res.data), 1)

        # Detail & Update
        detail_url = f"/api/v1/organizations/{self.org.id}/custom-fields/{field_id}/"
        patch_res = self.client.patch(
            detail_url,
            {"is_required": False, "options": ["production", "staging", "development", "qa"]},
            format="json",
        )
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_res.data["is_required"], False)
        self.assertIn("qa", patch_res.data["options"])

        # Viewer without manage permission is denied
        self.client.force_authenticate(user=self.viewer)
        delete_denied = self.client.delete(detail_url)
        self.assertEqual(delete_denied.status_code, status.HTTP_403_FORBIDDEN)

        # Owner deletes custom field
        self.client.force_authenticate(user=self.owner)
        delete_res = self.client.delete(detail_url)
        self.assertEqual(delete_res.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(CustomFieldDefinition.objects.filter(id=field_id).exists())

    def test_incident_custom_fields_validation_and_persistence(self):
        self.client.force_authenticate(user=self.owner)

        # Define custom fields:
        # 1. required text field
        CustomFieldService.create_definition(
            organization=self.org,
            actor_user=self.owner,
            name="Service Cluster",
            field_type=CustomFieldType.TEXT,
            is_required=True,
        )
        # 2. dropdown field
        CustomFieldService.create_definition(
            organization=self.org,
            actor_user=self.owner,
            name="Deployment Tier",
            field_type=CustomFieldType.DROPDOWN,
            options=["blue", "green"],
            is_required=False,
        )
        # 3. number field
        CustomFieldService.create_definition(
            organization=self.org,
            actor_user=self.owner,
            name="Affected Shards",
            field_type=CustomFieldType.NUMBER,
            is_required=False,
        )

        create_url = f"/api/v1/organizations/{self.org.id}/incidents/"

        # 1. Missing required field -> 400 error
        missing_payload = {
            "title": "Cluster Down",
            "custom_fields": {"deployment_tier": "blue"},
        }
        res_missing = self.client.post(create_url, missing_payload, format="json")
        self.assertEqual(res_missing.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("service_cluster", str(res_missing.data))

        # 2. Invalid dropdown choice -> 400 error
        invalid_choice = {
            "title": "Cluster Down",
            "custom_fields": {
                "service_cluster": "k8s-us-east-1",
                "deployment_tier": "invalid-tier",
            },
        }
        res_choice = self.client.post(create_url, invalid_choice, format="json")
        self.assertEqual(res_choice.status_code, status.HTTP_400_BAD_REQUEST)

        # 3. Invalid number -> 400 error
        invalid_num = {
            "title": "Cluster Down",
            "custom_fields": {
                "service_cluster": "k8s-us-east-1",
                "affected_shards": "not-a-number",
            },
        }
        res_num = self.client.post(create_url, invalid_num, format="json")
        self.assertEqual(res_num.status_code, status.HTTP_400_BAD_REQUEST)

        # 4. Valid custom fields -> 201 Created
        valid_payload = {
            "title": "Cluster Down",
            "custom_fields": {
                "service_cluster": "k8s-us-east-1",
                "deployment_tier": "blue",
                "affected_shards": 4,
            },
        }
        res_valid = self.client.post(create_url, valid_payload, format="json")
        self.assertEqual(res_valid.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res_valid.data["custom_fields"]["service_cluster"], "k8s-us-east-1")
        self.assertEqual(res_valid.data["custom_fields"]["affected_shards"], 4)
        inc_id = res_valid.data["id"]

        # 5. Patch and merge custom fields
        patch_url = f"/api/v1/organizations/{self.org.id}/incidents/{inc_id}/"
        patch_res = self.client.patch(
            patch_url,
            {"custom_fields": {"affected_shards": 8, "deployment_tier": "green"}},
            format="json",
        )
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_res.data["custom_fields"]["affected_shards"], 8)
        self.assertEqual(patch_res.data["custom_fields"]["deployment_tier"], "green")
        self.assertEqual(patch_res.data["custom_fields"]["service_cluster"], "k8s-us-east-1")

    # =========================================================================
    # 3. Recurring Incident Schedule Tests
    # =========================================================================

    def test_recurring_incident_schedule_crud_and_manual_trigger(self):
        self.client.force_authenticate(user=self.owner)
        url = f"/api/v1/organizations/{self.org.id}/recurring-schedules/"

        # Create schedule
        create_payload = {
            "title": "Weekly Database Backup Verification",
            "description": "Verify offsite replication and snapshots",
            "frequency": RecurringFrequency.WEEKLY,
            "interval_count": 1,
            "priority": IncidentPriority.P3,
            "category_id": str(self.category.id),
        }
        res = self.client.post(url, create_payload, format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data["title"], "Weekly Database Backup Verification")
        self.assertEqual(res.data["frequency"], RecurringFrequency.WEEKLY)
        sched_id = res.data["id"]
        initial_next_run = res.data["next_run_at"]

        # Detail & Update
        detail_url = f"{url}{sched_id}/"
        res_patch = self.client.patch(
            detail_url,
            {"interval_count": 2, "priority": IncidentPriority.P2},
            format="json",
        )
        self.assertEqual(res_patch.status_code, status.HTTP_200_OK)
        self.assertEqual(res_patch.data["interval_count"], 2)
        self.assertEqual(res_patch.data["priority"], IncidentPriority.P2)

        # Trigger manually
        trigger_url = f"{detail_url}trigger/"
        trigger_res = self.client.post(trigger_url, {}, format="json")
        self.assertEqual(trigger_res.status_code, status.HTTP_201_CREATED)
        self.assertIn("Weekly Database Backup Verification", trigger_res.data["title"])
        self.assertEqual(trigger_res.data["priority"], IncidentPriority.P2)

        # Schedule next_run_at advanced
        sched = RecurringIncidentSchedule.objects.get(id=sched_id)
        self.assertIsNotNone(sched.last_run_at)
        self.assertNotEqual(sched.next_run_at.isoformat(), initial_next_run)

    def test_celery_task_periodic_generation(self):
        now = timezone.now()
        past_time = now - timedelta(hours=1)
        future_time = now + timedelta(days=2)

        # 1. Schedule that is due
        due_schedule = RecurringIncidentService.create_schedule(
            organization=self.org,
            actor_user=self.owner,
            title="Due Daily Maintenance",
            frequency=RecurringFrequency.DAILY,
            interval_count=1,
            next_run_at=past_time,
        )

        # 2. Schedule that is NOT due
        future_schedule = RecurringIncidentService.create_schedule(
            organization=self.org,
            actor_user=self.owner,
            title="Future Maintenance",
            frequency=RecurringFrequency.WEEKLY,
            interval_count=1,
            next_run_at=future_time,
        )

        initial_count = Incident.objects.filter(organization=self.org).count()

        # Run Celery task
        result = generate_recurring_incidents()
        self.assertIn("Generated 1 recurring incidents successfully", result)

        # Check incidents count increased by 1
        new_count = Incident.objects.filter(organization=self.org).count()
        self.assertEqual(new_count, initial_count + 1)

        # Due schedule advanced
        due_schedule.refresh_from_db()
        self.assertGreater(due_schedule.next_run_at, now)
        self.assertIsNotNone(due_schedule.last_run_at)

        # Future schedule untouched
        future_schedule.refresh_from_db()
        self.assertIsNone(future_schedule.last_run_at)
