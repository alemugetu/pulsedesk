/**
 * Platform Administration Billing API Client.
 * Startup Capability 04 — Phase 04A.
 */

import { api, apiClient } from '../../../api/client';
import type {
  PaymentMethodConfig,
  PaymentTransactionDetail,
  PlatformPaymentTransaction,
} from '../types/billing.types';

export interface PlatformBillingParams {
  organization_id?: string;
  status?: string;
  payment_method?: string;
  search?: string;
}

/**
 * List cross-tenant platform billing transactions.
 * GET /api/v1/platform/billing/transactions/
 */
export async function getPlatformTransactions(
  params?: PlatformBillingParams
): Promise<PlatformPaymentTransaction[]> {
  const query = new URLSearchParams();
  if (params?.organization_id) query.append('organization_id', params.organization_id);
  if (params?.status) query.append('status', params.status);
  if (params?.payment_method) query.append('payment_method', params.payment_method);
  if (params?.search) query.append('search', params.search);

  const queryString = query.toString();
  const url = `/api/v1/platform/billing/transactions/${
    queryString ? `?${queryString}` : ''
  }`;
  return api.get<PlatformPaymentTransaction[]>(url);
}

/**
 * Get platform transaction detail by ID.
 * GET /api/v1/platform/billing/transactions/<id>/
 */
export async function getPlatformTransactionDetail(
  transactionId: string
): Promise<PaymentTransactionDetail> {
  return api.get<PaymentTransactionDetail>(
    `/api/v1/platform/billing/transactions/${transactionId}/`
  );
}

/**
 * List all configured payment methods (active and inactive) for platform admin.
 * GET /api/v1/platform/billing/payment-methods/
 */
export async function getPlatformPaymentMethods(): Promise<PaymentMethodConfig[]> {
  return api.get<PaymentMethodConfig[]>('/api/v1/platform/billing/payment-methods/');
}

/**
 * Create a new bank account or payment gateway configuration.
 * POST /api/v1/platform/billing/payment-methods/
 */
export async function createPlatformPaymentMethod(
  payload: Partial<PaymentMethodConfig>
): Promise<PaymentMethodConfig> {
  return api.post<PaymentMethodConfig>(
    '/api/v1/platform/billing/payment-methods/',
    payload
  );
}

/**
 * Update payment method details or toggle active state dynamically.
 * PATCH /api/v1/platform/billing/payment-methods/<id>/
 */
export async function updatePlatformPaymentMethod(
  configId: string,
  payload: Partial<PaymentMethodConfig>
): Promise<PaymentMethodConfig> {
  return api.patch<PaymentMethodConfig>(
    `/api/v1/platform/billing/payment-methods/${configId}/`,
    payload
  );
}

/**
 * Approve a pending payment transaction and activate subscription.
 * POST /api/v1/platform/billing/transactions/<id>/approve/
 */
export async function approvePlatformTransaction(
  transactionId: string,
  payload?: { notes?: string }
): Promise<PaymentTransactionDetail> {
  return api.post<PaymentTransactionDetail>(
    `/api/v1/platform/billing/transactions/${transactionId}/approve/`,
    payload || {}
  );
}

/**
 * Reject a pending payment transaction.
 * POST /api/v1/platform/billing/transactions/<id>/reject/
 */
export async function rejectPlatformTransaction(
  transactionId: string,
  payload: { rejection_reason: string; notes?: string }
): Promise<PaymentTransactionDetail> {
  return api.post<PaymentTransactionDetail>(
    `/api/v1/platform/billing/transactions/${transactionId}/reject/`,
    payload
  );
}

/**
 * Get revenue settlement reconciliation summary.
 * GET /api/v1/platform/billing/reconciliation/
 */
export async function getPlatformReconciliationSummary(
  organizationId?: string
): Promise<import('../types/billing.types').PaymentReconciliationSummary> {
  const url = organizationId
    ? `/api/v1/platform/billing/reconciliation/?organization_id=${organizationId}`
    : '/api/v1/platform/billing/reconciliation/';
  return api.get<import('../types/billing.types').PaymentReconciliationSummary>(url);
}

/**
 * Platform receipt stream URL.
 * GET /api/v1/platform/billing/transactions/<id>/receipt/
 */
export function getPlatformReceiptDownloadUrl(transactionId: string): string {
  return `/api/v1/platform/billing/transactions/${transactionId}/receipt/`;
}

/**
 * Stream and download transaction receipt slip for platform administration.
 * Uses authenticated apiClient to securely stream binary file with JWT Bearer auth.
 */
export async function downloadPlatformReceipt(
  transactionId: string,
  filename?: string
): Promise<void> {
  const url = getPlatformReceiptDownloadUrl(transactionId);
  const response = await apiClient.get(url, {
    responseType: 'blob',
  });
  const mimeType =
    (response.headers?.['content-type'] as string) ||
    (response.data as Blob).type ||
    'application/octet-stream';
  const blob = new Blob([response.data as BlobPart], { type: mimeType });
  const objectUrl = window.URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = objectUrl;
    const safeName = (filename || `receipt-${transactionId}`).replace(/["\\]/g, '');
    link.setAttribute('download', safeName);
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    setTimeout(() => {
      window.URL.revokeObjectURL(objectUrl);
    }, 2000);
  }
}

/**
 * Fetch platform receipt as an object URL for in-app viewing or opening in a new tab.
 * The caller is responsible for invoking the returned `revoke` callback or letting cleanup run.
 */
export async function getPlatformReceiptBlob(
  transactionId: string
): Promise<{ objectUrl: string; mimeType: string; revoke: () => void }> {
  const url = getPlatformReceiptDownloadUrl(transactionId);
  const response = await apiClient.get(url, {
    responseType: 'blob',
  });
  const mimeType =
    (response.headers?.['content-type'] as string) ||
    (response.data as Blob).type ||
    'application/octet-stream';
  const blob = new Blob([response.data as BlobPart], { type: mimeType });
  const objectUrl = window.URL.createObjectURL(blob);
  return {
    objectUrl,
    mimeType,
    revoke: () => {
      window.URL.revokeObjectURL(objectUrl);
    },
  };
}

export interface ReconciliationSyncPayload {
  older_than_minutes?: number;
  max_records?: number;
  auto_expire_hours?: number;
}

export interface ReconciliationSyncResponse {
  checked: number;
  settled: number;
  failed: number;
  expired: number;
  still_pending: number;
  settled_tx_refs: string[];
  errors: Array<{ tx_ref: string; error: string }>;
  timestamp: string;
}

/**
 * Execute on-demand payment gateway reconciliation sweep.
 * POST /api/v1/platform/billing/reconciliation/sync/
 */
export async function reconcilePlatformTransactions(
  payload?: ReconciliationSyncPayload
): Promise<ReconciliationSyncResponse> {
  return api.post<ReconciliationSyncResponse>(
    '/api/v1/platform/billing/reconciliation/sync/',
    payload || {}
  );
}

