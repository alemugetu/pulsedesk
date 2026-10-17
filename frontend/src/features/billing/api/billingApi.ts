/**
 * Tenant Billing & Payment API Client.
 * Startup Capability 04 — Phase 04A.
 */

import { api, apiClient } from '../../../api/client';
import type {
  ChapaInitializePayload,
  ChapaInitializeResponse,
  InitiatePaymentPayload,
  Invoice,
  ManualPaymentInitiatePayload,
  PaymentMethodConfig,
  PaymentTransaction,
  PaymentTransactionDetail,
  ReceiptUploadPayload,
} from '../types/billing.types';
import type { TenantPlanInfo } from '../../subscriptions/types/tenantSubscription';

export interface BillingHistoryParams {
  status?: string;
  payment_method?: string;
  search?: string;
}

/**
 * List payment transaction history for a tenant organization.
 * GET /api/v1/organizations/<organization_id>/billing/history/
 */
export async function getBillingHistory(
  organizationId: string,
  params?: BillingHistoryParams
): Promise<PaymentTransaction[]> {
  const query = new URLSearchParams();
  if (params?.status) query.append('status', params.status);
  if (params?.payment_method) query.append('payment_method', params.payment_method);
  if (params?.search) query.append('search', params.search);

  const queryString = query.toString();
  const url = `/api/v1/organizations/${organizationId}/billing/history/${
    queryString ? `?${queryString}` : ''
  }`;
  return api.get<PaymentTransaction[]>(url);
}

/**
 * Get detailed payment transaction by ID or reference.
 * GET /api/v1/organizations/<organization_id>/billing/transactions/<tx_id>/
 */
export async function getPaymentTransactionDetail(
  organizationId: string,
  transactionId: string
): Promise<PaymentTransactionDetail> {
  return api.get<PaymentTransactionDetail>(
    `/api/v1/organizations/${organizationId}/billing/transactions/${transactionId}/`
  );
}

/**
 * List available platform payment methods (active banks & gateways) for checkout.
 * GET /api/v1/organizations/<organization_id>/billing/payment-methods/
 */
export async function getPaymentMethods(
  organizationId: string
): Promise<PaymentMethodConfig[]> {
  return api.get<PaymentMethodConfig[]>(
    `/api/v1/organizations/${organizationId}/billing/payment-methods/`
  );
}

/**
 * Initiate a subscription payment checkout attempt.
 * POST /api/v1/organizations/<organization_id>/billing/initiate/
 */
export async function initiatePayment(
  organizationId: string,
  payload: InitiatePaymentPayload
): Promise<PaymentTransactionDetail> {
  return api.post<PaymentTransactionDetail>(
    `/api/v1/organizations/${organizationId}/billing/initiate/`,
    payload
  );
}

/**
 * List formal invoices and receipts.
 * GET /api/v1/organizations/<organization_id>/billing/invoices/
 */
export async function getInvoices(
  organizationId: string
): Promise<Invoice[]> {
  return api.get<Invoice[]>(
    `/api/v1/organizations/${organizationId}/billing/invoices/`
  );
}

/**
 * Get invoice detail.
 * GET /api/v1/organizations/<organization_id>/billing/invoices/<invoice_id>/
 */
export async function getInvoiceDetail(
  organizationId: string,
  invoiceId: string
): Promise<Invoice> {
  return api.get<Invoice>(
    `/api/v1/organizations/${organizationId}/billing/invoices/${invoiceId}/`
  );
}

/**
 * Initialize Chapa online checkout and retrieve hosted payment URL.
 * POST /api/v1/organizations/<organization_id>/billing/chapa/initialize/
 */
export async function initializeChapaPayment(
  organizationId: string,
  payload: ChapaInitializePayload
): Promise<ChapaInitializeResponse> {
  return api.post<ChapaInitializeResponse>(
    `/api/v1/organizations/${organizationId}/billing/chapa/initialize/`,
    payload
  );
}

/**
 * Verify Chapa payment transaction server-side and activate subscription.
 * POST /api/v1/organizations/<organization_id>/billing/chapa/verify/
 */
export async function verifyChapaPayment(
  organizationId: string,
  txRef: string
): Promise<PaymentTransactionDetail> {
  return api.post<PaymentTransactionDetail>(
    `/api/v1/organizations/${organizationId}/billing/chapa/verify/`,
    { tx_ref: txRef }
  );
}

/**
 * Initiate a manual payment (Ethiopian bank transfer or Telebirr) with optional receipt slip.
 * POST /api/v1/organizations/<organization_id>/billing/manual/initiate/
 */
export async function initiateManualPayment(
  organizationId: string,
  payload: ManualPaymentInitiatePayload
): Promise<PaymentTransactionDetail> {
  const formData = new FormData();
  formData.append('plan_id', payload.plan_id);
  formData.append('billing_cycle', payload.billing_cycle);
  formData.append('payment_method_config_id', payload.payment_method_config_id);
  if (payload.bank_reference) formData.append('bank_reference', payload.bank_reference);
  if (payload.notes) formData.append('notes', payload.notes);
  if (payload.idempotency_key) formData.append('idempotency_key', payload.idempotency_key);
  if (payload.receipt_file) formData.append('receipt_file', payload.receipt_file);

  return api.post<PaymentTransactionDetail>(
    `/api/v1/organizations/${organizationId}/billing/manual/initiate/`,
    formData,
    {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    }
  );
}

/**
 * Upload or update proof-of-payment receipt slip for a pending payment transaction.
 * POST /api/v1/organizations/<organization_id>/billing/transactions/<tx_id>/receipt/
 */
export async function uploadPaymentReceipt(
  organizationId: string,
  transactionId: string,
  payload: ReceiptUploadPayload
): Promise<PaymentTransactionDetail> {
  const formData = new FormData();
  formData.append('receipt_file', payload.receipt_file);
  if (payload.bank_reference) formData.append('bank_reference', payload.bank_reference);
  if (payload.notes) formData.append('notes', payload.notes);

  return api.post<PaymentTransactionDetail>(
    `/api/v1/organizations/${organizationId}/billing/transactions/${transactionId}/receipt/`,
    formData,
    {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    }
  );
}

/**
 * Get the relative URL to stream/download an attached transaction receipt slip.
 * GET /api/v1/organizations/<organization_id>/billing/transactions/<tx_id>/receipt/
 */
export function getReceiptDownloadUrl(
  organizationId: string,
  transactionId: string
): string {
  return `/api/v1/organizations/${organizationId}/billing/transactions/${transactionId}/receipt/`;
}

/**
 * Stream and download transaction receipt slip for tenant organization.
 * Uses authenticated apiClient to securely stream binary file with JWT Bearer auth.
 */
export async function downloadTenantReceipt(
  organizationId: string,
  transactionId: string,
  filename?: string
): Promise<void> {
  const url = getReceiptDownloadUrl(organizationId, transactionId);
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
 * Fetch tenant receipt as an object URL for in-app viewing or opening in a new tab.
 */
export async function getTenantReceiptBlob(
  organizationId: string,
  transactionId: string
): Promise<{ objectUrl: string; mimeType: string; revoke: () => void }> {
  const url = getReceiptDownloadUrl(organizationId, transactionId);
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


/**
 * List active commercial subscription plans available for tenant checkout and upgrade.
 * GET /api/v1/organizations/<organization_id>/billing/plans/
 */
export async function getAvailablePlans(
  organizationId: string
): Promise<TenantPlanInfo[]> {
  return api.get<TenantPlanInfo[]>(
    `/api/v1/organizations/${organizationId}/billing/plans/`
  );
}
