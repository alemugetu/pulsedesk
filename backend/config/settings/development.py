from pathlib import Path

import environ

from .base import *

# ---------------------------------------------------------------------------
# Development settings
# ---------------------------------------------------------------------------
DEBUG = True

BASE_DIR = Path(__file__).resolve().parent.parent.parent

env = environ.Env()
env.read_env(BASE_DIR / ".env")

ALLOWED_HOSTS = env.list(
    "ALLOWED_HOSTS",
    default=["127.0.0.1", "localhost", ".onrender.com"],
)
if ".onrender.com" not in ALLOWED_HOSTS:
    ALLOWED_HOSTS.append(".onrender.com")

# ---------------------------------------------------------------------------
# CORS — Development
# Explicitly allow Vite dev server origins for local development.
# Supports both default port 5173 and fallback port 5174.
# ---------------------------------------------------------------------------
CORS_ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:5174",
]

CORS_ALLOW_CREDENTIALS = True

# Allow common headers for authentication and content negotiation
CORS_ALLOW_HEADERS = [
    "accept",
    "accept-encoding",
    "authorization",
    "content-type",
    "dnt",
    "origin",
    "user-agent",
    "x-csrftoken",
    "x-requested-with",
]

# Allow common HTTP methods
CORS_ALLOW_METHODS = [
    "DELETE",
    "GET",
    "OPTIONS",
    "PATCH",
    "POST",
    "PUT",
]

# DB_URL must be present — no silent SQLite fallback.
# A missing or invalid DB_URL will raise ImproperlyConfigured immediately,
# preventing accidental development against the wrong database.
DATABASES = {
    "default": env.db("DB_URL"),
}

# Supabase requires SSL. django-environ parses sslmode from the connection
# string if present; add it explicitly as a safe default for Supabase.
DATABASES["default"].setdefault("OPTIONS", {})
DATABASES["default"]["OPTIONS"].setdefault("sslmode", "require")


# ---------------------------------------------------------------------------
# Email — SMTP (e.g. Mailpit in Docker dev) or Resend via Anymail
# ---------------------------------------------------------------------------
EMAIL_BACKEND = env("EMAIL_BACKEND", default="anymail.backends.resend.EmailBackend")
EMAIL_HOST = env("EMAIL_HOST", default="localhost")
EMAIL_PORT = env.int("EMAIL_PORT", default=1025)
EMAIL_USE_TLS = env.bool("EMAIL_USE_TLS", default=False)
EMAIL_USE_SSL = env.bool("EMAIL_USE_SSL", default=False)
EMAIL_HOST_USER = env("EMAIL_HOST_USER", default="")
EMAIL_HOST_PASSWORD = env("EMAIL_HOST_PASSWORD", default="")
ANYMAIL = {
    "RESEND_API_KEY": env("RESEND_API_KEY", default=env("API_KEY", default="")),
}
DEFAULT_FROM_EMAIL = env("DEFAULT_FROM_EMAIL", default="PulseDesk <onboarding@resend.dev>")

# ---------------------------------------------------------------------------
# Celery — local Redis broker/result backend
# CELERY_BROKER_URL and CELERY_RESULT_BACKEND take precedence.
# REDIS_URL is a convenience fallback for local development only.
# ---------------------------------------------------------------------------
_default_redis_url = env("REDIS_URL", default="redis://127.0.0.1:6379/0")
if _default_redis_url.startswith("rediss://") and "ssl_cert_reqs" not in _default_redis_url:
    _sep = "&" if "?" in _default_redis_url else "?"
    _default_redis_url = f"{_default_redis_url}{_sep}ssl_cert_reqs=CERT_NONE"

CELERY_BROKER_URL = env("CELERY_BROKER_URL", default=_default_redis_url)
if CELERY_BROKER_URL.startswith("rediss://") and "ssl_cert_reqs" not in CELERY_BROKER_URL:
    _sep = "&" if "?" in CELERY_BROKER_URL else "?"
    CELERY_BROKER_URL = f"{CELERY_BROKER_URL}{_sep}ssl_cert_reqs=CERT_NONE"

CELERY_RESULT_BACKEND = env("CELERY_RESULT_BACKEND", default=CELERY_BROKER_URL)
if CELERY_RESULT_BACKEND.startswith("rediss://") and "ssl_cert_reqs" not in CELERY_RESULT_BACKEND:
    _sep = "&" if "?" in CELERY_RESULT_BACKEND else "?"
    CELERY_RESULT_BACKEND = f"{CELERY_RESULT_BACKEND}{_sep}ssl_cert_reqs=CERT_NONE"

if "rediss://" in CELERY_BROKER_URL or "rediss://" in CELERY_RESULT_BACKEND:
    import ssl

    CELERY_REDIS_BACKEND_USE_SSL = {"ssl_cert_reqs": ssl.CERT_NONE}
    CELERY_BROKER_USE_SSL = {"ssl_cert_reqs": ssl.CERT_NONE}

# Eager execution for seamless local development without standalone Celery worker
CELERY_TASK_ALWAYS_EAGER = env.bool("CELERY_TASK_ALWAYS_EAGER", default=True)
CELERY_TASK_EAGER_PROPAGATES = True

# ---------------------------------------------------------------------------
# Channels — local Redis channel layer
# Reuses the same Redis instance as Celery for development.
# CHANNEL_LAYERS takes precedence over REDIS_URL.
# ---------------------------------------------------------------------------
CHANNEL_LAYERS = {
    "default": {
        "BACKEND": "channels_redis.core.RedisChannelLayer",
        "CONFIG": {
            "hosts": [env("CHANNEL_REDIS_URL", default=_default_redis_url)],
        },
    },
}

# ---------------------------------------------------------------------------
# Realtime WebSocket development auth
# The browser WebSocket API cannot send the Authorization header, so local
# frontend development authenticates the operations feed by offering the JWT
# as a Sec-WebSocket-Protocol subprotocol. Production stays header-only.
# ---------------------------------------------------------------------------
REALTIME_ALLOW_SUBPROTOCOL_AUTH = True
