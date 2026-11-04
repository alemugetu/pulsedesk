/**
 * React Query hooks for Tenant Billing and Platform Billing administration.
 * Startup Capability 04 — Phase 04A.
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as orgContextModule from '../../organizations/context/organizationContextDef';
import {
  type BillingHistoryParams,
  getAvailablePlans,
  getBillingHistory,
  getInvoices,
  getPaymentMethods,
  getPaymentTransactionDetail,
  initiateManualPayment,
  initiatePayment,
  initializeChapaPayment,
  uploadPaymentReceipt,
  verifyChapaPayment,
} from '../api/billingApi';
import {
  type PlatformBillingParams,
  approvePlatformTransaction,
  createPlatformPaymentMethod,
  getPlatformPaymentMethods,
  getPlatformReconciliationSummary,
  getPlatformTransactionDetail,
  getPlatformTransactions,
  reconcilePlatformTransactions,
  rejectPlatformTransaction,
  updatePlatformPaymentMethod,
  type ReconciliationSyncPayload,
} from '../api/platformBillingApi';
import type {
  ChapaInitializePayload,
  InitiatePaymentPayload,
  ManualPaymentInitiatePayload,
  PaymentApprovePayload,
  PaymentMethodConfig,
  PaymentRejectPayload,
  ReceiptUploadPayload,
} from '../types/billing.types';

export const billingKeys = {
  all: ['billing'] as const,
  history: (orgId: string, params?: BillingHistoryParams) =>
    [...billingKeys.all, 'history', orgId, params] as const,
  transaction: (orgId: string, txId: string) =>
    [...billingKeys.all, 'transaction', orgId, txId] as const,
  paymentMethods: (orgId: string) =>
    [...billingKeys.all, 'payment-methods', orgId] as const,
  invoices: (orgId: string) =>
    [...billingKeys.all, 'invoices', orgId] as const,
  plans: (orgId: string) =>
    [...billingKeys.all, 'plans', orgId] as const,
  platformTransactions: (params?: PlatformBillingParams) =>
    [...billingKeys.all, 'platform-transactions', params] as const,
  platformTransaction: (txId: string) =>
    [...billingKeys.all, 'platform-transaction', txId] as const,
  platformMethods: () =>
    [...billingKeys.all, 'platform-methods'] as const,
  reconciliation: (orgId?: string) =>
    [...billingKeys.all, 'reconciliation', orgId] as const,
};

function useResolvedOrgId(explicitOrgId?: string): string | undefined {
  const optionalContext = orgContextModule.useOptionalOrganizationContext?.();
  return explicitOrgId || optionalContext?.currentOrganization?.id;
}

/**
 * Tenant hook for querying organization billing history.
 */
export function useBillingHistory(
  explicitOrgId?: string,
  params?: BillingHistoryParams
) {
  const orgId = useResolvedOrgId(explicitOrgId);

  return useQuery({
    queryKey: orgId ? billingKeys.history(orgId, params) : ['billing', 'history', 'none'],
    queryFn: () => {
      if (!orgId) throw new Error('No organization ID provided');
      return getBillingHistory(orgId, params);
    },
    enabled: Boolean(orgId),
    staleTime: 30 * 1000,
  });
}

/**
 * Tenant hook for querying single transaction details.
 */
export function usePaymentTransactionDetail(
  txId: string,
  explicitOrgId?: string
) {
  const orgId = useResolvedOrgId(explicitOrgId);

  return useQuery({
    queryKey: orgId && txId ? billingKeys.transaction(orgId, txId) : ['billing', 'transaction', 'none'],
    queryFn: () => {
      if (!orgId) throw new Error('No organization ID provided');
      return getPaymentTransactionDetail(orgId, txId);
    },
    enabled: Boolean(orgId && txId),
    staleTime: 30 * 1000,
  });
}

/**
 * Tenant hook for available checkout payment methods (active Ethiopian banks & gateways).
 */
export function usePaymentMethods(explicitOrgId?: string) {
  const orgId = useResolvedOrgId(explicitOrgId);

  return useQuery({
    queryKey: orgId ? billingKeys.paymentMethods(orgId) : ['billing', 'payment-methods', 'none'],
    queryFn: () => {
      if (!orgId) throw new Error('No organization ID provided');
      return getPaymentMethods(orgId);
    },
    enabled: Boolean(orgId),
    staleTime: 60 * 1000,
  });
}

/**
 * Tenant hook for querying invoices and formal receipts.
 */
export function useInvoices(explicitOrgId?: string) {
  const orgId = useResolvedOrgId(explicitOrgId);

  return useQuery({
    queryKey: orgId ? billingKeys.invoices(orgId) : ['billing', 'invoices', 'none'],
    queryFn: () => {
      if (!orgId) throw new Error('No organization ID provided');
      return getInvoices(orgId);
    },
    enabled: Boolean(orgId),
    staleTime: 60 * 1000,
  });
}

/**
 * Tenant hook for querying available subscription plans for checkout and upgrade.
 */
export function useAvailablePlans(explicitOrgId?: string) {
  const orgId = useResolvedOrgId(explicitOrgId);

  return useQuery({
    queryKey: orgId ? billingKeys.plans(orgId) : ['billing', 'plans', 'none'],
    queryFn: () => {
      if (!orgId) throw new Error('No organization ID provided');
      return getAvailablePlans(orgId);
    },
    enabled: Boolean(orgId),
    staleTime: 60 * 1000,
  });
}

/**
 * Tenant mutation to initiate checkout payment transaction.
 */
export function useInitiatePayment(explicitOrgId?: string) {
  const queryClient = useQueryClient();
  const orgId = useResolvedOrgId(explicitOrgId);

  return useMutation({
    mutationFn: (payload: InitiatePaymentPayload) => {
      if (!orgId) throw new Error('No organization ID provided');
      return initiatePayment(orgId, payload);
    },
    onSuccess: () => {
      if (orgId) {
        queryClient.invalidateQueries({ queryKey: ['billing', 'history', orgId] });
      }
    },
  });
}

/**
 * Tenant mutation to initiate Chapa online checkout.
 */
export function useInitializeChapaPayment(explicitOrgId?: string) {
  const queryClient = useQueryClient();
  const orgId = useResolvedOrgId(explicitOrgId);

  return useMutation({
    mutationFn: (payload: ChapaInitializePayload) => {
      if (!orgId) throw new Error('No organization ID provided');
      return initializeChapaPayment(orgId, payload);
    },
    onSuccess: () => {
      if (orgId) {
        queryClient.invalidateQueries({ queryKey: ['billing', 'history', orgId] });
      }
    },
  });
}

/**
 * Tenant mutation to verify Chapa transaction server-side.
 */
export function useVerifyChapaPayment(explicitOrgId?: string) {
  const queryClient = useQueryClient();
  const orgId = useResolvedOrgId(explicitOrgId);

  return useMutation({
    mutationFn: (txRef: string) => {
      if (!orgId) throw new Error('No organization ID provided');
      return verifyChapaPayment(orgId, txRef);
    },
    onSuccess: () => {
      if (orgId) {
        queryClient.invalidateQueries({ queryKey: ['billing', 'history', orgId] });
        queryClient.invalidateQueries({ queryKey: ['tenant-subscription', orgId] });
        queryClient.invalidateQueries({ queryKey: ['organizations', orgId] });
      }
    },
  });
}

/**
 * Tenant mutation to initiate manual bank transfer or Telebirr payment with receipt slip.
 */
export function useInitiateManualPayment(explicitOrgId?: string) {
  const queryClient = useQueryClient();
  const orgId = useResolvedOrgId(explicitOrgId);

  return useMutation({
    mutationFn: (payload: ManualPaymentInitiatePayload) => {
      if (!orgId) throw new Error('No organization ID provided');
      return initiateManualPayment(orgId, payload);
    },
    onSuccess: () => {
      if (orgId) {
        queryClient.invalidateQueries({ queryKey: ['billing', 'history', orgId] });
      }
    },
  });
}

/**
 * Tenant mutation to attach or update receipt slip for a pending payment transaction.
 */
export function useUploadPaymentReceipt(explicitOrgId?: string) {
  const queryClient = useQueryClient();
  const orgId = useResolvedOrgId(explicitOrgId);

  return useMutation({
    mutationFn: ({
      transactionId,
      payload,
    }: {
      transactionId: string;
      payload: ReceiptUploadPayload;
    }) => {
      if (!orgId) throw new Error('No organization ID provided');
      return uploadPaymentReceipt(orgId, transactionId, payload);
    },
    onSuccess: (_data, variables) => {
      if (orgId) {
        queryClient.invalidateQueries({ queryKey: ['billing', 'history', orgId] });
        queryClient.invalidateQueries({
          queryKey: ['billing', 'transaction', orgId, variables.transactionId],
        });
      }
    },
  });
}

/**
 * Platform staff hook to query cross-tenant billing transactions.
 */
export function usePlatformTransactions(params?: PlatformBillingParams) {
  return useQuery({
    queryKey: billingKeys.platformTransactions(params),
    queryFn: () => getPlatformTransactions(params),
    staleTime: 30 * 1000,
  });
}

/**
 * Platform staff hook to query single transaction.
 */
export function usePlatformTransactionDetail(txId: string) {
  return useQuery({
    queryKey: billingKeys.platformTransaction(txId),
    queryFn: () => getPlatformTransactionDetail(txId),
    enabled: Boolean(txId),
    staleTime: 30 * 1000,
  });
}

/**
 * Platform staff hook to query all payment method configs.
 */
export function usePlatformPaymentMethods() {
  return useQuery({
    queryKey: billingKeys.platformMethods(),
    queryFn: () => getPlatformPaymentMethods(),
    staleTime: 60 * 1000,
  });
}

/**
 * Platform staff mutation to update or toggle a payment method.
 */
export function useUpdatePlatformPaymentMethod() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      configId,
      data,
    }: {
      configId: string;
      data: Partial<PaymentMethodConfig>;
    }) => updatePlatformPaymentMethod(configId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: billingKeys.platformMethods() });
      queryClient.invalidateQueries({ queryKey: ['billing', 'payment-methods'] });
    },
  });
}

/**
 * Platform staff mutation to create a new payment method.
 */
export function useCreatePlatformPaymentMethod() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: Partial<PaymentMethodConfig>) =>
      createPlatformPaymentMethod(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: billingKeys.platformMethods() });
    },
  });
}

/**
 * Platform staff mutation to approve a pending payment transaction.
 */
export function useApprovePaymentTransaction() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      transactionId,
      payload,
    }: {
      transactionId: string;
      payload?: PaymentApprovePayload;
    }) => approvePlatformTransaction(transactionId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: billingKeys.all });
      queryClient.invalidateQueries({ queryKey: ['tenant-subscription'] });
    },
  });
}

/**
 * Platform staff mutation to reject a pending payment transaction.
 */
export function useRejectPaymentTransaction() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      transactionId,
      payload,
    }: {
      transactionId: string;
      payload: PaymentRejectPayload;
    }) => rejectPlatformTransaction(transactionId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: billingKeys.all });
    },
  });
}

/**
 * Platform staff hook to fetch reconciliation summary metrics.
 */
export function usePlatformReconciliationSummary(organizationId?: string) {
  return useQuery({
    queryKey: billingKeys.reconciliation(organizationId),
    queryFn: () => getPlatformReconciliationSummary(organizationId),
    staleTime: 30 * 1000,
  });
}

/**
 * Platform staff mutation to trigger an on-demand gateway reconciliation sweep.
 */
export function usePlatformReconcileSync() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload?: ReconciliationSyncPayload) =>
      reconcilePlatformTransactions(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: billingKeys.all });
      queryClient.invalidateQueries({ queryKey: ['tenant-subscription'] });
    },
  });
}

