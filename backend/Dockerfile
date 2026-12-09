# syntax=docker/dockerfile:1
FROM python:3.14-slim

ARG REQUIREMENTS_FILE=requirements/development.txt

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# Non-root user matching typical Ubuntu host UID/GID (1000) for clean bind-mount permissions
RUN groupadd --gid 1000 appgroup \
    && useradd --uid 1000 --gid appgroup --create-home --shell /bin/bash appuser

# Install Python dependencies first to leverage Docker layer & BuildKit pip cache
COPY requirements/ ./requirements/
RUN --mount=type=cache,target=/root/.cache/pip \
    pip install --upgrade pip \
    && pip install -r "${REQUIREMENTS_FILE}"

# Copy application source
COPY --chown=appuser:appgroup . .

RUN mkdir -p /app/media /app/staticfiles \
    && chown -R appuser:appgroup /app/media /app/staticfiles

USER appuser

EXPOSE 8000

CMD ["daphne", "-b", "0.0.0.0", "-p", "8000", "config.asgi:application"]
