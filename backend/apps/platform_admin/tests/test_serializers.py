"""Tests for platform serializers."""

import uuid

from django.test import TestCase

from platform_admin.serializers import PlatformAuthStatusSerializer


class PlatformSerializersTest(TestCase):
    """Test suite for PlatformAuthStatusSerializer."""

    def test_serializer_representation(self):
        """Serialized representation produces expected fields."""
        user_id = uuid.uuid4()
        payload = {
            "user_id": user_id,
            "email": "staff@example.com",
            "is_staff": True,
            "is_superuser": False,
            "message": "Platform staff verified.",
        }

        serializer = PlatformAuthStatusSerializer(payload)
        data = serializer.data
        self.assertEqual(data["user_id"], str(user_id))
        self.assertEqual(data["email"], "staff@example.com")
        self.assertTrue(data["is_staff"])
        self.assertFalse(data["is_superuser"])
        self.assertEqual(data["message"], "Platform staff verified.")
