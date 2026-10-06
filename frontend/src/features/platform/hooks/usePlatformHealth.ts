/**
 * Custom hook for querying and monitoring platform health diagnostics.
 * Startup Capability 02 — Platform Health (Phase 02B).
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { getPlatformHealth } from '../services/platformHealthService';
import type { PlatformHealthResponse } from '../types/platformHealth';

interface UsePlatformHealthOptions {
  autoRefreshInterval?: number; // In milliseconds, default 30000 (30s)
  initialAutoRefresh?: boolean;
}

export function usePlatformHealth(options: UsePlatformHealthOptions = {}) {
  const { autoRefreshInterval = 30000, initialAutoRefresh = false } = options;

  const [data, setData] = useState<PlatformHealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFetched, setLastFetched] = useState<Date | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(initialAutoRefresh);

  const isMountedRef = useRef(true);

  const fetchHealth = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setIsRefreshing(true);
    }

    try {
      const response = await getPlatformHealth();
      if (isMountedRef.current) {
        setData(response);
        setError(null);
        setLastFetched(new Date());
      }
    } catch (err: unknown) {
      if (isMountedRef.current) {
        const errorMsg =
          err instanceof Error
            ? err.message
            : 'Failed to retrieve platform health diagnostics.';
        setError(errorMsg);
      }
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
        setIsRefreshing(false);
      }
    }
  }, []);

  // Initial fetch on mount using async promise callbacks (no synchronous setState in effect)
  useEffect(() => {
    isMountedRef.current = true;
    let active = true;

    getPlatformHealth()
      .then((response) => {
        if (active) {
          setData(response);
          setError(null);
          setLastFetched(new Date());
          setLoading(false);
          setIsRefreshing(false);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          const errorMsg =
            err instanceof Error
              ? err.message
              : 'Failed to retrieve platform health diagnostics.';
          setError(errorMsg);
          setLoading(false);
          setIsRefreshing(false);
        }
      });

    return () => {
      active = false;
      isMountedRef.current = false;
    };
  }, []);

  // Auto-refresh interval
  useEffect(() => {
    if (!autoRefresh) return;

    const timer = setInterval(() => {
      void fetchHealth(true);
    }, autoRefreshInterval);

    return () => clearInterval(timer);
  }, [autoRefresh, autoRefreshInterval, fetchHealth]);

  const toggleAutoRefresh = useCallback(() => {
    setAutoRefresh((prev) => !prev);
  }, []);

  return {
    data,
    loading,
    isRefreshing,
    error,
    lastFetched,
    refetch: () => fetchHealth(true),
    autoRefresh,
    setAutoRefresh,
    toggleAutoRefresh,
  };
}
