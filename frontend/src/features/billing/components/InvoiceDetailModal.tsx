/**
 * Formal Invoice & Tax Receipt Modal.
 * Startup Capability 04 — Billing & Payment Operations (Phase 04A/04D).
 */

import {
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Printer,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import type { Invoice, PaymentTransaction } from '../types/billing.types';

interface InvoiceDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoice?: Invoice | null;
  transaction?: PaymentTransaction | null;
  organizationName?: string;
  onDownloadReceiptSlip?: () => void;
}

export function InvoiceDetailModal({
  isOpen,
  onClose,
  invoice,
  transaction,
  organizationName = 'Tenant Organization',
  onDownloadReceiptSlip,
}: InvoiceDetailModalProps) {
  if (!isOpen) return null;

  const invoiceNumber =
    invoice?.invoice_number || transaction?.invoice_number || 'INV-PREVIEW';
  const txRef = invoice?.tx_ref || transaction?.tx_ref || '—';
  const planName = invoice?.plan_name || transaction?.plan_name || 'Commercial Plan';
  const billingCycle =
    invoice?.billing_cycle || transaction?.billing_cycle || 'MONTHLY';
  const amount = Number(invoice?.amount || transaction?.amount || 0);
  const currency = invoice?.currency || transaction?.currency || 'ETB';
  const status = invoice?.status || (transaction?.status === 'SUCCESSFUL' ? 'PAID' : 'UNPAID');
  const issuedDate = invoice?.issued_at
    ? new Date(invoice.issued_at).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : new Date().toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
  const paidDate = invoice?.paid_at || transaction?.paid_at
    ? new Date((invoice?.paid_at || transaction?.paid_at) as string).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : null;

  const periodStart = invoice?.period_start
    ? new Date(invoice.period_start).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : issuedDate;

  const periodEnd = invoice?.period_end
    ? new Date(invoice.period_end).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : billingCycle === 'YEARLY'
    ? '1 Year Term'
    : '30 Days Term';

  const paymentChannel =
    transaction?.payment_method_name ||
    transaction?.payment_method_type ||
    'Online Payment Gateway';

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-in fade-in duration-200 print:p-0 print:bg-white print:static"
      role="dialog"
      aria-labelledby="invoice-modal-title"
    >
      <div className="w-full max-w-2xl bg-card border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] print:max-h-none print:border-none print:shadow-none print:w-full">
        {/* Modal Controls Bar (hidden during print) */}
        <div className="flex items-center justify-between p-4 border-b border-border bg-muted/30 print:hidden">
          <div className="flex items-center space-x-2 text-sm font-semibold text-foreground">
            <FileText className="w-4 h-4 text-primary" />
            <span>Official Invoice & Payment Receipt</span>
          </div>
          <div className="flex items-center space-x-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handlePrint}
              className="gap-1.5 text-xs h-8"
              title="Print or Save as PDF"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF</span>
            </Button>
            {transaction?.receipt_url && onDownloadReceiptSlip && (
              <Button
                variant="outline"
                size="sm"
                onClick={onDownloadReceiptSlip}
                className="gap-1.5 text-xs h-8"
                title="Download bank deposit slip"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Receipt Slip</span>
              </Button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
              aria-label="Close invoice"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Formal Printable Document Content */}
        <div className="p-8 space-y-6 overflow-y-auto text-foreground print:p-8">
          {/* Header & Status */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-6 border-b border-border/80">
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <div className="w-8 h-8 rounded-lg bg-primary text-primary-foreground flex items-center justify-center font-black text-sm">
                  PD
                </div>
                <span className="text-xl font-black tracking-tight text-foreground">
                  PulseDesk
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                PulseDesk Technologies PLC
              </p>
              <p className="text-xs text-muted-foreground">
                Bole Sub-City, Addis Ababa, Ethiopia
              </p>
              <p className="text-[11px] text-muted-foreground">
                support@pulsedesk.com • https://pulsedesk.io
              </p>
            </div>

            <div className="text-left sm:text-right space-y-1">
              <h2
                id="invoice-modal-title"
                className="text-2xl font-black tracking-tight font-mono text-foreground"
              >
                {invoiceNumber}
              </h2>
              <div className="flex sm:justify-end items-center gap-2">
                {status === 'PAID' ? (
                  <Badge variant="success" className="text-xs font-bold gap-1 px-2.5 py-0.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    PAID
                  </Badge>
                ) : (
                  <Badge variant="warning" className="text-xs font-bold gap-1 px-2.5 py-0.5">
                    <Clock className="w-3.5 h-3.5" />
                    UNPAID
                  </Badge>
                )}
              </div>
              <div className="text-xs text-muted-foreground">
                Issue Date: <span className="font-semibold text-foreground">{issuedDate}</span>
              </div>
              {paidDate && (
                <div className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                  Settled on: {paidDate}
                </div>
              )}
            </div>
          </div>

          {/* Billed To & Payment Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 p-4 rounded-xl bg-muted/20 border border-border/70 text-xs">
            <div className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Billed To
              </div>
              <div className="text-sm font-bold text-foreground">
                {organizationName}
              </div>
              <div className="text-muted-foreground">
                Subscription Customer Account
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Payment Information
              </div>
              <div>
                <span className="text-muted-foreground">Channel: </span>
                <span className="font-semibold text-foreground">{paymentChannel}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Platform Ref: </span>
                <span className="font-mono text-foreground">{txRef}</span>
              </div>
              {Boolean(transaction?.bank_reference) && (
                <div>
                  <span className="text-muted-foreground">Bank/Slip Ref: </span>
                  <span className="font-mono font-medium text-foreground">
                    {transaction?.bank_reference}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Line Items Table */}
          <div className="border border-border/80 rounded-xl overflow-hidden shadow-2xs">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-muted/40 border-b border-border font-semibold text-muted-foreground">
                <tr>
                  <th className="py-3 px-4">Item & Description</th>
                  <th className="py-3 px-4">Billing Cycle</th>
                  <th className="py-3 px-4">Service Term</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                <tr>
                  <td className="py-4 px-4">
                    <div className="font-bold text-sm text-foreground">
                      PulseDesk {planName}
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">
                      Commercial incident response platform subscription
                    </div>
                  </td>
                  <td className="py-4 px-4 font-medium uppercase tracking-wider text-muted-foreground">
                    {billingCycle}
                  </td>
                  <td className="py-4 px-4 text-muted-foreground">
                    {periodStart} – {periodEnd}
                  </td>
                  <td className="py-4 px-4 text-right font-bold text-sm text-foreground">
                    {amount.toLocaleString()} {currency}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Financial Calculation Summary */}
          <div className="flex flex-col sm:flex-row justify-between items-start gap-4 pt-2">
            <div className="p-3.5 rounded-lg bg-emerald-500/5 border border-emerald-500/20 text-[11px] text-muted-foreground max-w-sm space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-foreground">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Verified Commercial Settlement</span>
              </div>
              <p>
                This document serves as an official receipt of settled payment and active service entitlement for the specified billing cycle.
              </p>
            </div>

            <div className="w-full sm:w-64 space-y-2 text-xs">
              <div className="flex justify-between text-muted-foreground">
                <span>Subtotal</span>
                <span className="font-medium text-foreground font-mono">
                  {amount.toLocaleString()} {currency}
                </span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Tax / VAT (0%)</span>
                <span className="font-medium text-foreground font-mono">0.00 {currency}</span>
              </div>
              <div className="pt-2 border-t border-border flex justify-between items-baseline">
                <span className="text-sm font-bold text-foreground">Total Paid</span>
                <span className="text-lg font-black text-foreground font-mono">
                  {amount.toLocaleString()} {currency}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-border bg-muted/10 flex justify-between items-center print:hidden">
          <Button
            variant="outline"
            size="sm"
            onClick={handlePrint}
            className="gap-1.5 text-xs"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Receipt
          </Button>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}
