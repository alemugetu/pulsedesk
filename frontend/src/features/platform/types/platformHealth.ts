/**
 * Type definitions for Platform Health & Infrastructure Diagnostics.
 * Startup Capability 02 — Platform Health (Phase 02B).
 */

export type HealthStatus = 'healthy' | 'degraded' | 'unhealthy';

export interface DatabaseHealth {
  status: HealthStatus;
  latency_ms: number | null;
  engine: string;
  message: string;
}

export interface RedisHealth {
  status: HealthStatus;
  latency_ms: number | null;
  endpoint: string;
  message: string;
}

export interface CeleryHealth {
  status: HealthStatus;
  mode: 'eager' | 'distributed' | string;
  workers_count: number;
  workers: string[];
  message: string;
}

export interface WebSocketsHealth {
  status: HealthStatus;
  backend: string;
  latency_ms: number | null;
  message: string;
}

export interface StorageHealth {
  status: HealthStatus;
  backend: string;
  latency_ms: number | null;
  message: string;
}

export interface PlatformServicesHealth {
  database: DatabaseHealth;
  redis: RedisHealth;
  celery: CeleryHealth;
  websockets: WebSocketsHealth;
  storage: StorageHealth;
}

export interface PlatformSystemInfo {
  python_version: string;
  django_version: string;
  server_time: string;
}

export interface PlatformHealthResponse {
  status: HealthStatus;
  checked_at: string;
  duration_ms: number;
  environment: string;
  system: PlatformSystemInfo;
  services: PlatformServicesHealth;
}
