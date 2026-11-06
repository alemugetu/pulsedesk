/**
 * Centralized Axios API client for PulseDesk.
 * 
 * This provides a clean foundation for API communication.
 * Phase 13.3: Authentication/token lifecycle fully integrated.
 */

import axios, { type AxiosInstance, type AxiosRequestConfig, type AxiosResponse } from 'axios';
import { env } from '../config/env';
import { normalizeApiError } from './errors';
import {
  getAccessToken,
  getRefreshToken,
  setTokens,
  clearTokens,
} from '../features/auth/services/tokenService';

let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (error: unknown) => void;
}> = [];

function processQueue(error: unknown, token: string | null = null): void {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else if (token) {
      prom.resolve(token);
    }
  });
  failedQueue = [];
}

/**
 * Create and configure the Axios instance.
 */
function createApiClient(): AxiosInstance {
  const client = axios.create({
    baseURL: env.API_BASE_URL,
    timeout: 30000, // 30 second timeout
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    },
  });

  // Request interceptor - add authentication header
  client.interceptors.request.use(
    (config) => {
      const token = getAccessToken();
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      return config;
    },
    (error) => {
      return Promise.reject(error);
    }
  );

  // Response interceptor - silent token refresh and standardize error handling
  client.interceptors.response.use(
    (response: AxiosResponse) => response,
    async (error) => {
      const originalRequest = error.config;
      const status = error.response ? error.response.status : null;

      // Only attempt refresh for 401s on non-auth endpoints
      const isAuthUrl =
        originalRequest &&
        originalRequest.url &&
        (originalRequest.url.includes('/auth/login/') ||
          originalRequest.url.includes('/auth/token/refresh/') ||
          originalRequest.url.includes('/auth/register/'));

      if (status === 401 && originalRequest && !originalRequest._retry && !isAuthUrl) {
        const refreshTokenValue = getRefreshToken();
        if (refreshTokenValue) {
          if (isRefreshing) {
            return new Promise((resolve, reject) => {
              failedQueue.push({ resolve, reject });
            })
              .then((token) => {
                originalRequest.headers.Authorization = `Bearer ${token}`;
                return client(originalRequest);
              })
              .catch((err) => Promise.reject(normalizeApiError(err)));
          }

          originalRequest._retry = true;
          isRefreshing = true;

          try {
            // Raw axios post to avoid interceptor recursion
            const refreshRes = await axios.post(`${env.API_BASE_URL}/api/v1/auth/token/refresh/`, {
              refresh: refreshTokenValue,
            });
            const newTokens = refreshRes.data;
            setTokens(newTokens);
            processQueue(null, newTokens.access);
            originalRequest.headers.Authorization = `Bearer ${newTokens.access}`;
            return client(originalRequest);
          } catch (refreshErr) {
            processQueue(refreshErr, null);
            clearTokens();
            return Promise.reject(normalizeApiError(refreshErr));
          } finally {
            isRefreshing = false;
          }
        }
      }

      // Normalize all errors through our error handler
      const normalizedError = normalizeApiError(error);
      return Promise.reject(normalizedError);
    }
  );

  return client;
}

// Create singleton instance
const apiClient = createApiClient();

/**
 * HTTP request methods with built-in error normalization.
 */
export const api = {
  get: <T = unknown>(url: string, config?: AxiosRequestConfig): Promise<T> => {
    return apiClient.get<T>(url, config).then((response) => response.data);
  },

  post: <T = unknown>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> => {
    return apiClient.post<T>(url, data, config).then((response) => response.data);
  },

  put: <T = unknown>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> => {
    return apiClient.put<T>(url, data, config).then((response) => response.data);
  },

  patch: <T = unknown>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> => {
    return apiClient.patch<T>(url, data, config).then((response) => response.data);
  },

  delete: <T = unknown>(url: string, config?: AxiosRequestConfig): Promise<T> => {
    return apiClient.delete<T>(url, config).then((response) => response.data);
  },
};

/**
 * Access to the raw Axios instance for advanced use cases.
 * Use this sparingly - prefer the typed methods above.
 */
export { apiClient };

/**
 * Type-safe request wrapper for custom axios operations.
 */
export async function request<T = unknown>(config: AxiosRequestConfig): Promise<T> {
  const response = await apiClient.request<T>(config);
  return response.data;
}

/**
 * Set authentication token.
 * Phase 13.3: This is now integrated with the token service.
 */
export function setAuthToken(token: string | null): void {
  if (token) {
    apiClient.defaults.headers.common['Authorization'] = `Bearer ${token}`;
  } else {
    delete apiClient.defaults.headers.common['Authorization'];
  }
}

/**
 * Clear authentication token.
 * Phase 13.3: This is now integrated with the token service.
 */
export function clearAuthToken(): void {
  delete apiClient.defaults.headers.common['Authorization'];
}

/**
 * Update base URL dynamically (useful for testing or multi-tenancy).
 */
export function setBaseURL(url: string): void {
  apiClient.defaults.baseURL = url;
}

/**
 * Get current base URL.
 */
export function getBaseURL(): string {
  return apiClient.defaults.baseURL as string;
}
