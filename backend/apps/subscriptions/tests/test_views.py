"""Integration tests for platform subscription API views and RBAC."""

from django.contrib.auth import get_user_model
from django.urls import reverse
from organizations.models import Membership, MembershipStatus, Organization
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken
from subscriptions.models import BillingCycle, PlanStatus, SubscriptionStatus
from subscriptions.services import PlanService

User = get_user_model()


class PlatformSubscriptionViewsTest(APITestCase):
    """Test suite for platform plans and organization subscription endpoints."""

    def setUp(self):
        # Platform staff
        self.staff_user = User.objects.create_user(
            email="staff.tester@pulsedesk.test",
            password="Password123!",
            is_staff=True,
        )
        # Regular tenant user
        self.tenant_user = User.objects.create_user(
            email="tenant.owner@customer.test",
            password="Password123!",
            is_staff=False,
        )
        # Customer organization
        self.org = Organization.objects.create(name="Gamma Labs", slug="gamma-labs")
        Membership.objects.create(
            organization=self.org,
            user=self.tenant_user,
            status=MembershipStatus.ACTIVE,
        )

        # Plan for testing
        self.test_plan = PlanService.create_plan(
            {
                "code": "starter-view-test",
                "name": "Starter View Test",
                "price_monthly": 200.00,
                "price_yearly": 2000.00,
                "currency": "ETB",
                "max_agents": 5,
                "trial_days": 14,
            }
        )

        self.plans_url = reverse("platform_admin:plan-list")
        self.plan_detail_url = reverse(
            "platform_admin:plan-detail", kwargs={"plan_id": self.test_plan.id}
        )
        self.plan_status_url = reverse(
            "platform_admin:plan-status", kwargs={"plan_id": self.test_plan.id}
        )
        self.org_sub_url = reverse(
            "platform_admin:organization-subscription",
            kwargs={"organization_id": self.org.id},
        )

    def _auth(self, user):
        refresh = RefreshToken.for_user(user)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {refresh.access_token}")

    def test_anonymous_access_denied(self):
        self.client.credentials()  # Unset any credentials
        resp = self.client.get(self.plans_url)
        self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED)

        resp = self.client.get(self.org_sub_url)
        self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_regular_tenant_user_access_forbidden(self):
        self._auth(self.tenant_user)
        resp = self.client.get(self.plans_url)
        self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN)

        resp = self.client.get(self.org_sub_url)
        self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN)

    def test_platform_staff_list_plans(self):
        self._auth(self.staff_user)
        resp = self.client.get(self.plans_url)
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertTrue(len(resp.data) >= 1)

    def test_platform_staff_create_plan(self):
        self._auth(self.staff_user)
        payload = {
            "code": "premium-test",
            "name": "Premium Tier",
            "price_monthly": "999.00",
            "price_yearly": "9990.00",
            "currency": "ETB",
            "max_agents": 25,
            "max_teams": 10,
            "feature_flags": {"custom_sla": True},
            "features_list": ["Feature A", "Feature B"],
        }
        resp = self.client.post(self.plans_url, payload, format="json")
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED)
        self.assertEqual(resp.data["code"], "premium-test")
        self.assertEqual(resp.data["max_agents"], 25)

    def test_platform_staff_update_plan(self):
        self._auth(self.staff_user)
        resp = self.client.patch(
            self.plan_detail_url,
            {"name": "Updated Plan Name", "max_agents": 12},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.data["name"], "Updated Plan Name")
        self.assertEqual(resp.data["max_agents"], 12)

    def test_platform_staff_transition_plan_status(self):
        self._auth(self.staff_user)
        resp = self.client.post(
            self.plan_status_url,
            {"status": PlanStatus.INACTIVE},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.data["status"], PlanStatus.INACTIVE)

    def test_get_unassigned_organization_subscription(self):
        self._auth(self.staff_user)
        resp = self.client.get(self.org_sub_url)
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertIsNone(resp.data["id"])
        self.assertEqual(resp.data["organization_id"], str(self.org.id))
        self.assertEqual(resp.data["seat_usage"]["active_members_count"], 1)

    def test_assign_plan_to_organization_success(self):
        self._auth(self.staff_user)
        payload = {
            "plan_code": self.test_plan.code,
            "billing_cycle": BillingCycle.MONTHLY,
            "trial_days": 14,
        }
        resp = self.client.post(self.org_sub_url, payload, format="json")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.data["plan"]["code"], self.test_plan.code)
        self.assertEqual(resp.data["status"], SubscriptionStatus.TRIALING)
        self.assertEqual(resp.data["seat_usage"]["active_members_count"], 1)
        self.assertEqual(resp.data["seat_usage"]["max_agents"], 5)
        self.assertEqual(resp.data["seat_usage"]["seats_available"], 4)

    def test_assign_plan_capacity_exceeded_returns_400(self):
        self._auth(self.staff_user)
        # Add 6 more members -> total 7 members
        for i in range(6):
            u = User.objects.create_user(
                email=f"overflow{i}@gamma.test", password="Password123!"
            )
            Membership.objects.create(
                organization=self.org,
                user=u,
                status=MembershipStatus.ACTIVE,
            )

        # test_plan max_agents is 5 -> assigning should fail with 400
        payload = {"plan_id": str(self.test_plan.id)}
        resp = self.client.post(self.org_sub_url, payload, format="json")
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("agent seats", str(resp.data))

    def test_assign_plan_with_audit_reason_success(self):
        self._auth(self.staff_user)
        payload = {
            "plan_code": self.test_plan.code,
            "billing_cycle": BillingCycle.MONTHLY,
            "trial_days": 14,
            "reason": "Enterprise migration contract signed",
        }
        resp = self.client.post(self.org_sub_url, payload, format="json")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.data["plan"]["code"], self.test_plan.code)

    def test_update_subscription_status_patch_success(self):
        self._auth(self.staff_user)
        # Assign plan first
        self.client.post(
            self.org_sub_url,
            {"plan_code": self.test_plan.code},
            format="json",
        )

        patch_payload = {
            "status": SubscriptionStatus.ACTIVE,
            "cancel_at_period_end": True,
            "reason": "Customer cancellation scheduled",
        }
        resp = self.client.patch(self.org_sub_url, patch_payload, format="json")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.data["status"], SubscriptionStatus.ACTIVE)
        self.assertTrue(resp.data["cancel_at_period_end"])
        self.assertIsNotNone(resp.data["canceled_at"])

    def test_update_subscription_status_patch_validation_error(self):
        self._auth(self.staff_user)
        # Missing both status and cancel_at_period_end
        resp = self.client.patch(self.org_sub_url, {}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
