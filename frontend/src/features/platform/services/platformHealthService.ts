/**
 * Platform Health API Service.
 * Startup Capability 02 — Platform Health (Phase 02B).
 */

import { api } from '../../../api/client';
import type { PlatformHealthResponse } from '../types/platformHealth';

const HEALTH_URL = '/api/v1/platform/health/';

/**
 * Fetch comprehensive infrastructure health and diagnostic metrics.
 * Requires authenticated platform staff or superuser authority.
 */
export async function getPlatformHealth(): Promise<PlatformHealthResponse> {
  return api.get<PlatformHealthResponse>(HEALTH_URL);
}
