/**
 * Payment Transaction Detail Modal.
 * Startup Capability 04 — Phase 04A.
 */

import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  FileCheck,
  FileText,
  Hash,
  Loader2,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import {
  downloadTenantReceipt,
  getTenantReceiptBlob,
} from '../api/billingApi';
import {
  downloadPlatformReceipt,
  getPlatformReceiptBlob,
} from '../api/platformBillingApi';
import {
  usePaymentTransactionDetail,
  usePlatformTransactionDetail,
} from '../hooks/useBilling';
import type { PaymentTransaction, PlatformPaymentTransaction } from '../types/billing.types';
import { InvoiceDetailModal } from './InvoiceDetailModal';

interface PaymentDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  transaction: PaymentTransaction | null;
  organizationId?: string;
  organizationName?: string;
  onOpenReceiptUpload?: (tx: PaymentTransaction) => void;
  isPlatform?: boolean;
}

export function PaymentDetailModal({
  isOpen,
  onClose,
  transaction,
  organizationId,
  organizationName,
  onOpenReceiptUpload,
  isPlatform = false,
}: PaymentDetailModalProps) {
  const [copied, setCopied] = useState(false);
  const [isInspectingReceipt, setIsInspectingReceipt] = useState(false);
  const [isDownloadingReceipt, setIsDownloadingReceipt] = useState(false);
  const [isInvoiceOpen, setIsInvoiceOpen] = useState(false);
  const [receiptPreview, setReceiptPreview] = useState<{
    objectUrl: string;
    mimeType: string;
    revoke: () => void;
  } | null>(null);
  const [receiptError, setReceiptError] = useState<string | null>(null);

  const isPlatformMode = Boolean(isPlatform || !organizationId);

  const tenantQuery = usePaymentTransactionDetail(
    !isPlatformMode && transaction?.id ? transaction.id : '',
    organizationId || ''
  );
  const platformQuery = usePlatformTransactionDetail(
    isPlatformMode && transaction?.id ? transaction.id : ''
  );

  const detail = isPlatformMode ? platformQuery.data : tenantQuery.data;
  const isLoading = isPlatformMode ? platformQuery.isLoading : tenantQuery.isLoading;

  if (!isOpen || !transaction) return null;

  const current = detail || transaction;

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'SUCCESSFUL':
        return (
          <Badge variant="success" className="flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Successful
          </Badge>
        );
      case 'PROCESSING':
        return (
          <Badge variant="secondary" className="flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            Processing
          </Badge>
        );
      case 'PENDING':
        return (
          <Badge variant="warning" className="flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            Pending
          </Badge>
        );
      case 'FAILED':
      case 'REJECTED':
        return (
          <Badge variant="error" className="flex items-center gap-1">
            <ShieldAlert className="w-3.5 h-3.5" />
            {status === 'REJECTED' ? 'Rejected' : 'Failed'}
          </Badge>
        );
      case 'CANCELLED':
        return (
          <Badge variant="outline" className="flex items-center gap-1">
            <X className="w-3.5 h-3.5" />
            Cancelled
          </Badge>
        );
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const copyTxRef = () => {
    if (current.tx_ref) {
      navigator.clipboard.writeText(current.tx_ref);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleInspectSlip = async () => {
    setReceiptError(null);
    if (receiptPreview) {
      receiptPreview.revoke();
      setReceiptPreview(null);
      return;
    }
    setIsInspectingReceipt(true);
    try {
      const preview = isPlatformMode
        ? await getPlatformReceiptBlob(current.id)
        : await getTenantReceiptBlob(organizationId || '', current.id);
      setReceiptPreview(preview);
    } catch (err: unknown) {
      const errorObj = err as { detail?: string; message?: string };
      setReceiptError(
        errorObj?.detail || errorObj?.message || 'Failed to load receipt slip.'
      );
    } finally {
      setIsInspectingReceipt(false);
    }
  };

  const handleDownloadSlip = async () => {
    setReceiptError(null);
    setIsDownloadingReceipt(true);
    try {
      if (isPlatformMode) {
        await downloadPlatformReceipt(
          current.id,
          current.receipt_original_name
        );
      } else {
        await downloadTenantReceipt(
          organizationId || '',
          current.id,
          current.receipt_original_name
        );
      }
    } catch (err: unknown) {
      const errorObj = err as { detail?: string; message?: string };
      setReceiptError(
        errorObj?.detail || errorObj?.message || 'Failed to download receipt slip.'
      );
    } finally {
      setIsDownloadingReceipt(false);
    }
  };

  const handleClose = () => {
    setReceiptError(null);
    if (receiptPreview) {
      receiptPreview.revoke();
      setReceiptPreview(null);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="w-full max-w-lg bg-card border border-border rounded-xl shadow-2xl overflow-hidden flex flex-col"
        role="dialog"
        aria-labelledby="payment-detail-title"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between p-5 border-b border-border bg-card">
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-lg bg-primary/10 text-primary">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <h3 id="payment-detail-title" className="text-lg font-bold text-foreground">
                Payment Transaction Details
              </h3>
              <p className="text-xs text-muted-foreground font-mono">
                {current.tx_ref}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Status & Amount Hero Banner */}
          <div className="flex items-center justify-between p-4 rounded-lg bg-muted/40 border border-border">
            <div>
              <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                Total Amount
              </div>
              <div className="text-2xl font-extrabold text-foreground mt-0.5">
                {Number(current.amount).toLocaleString()} {current.currency}
              </div>
            </div>
            <div>{getStatusBadge(current.status)}</div>
          </div>

          {/* Key Attributes Grid */}
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="p-3 rounded-lg border border-border/60 bg-card/60">
              <span className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1">
                <Hash className="w-3.5 h-3.5" /> Plan Tier
              </span>
              <span className="font-semibold text-foreground">
                {current.plan_name || 'Commercial Plan'}
              </span>
              <span className="text-xs text-muted-foreground ml-1">
                ({current.billing_cycle?.toLowerCase()})
              </span>
            </div>

            <div className="p-3 rounded-lg border border-border/60 bg-card/60">
              <span className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1">
                <CreditCard className="w-3.5 h-3.5" /> Channel
              </span>
              <span className="font-semibold text-foreground">
                {current.payment_method_name || current.payment_method_type}
              </span>
            </div>

            <div className="p-3 rounded-lg border border-border/60 bg-card/60">
              <span className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1">
                <Calendar className="w-3.5 h-3.5" /> Initiated
              </span>
              <span className="font-medium text-foreground">
                {new Date(current.created_at).toLocaleString(undefined, {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </span>
            </div>

            <div className="p-3 rounded-lg border border-border/60 bg-card/60">
              <span className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1">
                <FileText className="w-3.5 h-3.5" /> Invoice
              </span>
              {current.invoice_number ? (
                <button
                  type="button"
                  onClick={() => setIsInvoiceOpen(true)}
                  className="font-medium text-primary font-mono text-left hover:underline flex items-center gap-1 group/inv cursor-pointer"
                  title="View official invoice"
                >
                  <span>{current.invoice_number}</span>
                  <span className="text-[10px] text-primary/70 font-sans group-hover/inv:text-primary">
                    (View)
                  </span>
                </button>
              ) : (
                <span className="font-medium text-foreground font-mono">
                  Pending Settlement
                </span>
              )}
            </div>
          </div>

          {/* Transaction Reference Box */}
          <div className="p-3 rounded-lg border border-border bg-muted/20 flex items-center justify-between">
            <div>
              <div className="text-xs text-muted-foreground">Reference Number</div>
              <div className="text-sm font-mono font-medium text-foreground">
                {current.tx_ref}
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={copyTxRef}
              className="h-8 text-xs gap-1"
            >
              <Copy className="w-3.5 h-3.5" />
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>

          {/* Bank / Payer Reference if available */}
          {Boolean(current.bank_reference) && (
            <div className="p-3 rounded-lg border border-border/60 bg-card/60 text-xs">
              <span className="text-muted-foreground block text-[11px] mb-0.5">
                Bank / Depositor Reference
              </span>
              <span className="font-mono font-semibold text-foreground text-sm">
                {current.bank_reference}
              </span>
            </div>
          )}

          {/* Receipt Slip Document & Viewer */}
          {current.receipt_url ? (
            <div className="space-y-2">
              <div className="p-3.5 rounded-lg border border-emerald-500/20 bg-emerald-500/5 flex items-center justify-between">
                <div className="flex items-center space-x-2.5">
                  <div className="p-2 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    <FileCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-foreground">
                      {current.receipt_original_name || 'Proof-of-Payment Slip'}
                    </div>
                    {current.receipt_uploaded_at && (
                      <div className="text-[10px] text-muted-foreground">
                        Uploaded on{' '}
                        {new Date(current.receipt_uploaded_at).toLocaleDateString()}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs gap-1"
                    onClick={handleInspectSlip}
                    disabled={isInspectingReceipt || isDownloadingReceipt}
                  >
                    {isInspectingReceipt ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                    {receiptPreview ? 'Hide' : 'Inspect'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs gap-1"
                    onClick={handleDownloadSlip}
                    disabled={isInspectingReceipt || isDownloadingReceipt}
                  >
                    {isDownloadingReceipt ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    Download
                  </Button>
                </div>
              </div>

              {/* In-Modal Receipt Viewer */}
              {receiptPreview && (
                <div className="p-3 rounded-lg border border-border bg-card space-y-2 animate-in fade-in">
                  <div className="flex items-center justify-between text-xs font-medium text-foreground pb-1 border-b border-border">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <Eye className="w-3.5 h-3.5 text-primary" />
                      Receipt Slip Preview
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-6 px-2 text-[11px] gap-1"
                        onClick={() => window.open(receiptPreview.objectUrl, '_blank')}
                      >
                        <ExternalLink className="w-3 h-3" />
                        Open in New Tab
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 px-2 text-[11px]"
                        onClick={() => {
                          receiptPreview.revoke();
                          setReceiptPreview(null);
                        }}
                      >
                        <X className="w-3 h-3" />
                      </Button>
                    </div>
                  </div>
                  {receiptPreview.mimeType.startsWith('image/') ? (
                    <div className="flex justify-center bg-black/5 dark:bg-black/30 rounded-md p-2 max-h-80 overflow-auto">
                      <img
                        src={receiptPreview.objectUrl}
                        alt="Deposit Receipt Slip"
                        className="max-h-72 object-contain rounded border border-border/50 shadow-sm"
                      />
                    </div>
                  ) : receiptPreview.mimeType === 'application/pdf' ? (
                    <iframe
                      src={receiptPreview.objectUrl}
                      title="Deposit Receipt Slip PDF"
                      className="w-full h-72 rounded border border-border/60"
                    />
                  ) : (
                    <div className="text-xs text-muted-foreground p-2 text-center">
                      Preview not supported for this format ({receiptPreview.mimeType}).
                      Please download to inspect on your device.
                    </div>
                  )}
                </div>
              )}

              {/* Receipt Error */}
              {receiptError && (
                <div className="p-2.5 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center gap-2">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{receiptError}</span>
                </div>
              )}
            </div>
          ) : (
            current.status === 'PENDING' && (
              <div className="p-3.5 rounded-lg border border-dashed border-amber-500/30 bg-amber-500/5 flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                    No Receipt Slip Attached
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Attaching your deposit slip expedites administrative verification.
                  </div>
                </div>
                {onOpenReceiptUpload && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      onClose();
                      onOpenReceiptUpload(current);
                    }}
                    className="h-8 text-xs gap-1 border-amber-500/30 hover:bg-amber-500/10"
                  >
                    <Upload className="w-3.5 h-3.5 text-amber-600" />
                    Attach Slip
                  </Button>
                )}
              </div>
            )
          )}

          {/* Failure reason if failed */}
          {Boolean(detail?.failure_reason) && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-sm flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold">Payment Error:</span>{' '}
                {detail?.failure_reason}
              </div>
            </div>
          )}

          {/* Verification / Settled details */}
          {current.paid_at && (
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-sm flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold">Settled & Verified:</span>{' '}
                {new Date(current.paid_at).toLocaleString()}
                {Boolean(detail?.verified_by_name) && (
                  <span className="block text-xs mt-0.5 text-muted-foreground">
                    Verified by: {detail?.verified_by_name}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Loading indicator if loading full details */}
          {isLoading && (
            <div className="text-xs text-center text-muted-foreground py-1">
              Refreshing transaction details...
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between p-4 border-t border-border bg-muted/10">
          <div>
            {current.status === 'PENDING' && onOpenReceiptUpload && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  handleClose();
                  onOpenReceiptUpload(current);
                }}
                className="gap-1.5 text-xs"
              >
                <Upload className="w-3.5 h-3.5" />
                {current.receipt_url ? 'Replace Slip' : 'Upload Slip'}
              </Button>
            )}
          </div>
          <Button variant="outline" onClick={handleClose}>
            Close
          </Button>
        </div>
      </div>

      {/* Formal Tax Invoice Modal */}
      <InvoiceDetailModal
        isOpen={isInvoiceOpen}
        onClose={() => setIsInvoiceOpen(false)}
        transaction={current}
        invoice={detail?.invoice}
        organizationName={
          detail?.organization_name ||
          ('organization_name' in current
            ? (current as PlatformPaymentTransaction).organization_name
            : organizationName)
        }
        onDownloadReceiptSlip={current.receipt_url ? handleDownloadSlip : undefined}
      />
    </div>
  );
}
