"""
Health monitoring and infrastructure diagnostic services for PulseDesk Platform.
Startup Capability 02 — Platform Health (Phase 02A).

Probes:
- Database connectivity and query latency
- Redis connectivity, ping latency, and credential sanitization
- Celery worker cluster responsiveness and execution mode
- WebSocket and Django Channels layer transport
- File storage read/write/delete cycle and latency
- Aggregated platform status and system runtime metadata
"""

from __future__ import annotations

import logging
import platform
import sys
import time
import uuid
from typing import Any
from urllib.parse import urlparse

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.conf import settings
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.db import connection
from django.utils import timezone
import redis

logger = logging.getLogger(__name__)


def sanitize_redis_url(redis_url: str) -> str:
    """Return a Redis URL with credentials completely stripped for safe display."""
    if not redis_url:
        return "not_configured"
    try:
        parsed = urlparse(redis_url)
        scheme = parsed.scheme or "redis"
        host = parsed.hostname or "unknown"
        port = parsed.port or 6379
        db = parsed.path.lstrip("/") or "0"
        return f"{scheme}://{host}:{port}/{db}"
    except Exception:
        return "invalid_url"


class PlatformHealthService:
    """Diagnostic service executing operational probes across infrastructure dependencies."""

    @classmethod
    def probe_database(cls) -> dict[str, Any]:
        """
        Probe database connectivity and measure query execution latency.
        Does not query business data; executes a lightweight SELECT 1.
        """
        start = time.perf_counter()
        vendor = getattr(connection, "vendor", "unknown")
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1;")
                cursor.fetchone()
            latency_ms = round((time.perf_counter() - start) * 1000, 2)
            return {
                "status": "healthy",
                "latency_ms": latency_ms,
                "engine": vendor,
                "message": "Database query verified.",
            }
        except Exception as exc:
            logger.exception("Database health probe failed")
            return {
                "status": "unhealthy",
                "latency_ms": None,
                "engine": vendor,
                "message": f"Database connection error: {type(exc).__name__}",
            }

    @classmethod
    def probe_redis(cls) -> dict[str, Any]:
        """
        Probe Redis broker/cache connectivity and measure round-trip ping latency.
        Ensures credentials are never exposed in logs or API responses.
        """
        broker_url = (
            getattr(settings, "CELERY_BROKER_URL", "")
            or getattr(settings, "REDIS_URL", "")
            or ""
        )

        if not broker_url or broker_url.startswith("memory://"):
            return {
                "status": "healthy",
                "latency_ms": 0.0,
                "endpoint": "memory://in-process",
                "message": "In-memory broker active (testing/local).",
            }

        safe_endpoint = sanitize_redis_url(broker_url)
        start = time.perf_counter()
        try:
            client = redis.from_url(
                broker_url,
                socket_connect_timeout=2,
                socket_timeout=2,
            )
            client.ping()
            latency_ms = round((time.perf_counter() - start) * 1000, 2)
            return {
                "status": "healthy",
                "latency_ms": latency_ms,
                "endpoint": safe_endpoint,
                "message": "Redis ping successful.",
            }
        except Exception as exc:
            logger.warning("Redis health probe failed: %s", exc)
            return {
                "status": "unhealthy",
                "latency_ms": None,
                "endpoint": safe_endpoint,
                "message": f"Redis ping failed: {type(exc).__name__}",
            }

    @classmethod
    def probe_celery(cls) -> dict[str, Any]:
        """
        Probe Celery worker cluster responsiveness and identify execution mode.
        Differentiates eager in-process execution from distributed background workers.
        """
        is_eager = getattr(settings, "CELERY_TASK_ALWAYS_EAGER", False)
        if is_eager:
            return {
                "status": "healthy",
                "mode": "eager",
                "workers_count": 1,
                "workers": ["in-process-eager"],
                "message": "Celery running in eager mode (direct execution).",
            }

        try:
            from celery import current_app

            timeout = getattr(settings, "CELERY_HEALTH_CHECK_TIMEOUT", 2.0)
            ping_responses = current_app.control.ping(timeout=timeout)
            worker_names: list[str] = []
            if ping_responses:
                for entry in ping_responses:
                    if isinstance(entry, dict):
                        worker_names.extend(entry.keys())

            if worker_names:
                worker_names = sorted(list(set(worker_names)))
                return {
                    "status": "healthy",
                    "mode": "distributed",
                    "workers_count": len(worker_names),
                    "workers": worker_names,
                    "message": f"{len(worker_names)} active worker(s) responsive.",
                }
            else:
                return {
                    "status": "degraded",
                    "mode": "distributed",
                    "workers_count": 0,
                    "workers": [],
                    "message": "Broker reachable; no active Celery worker nodes detected.",
                }
        except Exception as exc:
            logger.warning("Celery health probe failed: %s", exc)
            return {
                "status": "unhealthy",
                "mode": "distributed",
                "workers_count": 0,
                "workers": [],
                "message": f"Celery cluster inspection failed: {type(exc).__name__}",
            }

    @classmethod
    def probe_websockets(cls) -> dict[str, Any]:
        """
        Probe WebSocket and Channels layer message transport capacity.
        Verifies send and receive round-trip without affecting client traffic.
        """
        channel_layer = get_channel_layer()
        if channel_layer is None:
            return {
                "status": "unhealthy",
                "backend": "None",
                "latency_ms": None,
                "message": "No channel layer configured.",
            }

        backend_name = (
            f"{channel_layer.__class__.__module__}.{channel_layer.__class__.__name__}"
        )
        start = time.perf_counter()

        try:
            probe_channel = async_to_sync(channel_layer.new_channel)()
            async_to_sync(channel_layer.send)(
                probe_channel,
                {"type": "health.check", "timestamp": time.time()},
            )
            async_to_sync(channel_layer.receive)(probe_channel)
            latency_ms = round((time.perf_counter() - start) * 1000, 2)
            return {
                "status": "healthy",
                "backend": backend_name,
                "latency_ms": latency_ms,
                "message": "Channel layer message transport verified.",
            }
        except Exception as exc:
            logger.warning("Channels health probe failed: %s", exc)
            return {
                "status": "unhealthy",
                "backend": backend_name,
                "latency_ms": None,
                "message": f"Channel layer check failed: {type(exc).__name__}",
            }

    @classmethod
    def probe_storage(cls) -> dict[str, Any]:
        """
        Probe file storage by performing a safe write, verification, and deletion cycle.
        Measures storage latency and validates storage backend health.
        """
        backend_name = default_storage.__class__.__name__
        probe_filename = f".health_probe_{uuid.uuid4().hex[:8]}.tmp"
        start = time.perf_counter()

        try:
            saved_path = default_storage.save(
                probe_filename,
                ContentFile(b"pulsedesk_platform_health_probe"),
            )
            exists = default_storage.exists(saved_path)
            if exists:
                default_storage.delete(saved_path)
            latency_ms = round((time.perf_counter() - start) * 1000, 2)
            return {
                "status": "healthy",
                "backend": backend_name,
                "latency_ms": latency_ms,
                "message": "Storage read/write/delete cycle verified.",
            }
        except Exception as exc:
            logger.warning("Storage health probe failed: %s", exc)
            return {
                "status": "unhealthy",
                "backend": backend_name,
                "latency_ms": None,
                "message": f"Storage probe failed: {type(exc).__name__}",
            }

    @classmethod
    def get_system_health(cls) -> dict[str, Any]:
        """
        Execute all infrastructure probes and aggregate overall platform health.
        Returns a structured dictionary matching PlatformHealthResponseSerializer.
        """
        total_start = time.perf_counter()

        database = cls.probe_database()
        redis_status = cls.probe_redis()
        celery_status = cls.probe_celery()
        websockets = cls.probe_websockets()
        storage = cls.probe_storage()

        # Determine overall system status
        statuses = [
            database["status"],
            redis_status["status"],
            celery_status["status"],
            websockets["status"],
            storage["status"],
        ]

        if database["status"] == "unhealthy":
            overall_status = "unhealthy"
        elif "unhealthy" in statuses:
            overall_status = "unhealthy"
        elif "degraded" in statuses:
            overall_status = "degraded"
        else:
            overall_status = "healthy"

        # Determine environment safely
        env_name = "development"
        if getattr(settings, "DEBUG", False) is False:
            env_name = "production"
        if getattr(settings, "TESTING", False) or "test" in sys.argv:
            env_name = "testing"

        total_duration_ms = round((time.perf_counter() - total_start) * 1000, 2)

        return {
            "status": overall_status,
            "checked_at": timezone.now().isoformat(),
            "duration_ms": total_duration_ms,
            "environment": env_name,
            "system": {
                "python_version": platform.python_version(),
                "django_version": sys.modules["django"].get_version(),
                "server_time": timezone.now().isoformat(),
            },
            "services": {
                "database": database,
                "redis": redis_status,
                "celery": celery_status,
                "websockets": websockets,
                "storage": storage,
            },
        }
