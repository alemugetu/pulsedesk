from email.utils import formataddr
from pathlib import Path

import environ

from .base import *

# ---------------------------------------------------------------------------
# Production settings
# ---------------------------------------------------------------------------
DEBUG = False

BASE_DIR = Path(__file__).resolve().parent.parent.parent

env = environ.Env()
env.read_env(BASE_DIR / ".env")

# In production, SECRET_KEY must come from the environment.
SECRET_KEY = env("SECRET_KEY")

ALLOWED_HOSTS = env.list(
    "ALLOWED_HOSTS",
    default=["127.0.0.1", "localhost", ".onrender.com", ".vercel.app"],
)

# Automatically trust all Render subdomains (.onrender.com), Vercel subdomains (.vercel.app),
# and the specific Render service hostname injected by Render (RENDER_EXTERNAL_HOSTNAME).
if ".onrender.com" not in ALLOWED_HOSTS:
    ALLOWED_HOSTS.append(".onrender.com")
if ".vercel.app" not in ALLOWED_HOSTS:
    ALLOWED_HOSTS.append(".vercel.app")

_render_hostname = env("RENDER_EXTERNAL_HOSTNAME", default=None)
if _render_hostname and _render_hostname not in ALLOWED_HOSTS:
    ALLOWED_HOSTS.append(_render_hostname)

# ---------------------------------------------------------------------------
# Database — Render Managed PostgreSQL (or external DB_URL)
# Supports DB_URL (or standard DATABASE_URL) from Render.
# Uses 'prefer' as default sslmode so both internal Render private network
# connections and SSL-enforced connections work smoothly.
# ---------------------------------------------------------------------------
_db_url = env("DB_URL", default=env("DATABASE_URL", default=None))
if not _db_url:
    DATABASES = {"default": env.db("DB_URL")}
else:
    DATABASES = {"default": env.db_url_config(_db_url)}

DATABASES["default"].setdefault("OPTIONS", {})
DATABASES["default"]["OPTIONS"].setdefault("sslmode", env("DB_SSLMODE", default="prefer"))

# ---------------------------------------------------------------------------
# Static Files & WhiteNoise
# WhiteNoise enables the production ASGI server (Daphne) to serve static files
# without requiring an external web server or Nginx.
# ---------------------------------------------------------------------------
STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"

# Insert WhiteNoiseMiddleware directly after SecurityMiddleware
MIDDLEWARE = list(MIDDLEWARE)
if "whitenoise.middleware.WhiteNoiseMiddleware" not in MIDDLEWARE:
    try:
        sec_idx = MIDDLEWARE.index("django.middleware.security.SecurityMiddleware")
        MIDDLEWARE.insert(sec_idx + 1, "whitenoise.middleware.WhiteNoiseMiddleware")
    except ValueError:
        MIDDLEWARE.insert(0, "whitenoise.middleware.WhiteNoiseMiddleware")

STORAGES = {
    "default": {
        "BACKEND": "django.core.files.storage.FileSystemStorage",
    },
    "staticfiles": {
        "BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage",
    },
}

# ---------------------------------------------------------------------------
# Security & Reverse Proxy (Render terminates SSL at its load balancer)
# ---------------------------------------------------------------------------
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_SSL_REDIRECT = env.bool("SECURE_SSL_REDIRECT", default=True)
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True

# ---------------------------------------------------------------------------
# CORS & CSRF — Production
# Allows cross-origin API and WebSocket communication from the Vercel frontend.
# ---------------------------------------------------------------------------
CORS_ALLOWED_ORIGINS = env.list("CORS_ALLOWED_ORIGINS", default=[])
CORS_ALLOWED_ORIGIN_REGEXES = [
    r"^https:\/\/.*\.vercel\.app$",
]
CORS_ALLOW_CREDENTIALS = True

CSRF_TRUSTED_ORIGINS = env.list("CSRF_TRUSTED_ORIGINS", default=[])
if "https://*.vercel.app" not in CSRF_TRUSTED_ORIGINS:
    CSRF_TRUSTED_ORIGINS.append("https://*.vercel.app")
if _render_hostname:
    _render_origin = f"https://{_render_hostname}"
    if _render_origin not in CSRF_TRUSTED_ORIGINS:
        CSRF_TRUSTED_ORIGINS.append(_render_origin)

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

CORS_ALLOW_METHODS = [
    "DELETE",
    "GET",
    "OPTIONS",
    "PATCH",
    "POST",
    "PUT",
]

# ---------------------------------------------------------------------------
# Email — Brevo via Anymail
# ---------------------------------------------------------------------------
EMAIL_BACKEND = "anymail.backends.brevo.EmailBackend"
ANYMAIL = {
    "BREVO_API_KEY": env("BREVO_API_KEY"),
}
BREVO_SENDER_EMAIL = env("BREVO_SENDER_EMAIL")
BREVO_SENDER_NAME = env("BREVO_SENDER_NAME")
DEFAULT_FROM_EMAIL = formataddr((BREVO_SENDER_NAME, BREVO_SENDER_EMAIL))

# ---------------------------------------------------------------------------
# Email Link URLs — production
# ---------------------------------------------------------------------------
FRONTEND_URL = env("FRONTEND_URL", default="https://pulsedesk-flax.vercel.app")
if _render_hostname:
    BACKEND_URL = env("BACKEND_URL", default=f"https://{_render_hostname}")
else:
    BACKEND_URL = env("BACKEND_URL", default="https://pulsedesk-jt2k.onrender.com")

# ---------------------------------------------------------------------------
# Celery — production Redis (credentials from environment only)
# Supports CELERY_BROKER_URL with fallback to REDIS_URL.
# If no external Redis is configured or points to 127.0.0.1/localhost,
# falls back gracefully to eager execution for free-tier deployments.
# ---------------------------------------------------------------------------
_default_redis = env("REDIS_URL", default="")
_raw_celery_broker = env("CELERY_BROKER_URL", default=_default_redis)
if any(h in _raw_celery_broker for h in ["127.0.0.1", "localhost"]):
    # 127.0.0.1/localhost cannot be reached inside isolated Render containers
    CELERY_BROKER_URL = ""
else:
    CELERY_BROKER_URL = _raw_celery_broker

CELERY_RESULT_BACKEND = env("CELERY_RESULT_BACKEND", default=CELERY_BROKER_URL)

if not CELERY_BROKER_URL:
    # Run tasks synchronously in-process if no remote Redis broker is provisioned
    CELERY_TASK_ALWAYS_EAGER = True
    CELERY_TASK_EAGER_PROPAGATES = True

# ---------------------------------------------------------------------------
# Channels & Realtime WebSockets — production
# ---------------------------------------------------------------------------
from urllib.parse import urlparse

# Ensure frontend domain and CORS allowed origins are in ALLOWED_HOSTS so
# Channels AllowedHostsOriginValidator accepts WebSocket connections from them.
if FRONTEND_URL:
    try:
        _fe_host = urlparse(FRONTEND_URL).hostname
        if _fe_host and _fe_host not in ALLOWED_HOSTS:
            ALLOWED_HOSTS.append(_fe_host)
    except Exception:
        pass

for _origin in CORS_ALLOWED_ORIGINS:
    try:
        _parsed_host = urlparse(_origin).hostname
        if _parsed_host and _parsed_host not in ALLOWED_HOSTS:
            ALLOWED_HOSTS.append(_parsed_host)
    except Exception:
        pass

# Enable subprotocol authentication for WebSockets (Sec-WebSocket-Protocol: pulsedesk.realtime.<jwt>)
# Required for browser WebSockets connecting from Vercel to Render, as browsers
# cannot attach custom HTTP Authorization headers to WebSocket handshakes.
REALTIME_ALLOW_SUBPROTOCOL_AUTH = env.bool("REALTIME_ALLOW_SUBPROTOCOL_AUTH", default=True)

# Channels — production Redis channel layer (with in-memory fallback if unconfigured or localhost)
_channel_redis = env("CHANNEL_REDIS_URL", default=CELERY_BROKER_URL)
_is_localhost_redis = any(h in _channel_redis for h in ["127.0.0.1", "localhost"])

if _channel_redis and not _is_localhost_redis:
    CHANNEL_LAYERS = {
        "default": {
            "BACKEND": "channels_redis.core.RedisChannelLayer",
            "CONFIG": {
                "hosts": [_channel_redis],
            },
        },
    }
else:
    # Single-instance in-memory fallback if Redis is not yet provisioned on Render
    CHANNEL_LAYERS = {
        "default": {
            "BACKEND": "channels.layers.InMemoryChannelLayer",
        },
    }
