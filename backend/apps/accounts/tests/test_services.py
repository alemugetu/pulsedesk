from django.contrib.auth import get_user_model
from django.test import TestCase

from accounts.services import AuthService

User = get_user_model()


class AuthServiceTest(TestCase):
    """Test cases for AuthService"""

    def test_register_user_success(self):
        """Test successful user registration"""
        user = AuthService.register_user(email="test@example.com", password="testpass123")
        self.assertEqual(user.email, "test@example.com")
        self.assertTrue(user.check_password("testpass123"))

    def test_register_user_with_extra_fields(self):
        """Test user registration with additional fields"""
        user = AuthService.register_user(
            email="test@example.com",
            password="testpass123",
            first_name="John",
            last_name="Doe",
        )
        self.assertEqual(user.first_name, "John")
        self.assertEqual(user.last_name, "Doe")

    def test_register_user_normalizes_email(self):
        """Test that registration normalizes email"""
        user = AuthService.register_user(email="TEST@EXAMPLE.COM", password="testpass123")
        self.assertEqual(user.email, "test@example.com")

    def test_register_invited_user_with_unusable_password(self):
        """Test that an invited user with an unusable password placeholder can register successfully."""
        invited_user = User.objects.create_user(email="invited@example.com", password=None)
        invited_user.set_unusable_password()
        invited_user.save()

        user = AuthService.register_user(
            email="invited@example.com",
            password="SecurePassword123!",
            first_name="Invited",
            last_name="Member",
        )
        self.assertEqual(user.id, invited_user.id)
        self.assertTrue(user.check_password("SecurePassword123!"))
        self.assertTrue(user.has_usable_password())
        self.assertTrue(user.is_verified)
        self.assertEqual(user.first_name, "Invited")
