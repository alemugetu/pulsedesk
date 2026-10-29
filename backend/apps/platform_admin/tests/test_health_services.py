"""Unit tests for platform health diagnostic services (Phase 02A)."""

from unittest.mock import MagicMock, patch

from django.test import SimpleTestCase, TestCase

from platform_admin.health_services import (
    PlatformHealthService,
    sanitize_redis_url,
)


class TestSanitizeRedisUrl(SimpleTestCase):
    """Test Redis URL sanitization to ensure credentials are never leaked."""

    def test_sanitize_redis_url_with_credentials(self):
        url = "redis://default:supersecretpassword@redis.internal.net:6379/1"
        sanitized = sanitize_redis_url(url)
        self.assertEqual(sanitized, "redis://redis.internal.net:6379/1")
        self.assertNotIn("supersecretpassword", sanitized)
        self.assertNotIn("default", sanitized)

    def test_sanitize_rediss_ssl_url_with_credentials(self):
        url = "rediss://admin:token123@secure-redis.upstash.io:6380/0"
        sanitized = sanitize_redis_url(url)
        self.assertEqual(sanitized, "rediss://secure-redis.upstash.io:6380/0")
        self.assertNotIn("token123", sanitized)

    def test_sanitize_empty_and_fallback_urls(self):
        self.assertEqual(sanitize_redis_url(""), "not_configured")
        self.assertEqual(sanitize_redis_url("redis://localhost:6379"), "redis://localhost:6379/0")


class TestPlatformHealthService(TestCase):
    """Test diagnostic probes executed by PlatformHealthService."""

    def test_probe_database_success(self):
        result = PlatformHealthService.probe_database()
        self.assertEqual(result["status"], "healthy")
        self.assertIsInstance(result["latency_ms"], float)
        self.assertGreaterEqual(result["latency_ms"], 0.0)
        self.assertIn("engine", result)
        self.assertIn("message", result)

    @patch("platform_admin.health_services.connection.cursor")
    def test_probe_database_failure(self, mock_cursor):
        mock_cursor.side_effect = RuntimeError(
            "DB connection timeout at postgres://user:secretpass@host:5432/db"
        )
        result = PlatformHealthService.probe_database()
        self.assertEqual(result["status"], "unhealthy")
        self.assertIsNone(result["latency_ms"])
        self.assertIn("RuntimeError", result["message"])
        self.assertIsNotNone(result["failure_details"])
        self.assertEqual(result["failure_details"]["error_type"], "RuntimeError")
        self.assertNotIn("secretpass", result["failure_details"]["error_message"])
        self.assertIn("remediation_hint", result["failure_details"])

    def test_sanitize_error_message(self):
        from platform_admin.health_services import sanitize_error_message

        raw = "Failed connection to redis://admin:verysecret@10.0.0.1:6379/0?token=xyz123"
        sanitized = sanitize_error_message(raw)
        self.assertNotIn("verysecret", sanitized)
        self.assertNotIn("xyz123", sanitized)
        self.assertIn("://***:***@", sanitized)

    def test_probe_redis_testing_environment(self):
        # In testing settings, CELERY_BROKER_URL is "memory://"
        result = PlatformHealthService.probe_redis()
        self.assertEqual(result["status"], "healthy")
        self.assertEqual(result["endpoint"], "memory://in-process")

    @patch("platform_admin.health_services.redis.from_url")
    def test_probe_redis_distributed_success(self, mock_from_url):
        mock_client = MagicMock()
        mock_from_url.return_value = mock_client
        with self.settings(CELERY_BROKER_URL="redis://:pass@cache.host:6379/0"):
            result = PlatformHealthService.probe_redis()
            self.assertEqual(result["status"], "healthy")
            self.assertEqual(result["endpoint"], "redis://cache.host:6379/0")
            mock_client.ping.assert_called_once()

    @patch("platform_admin.health_services.redis.from_url")
    def test_probe_redis_distributed_failure(self, mock_from_url):
        mock_client = MagicMock()
        mock_client.ping.side_effect = ConnectionError("Connection refused")
        mock_from_url.return_value = mock_client
        with self.settings(CELERY_BROKER_URL="redis://:pass@cache.host:6379/0"):
            result = PlatformHealthService.probe_redis()
            self.assertEqual(result["status"], "unhealthy")
            self.assertIsNone(result["latency_ms"])
            self.assertEqual(result["endpoint"], "redis://cache.host:6379/0")

    def test_probe_celery_eager_mode(self):
        with self.settings(CELERY_TASK_ALWAYS_EAGER=True):
            result = PlatformHealthService.probe_celery()
            self.assertEqual(result["status"], "healthy")
            self.assertEqual(result["mode"], "eager")
            self.assertEqual(result["workers_count"], 1)

    @patch("celery.current_app.control.ping")
    def test_probe_celery_distributed_with_active_workers(self, mock_ping):
        mock_ping.return_value = [
            {"celery@worker-node-1": {"ok": "pong"}},
            {"celery@worker-node-2": {"ok": "pong"}},
        ]
        with self.settings(CELERY_TASK_ALWAYS_EAGER=False):
            result = PlatformHealthService.probe_celery()
            self.assertEqual(result["status"], "healthy")
            self.assertEqual(result["mode"], "distributed")
            self.assertEqual(result["workers_count"], 2)
            self.assertIn("celery@worker-node-1", result["workers"])

    @patch("celery.current_app.control.ping")
    def test_probe_celery_distributed_without_active_workers(self, mock_ping):
        mock_ping.return_value = []
        with self.settings(CELERY_TASK_ALWAYS_EAGER=False):
            result = PlatformHealthService.probe_celery()
            self.assertEqual(result["status"], "degraded")
            self.assertEqual(result["mode"], "distributed")
            self.assertEqual(result["workers_count"], 0)
            self.assertIsNotNone(result["failure_details"])
            self.assertEqual(result["failure_details"]["error_type"], "NoActiveWorkers")
            self.assertIn("remediation_hint", result["failure_details"])

    def test_probe_websockets_in_memory_layer(self):
        result = PlatformHealthService.probe_websockets()
        self.assertEqual(result["status"], "healthy")
        self.assertIn("InMemoryChannelLayer", result["backend"])
        self.assertIsInstance(result["latency_ms"], float)

    @patch("platform_admin.health_services.get_channel_layer")
    def test_probe_websockets_no_channel_layer(self, mock_get_channel_layer):
        mock_get_channel_layer.return_value = None
        result = PlatformHealthService.probe_websockets()
        self.assertEqual(result["status"], "unhealthy")
        self.assertEqual(result["backend"], "None")

    def test_probe_storage_success(self):
        result = PlatformHealthService.probe_storage()
        self.assertEqual(result["status"], "healthy")
        self.assertIn("backend", result)
        self.assertIsInstance(result["latency_ms"], float)

    @patch("platform_admin.health_services.default_storage.save")
    def test_probe_storage_failure(self, mock_save):
        mock_save.side_effect = PermissionError("Disk quota exceeded")
        result = PlatformHealthService.probe_storage()
        self.assertEqual(result["status"], "unhealthy")
        self.assertIsNone(result["latency_ms"])
        self.assertIn("PermissionError", result["message"])

    def test_get_system_health_aggregation(self):
        health = PlatformHealthService.get_system_health()
        self.assertIn(health["status"], ["healthy", "degraded", "unhealthy"])
        self.assertIn("checked_at", health)
        self.assertIn("duration_ms", health)
        self.assertIn("environment", health)
        self.assertIn("system", health)
        self.assertIn("services", health)
        self.assertIn("history", health)
        self.assertIsInstance(health["history"], list)
        self.assertGreater(len(health["history"]), 0)
        self.assertEqual(health["history"][0]["status"], health["status"])

        # Validate services dictionary
        services = health["services"]
        for key in ["database", "redis", "celery", "websockets", "storage"]:
            self.assertIn(key, services)
            self.assertIn("status", services[key])
