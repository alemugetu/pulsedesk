/**
 * Tenant Billing & Payment API Client.
 * Startup Capability 04 — Phase 04A.
 */

import { api } from '../../../api/client';
import type {
  InitiatePaymentPayload,
  Invoice,
  PaymentMethodConfig,
  PaymentTransaction,
  PaymentTransactionDetail,
} from '../types/billing.types';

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
