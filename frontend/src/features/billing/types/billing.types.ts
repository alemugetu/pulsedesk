/**
 * Types and interfaces for Billing & Payment Operations.
 * Startup Capability 04 — Billing & Payment Operations (Phase 04A).
 */

export type PaymentMethodType = 'CHAPA' | 'TELEBIRR' | 'BANK_TRANSFER';

export type PaymentTransactionStatus =
  | 'PENDING'
  | 'PROCESSING'
  | 'SUCCESSFUL'
  | 'FAILED'
  | 'REJECTED'
  | 'CANCELLED';

export type PaymentType =
  | 'SUBSCRIPTION_NEW'
  | 'SUBSCRIPTION_RENEWAL'
  | 'SUBSCRIPTION_UPGRADE';

export type InvoiceStatus = 'PAID' | 'UNPAID' | 'VOID';

export interface PaymentMethodConfig {
  id: string;
  code: string;
  name: string;
  method_type: PaymentMethodType;
  method_type_display: string;
  account_name: string;
  account_number: string;
  instructions: string;
  is_active: boolean;
  display_order: number;
  metadata: Record<string, unknown>;
  created_at?: string;
  updated_at?: string;
}

export interface PaymentTransaction {
  id: string;
  tx_ref: string;
  plan_name: string;
  plan_code: string;
  billing_cycle: 'MONTHLY' | 'YEARLY';
  payment_type: PaymentType;
  payment_method_type: PaymentMethodType;
  payment_method_name: string;
  amount: string | number;
  currency: string;
  status: PaymentTransactionStatus;
  status_display: string;
  bank_reference?: string;
  receipt_url?: string | null;
  receipt_original_name?: string;
  receipt_uploaded_at?: string | null;
  paid_at: string | null;
  created_at: string;
  invoice_number: string | null;
}

export interface PaymentTransactionDetail extends PaymentTransaction {
  idempotency_key?: string | null;
  organization?: string;
  organization_name?: string;
  organization_slug?: string;
  gateway_reference: string;
  failure_reason: string;
  notes: string;
  receipt_content_type?: string;
  receipt_size?: number | null;
  initiated_by_name: string | null;
  verified_by_name: string | null;
  verified_at: string | null;
  metadata: Record<string, unknown>;
  invoice?: Invoice | null;
  updated_at?: string;
}

export interface Invoice {
  id: string;
  invoice_number: string;
  tx_ref: string;
  amount: string | number;
  currency: string;
  status: InvoiceStatus;
  billing_cycle: 'MONTHLY' | 'YEARLY';
  plan_name: string;
  period_start: string | null;
  period_end: string | null;
  issued_at: string;
  paid_at: string | null;
  pdf_url: string;
  metadata?: Record<string, unknown>;
}

export interface InitiatePaymentPayload {
  plan_id: string;
  billing_cycle: 'MONTHLY' | 'YEARLY';
  payment_method_type: PaymentMethodType;
  payment_method_config_id?: string | null;
  idempotency_key?: string;
}

export interface PlatformPaymentTransaction extends PaymentTransaction {
  organization_id: string;
  organization_name: string;
  organization_slug: string;
  gateway_reference: string;
}

export interface ChapaInitializePayload {
  plan_id: string;
  billing_cycle: 'MONTHLY' | 'YEARLY';
  idempotency_key?: string;
  return_url?: string;
}

export interface ChapaInitializeResponse {
  checkout_url: string;
  tx_ref: string;
  transaction: PaymentTransactionDetail;
}

export interface ChapaVerifyPayload {
  tx_ref: string;
}

export interface ManualPaymentInitiatePayload {
  plan_id: string;
  billing_cycle: 'MONTHLY' | 'YEARLY';
  payment_method_config_id: string;
  bank_reference?: string;
  notes?: string;
  idempotency_key?: string;
  receipt_file?: File | null;
}

export interface ReceiptUploadPayload {
  receipt_file: File;
  bank_reference?: string;
  notes?: string;
}

export interface PaymentChannelSummary {
  method_type: string;
  count: number;
  revenue: number;
}

export interface PaymentReconciliationSummary {
  total_revenue: number;
  currency: string;
  total_transactions: number;
  pending_count: number;
  successful_count: number;
  rejected_count: number;
  failed_count: number;
  cancelled_count: number;
  channels: PaymentChannelSummary[];
}

export interface PaymentApprovePayload {
  notes?: string;
}

export interface PaymentRejectPayload {
  rejection_reason: string;
  notes?: string;
}

