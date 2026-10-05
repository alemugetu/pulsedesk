/**
 * Type definitions for Platform Health & Infrastructure Diagnostics.
 * Startup Capability 02 — Platform Health (Phase 02B).
 */

export type HealthStatus = 'healthy' | 'degraded' | 'unhealthy';

export interface FailureDetails {
  error_type: string;
  error_message: string;
  remediation_hint: string;
}

export interface DatabaseHealth {
  status: HealthStatus;
  latency_ms: number | null;
  engine: string;
  connection_usable?: boolean;
  message: string;
  failure_details?: FailureDetails | null;
}

export interface RedisHealth {
  status: HealthStatus;
  latency_ms: number | null;
  endpoint: string;
  connected_clients?: number | null;
  message: string;
  failure_details?: FailureDetails | null;
}

export interface CeleryHealth {
  status: HealthStatus;
  mode: 'eager' | 'distributed' | string;
  workers_count: number;
  workers: string[];
  active_queues?: string[];
  message: string;
  failure_details?: FailureDetails | null;
}

export interface WebSocketsHealth {
  status: HealthStatus;
  backend: string;
  transport?: string;
  latency_ms: number | null;
  message: string;
  failure_details?: FailureDetails | null;
}

export interface StorageHealth {
  status: HealthStatus;
  backend: string;
  writable?: boolean;
  latency_ms: number | null;
  message: string;
  failure_details?: FailureDetails | null;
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

export interface HealthHistoryItem {
  checked_at: string;
  status: HealthStatus;
  duration_ms: number;
  services: {
    database: HealthStatus;
    redis: HealthStatus;
    celery: HealthStatus;
    websockets: HealthStatus;
    storage: HealthStatus;
    [key: string]: HealthStatus;
  };
}

export interface PlatformHealthResponse {
  status: HealthStatus;
  checked_at: string;
  duration_ms: number;
  environment: string;
  system: PlatformSystemInfo;
  services: PlatformServicesHealth;
  history?: HealthHistoryItem[];
}
