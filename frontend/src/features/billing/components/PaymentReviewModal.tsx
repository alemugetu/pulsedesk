/**
 * Platform Administration Payment Review & Verification Modal.
 * Startup Capability 04 — Phase 04D: Payment Verification & Reconciliation.
 * Allows platform staff to inspect transaction details, bank references, and deposit slips,
 * and execute administrative approval (activating subscription) or rejection with audited reasons.
 */

import {
  AlertCircle,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  FileCheck,
  Hash,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useId, useState } from 'react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import {
  downloadPlatformReceipt,
  getPlatformReceiptBlob,
} from '../api/platformBillingApi';
import {
  useApprovePaymentTransaction,
  usePlatformTransactionDetail,
  useRejectPaymentTransaction,
} from '../hooks/useBilling';
import type { PaymentTransaction, PlatformPaymentTransaction } from '../types/billing.types';

interface PaymentReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  transaction: PaymentTransaction | null;
}

export function PaymentReviewModal({
  isOpen,
  onClose,
  transaction,
}: PaymentReviewModalProps) {
  const reasonInputId = useId();
  const notesInputId = useId();
  const approveNotesInputId = useId();

  const [activeAction, setActiveAction] = useState<'NONE' | 'APPROVE' | 'REJECT'>('NONE');
  const [rejectionReason, setRejectionReason] = useState('');
  const [adminNotes, setAdminNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Authenticated receipt inspection & download state
  const [isInspectingReceipt, setIsInspectingReceipt] = useState(false);
  const [isDownloadingReceipt, setIsDownloadingReceipt] = useState(false);
  const [receiptPreview, setReceiptPreview] = useState<{
    objectUrl: string;
    mimeType: string;
    revoke: () => void;
  } | null>(null);
  const [receiptError, setReceiptError] = useState<string | null>(null);

  const { data: detail } = usePlatformTransactionDetail(transaction?.id || '');

  const approveMutation = useApprovePaymentTransaction();
  const rejectMutation = useRejectPaymentTransaction();

  if (!isOpen || !transaction) return null;

  const current = detail || transaction;
  const isPending = current.status === 'PENDING' || current.status === 'PROCESSING';
  const orgName =
    'organization_name' in current &&
    typeof (current as Partial<PlatformPaymentTransaction>).organization_name === 'string'
      ? (current as Partial<PlatformPaymentTransaction>).organization_name
      : 'Tenant Payment';

  const handleApprove = async () => {
    setErrorMsg(null);
    try {
      await approveMutation.mutateAsync({
        transactionId: current.id,
        payload: { notes: adminNotes.trim() || undefined },
      });
      handleClose();
    } catch (err: unknown) {
      const errorObj = err as { detail?: string; message?: string };
      setErrorMsg(errorObj?.detail || errorObj?.message || 'Failed to approve transaction.');
    }
  };

  const handleReject = async () => {
    setErrorMsg(null);
    if (!rejectionReason.trim()) {
      setErrorMsg('Please specify a rejection reason.');
      return;
    }

    try {
      await rejectMutation.mutateAsync({
        transactionId: current.id,
        payload: {
          rejection_reason: rejectionReason.trim(),
          notes: adminNotes.trim() || undefined,
        },
      });
      handleClose();
    } catch (err: unknown) {
      const errorObj = err as { detail?: string; message?: string };
      setErrorMsg(errorObj?.detail || errorObj?.message || 'Failed to reject transaction.');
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
      const preview = await getPlatformReceiptBlob(current.id);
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
      await downloadPlatformReceipt(current.id, current.receipt_original_name);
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
    setActiveAction('NONE');
    setRejectionReason('');
    setAdminNotes('');
    setErrorMsg(null);
    setReceiptError(null);
    if (receiptPreview) {
      receiptPreview.revoke();
      setReceiptPreview(null);
    }
    onClose();
  };

  const isSubmitting = approveMutation.isPending || rejectMutation.isPending;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="w-full max-w-xl bg-card border border-border rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        role="dialog"
        aria-labelledby="payment-review-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border bg-card">
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-lg bg-primary/10 text-primary">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h3 id="payment-review-title" className="text-lg font-bold text-foreground">
                Payment Verification & Audit Review
              </h3>
              <p className="text-xs text-muted-foreground font-mono">
                {current.tx_ref}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={isSubmitting}
            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          {/* Hero Banner */}
          <div className="flex items-center justify-between p-4 rounded-xl bg-muted/40 border border-border">
            <div>
              <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                {orgName}
              </span>
              <div className="text-2xl font-black text-foreground mt-0.5">
                {Number(current.amount).toLocaleString()} {current.currency}
              </div>
            </div>
            <Badge
              variant={
                current.status === 'SUCCESSFUL'
                  ? 'success'
                  : current.status === 'PENDING'
                  ? 'warning'
                  : 'error'
              }
            >
              {current.status}
            </Badge>
          </div>

          {/* Details Grid */}
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-lg border border-border/60 bg-card/60">
              <span className="text-muted-foreground flex items-center gap-1 mb-1">
                <Hash className="w-3.5 h-3.5" /> Plan Tier
              </span>
              <span className="font-semibold text-foreground">
                {current.plan_name} ({current.billing_cycle?.toLowerCase()})
              </span>
            </div>

            <div className="p-3 rounded-lg border border-border/60 bg-card/60">
              <span className="text-muted-foreground flex items-center gap-1 mb-1">
                <CreditCard className="w-3.5 h-3.5" /> Channel
              </span>
              <span className="font-semibold text-foreground">
                {current.payment_method_name || current.payment_method_type}
              </span>
            </div>

            <div className="p-3 rounded-lg border border-border/60 bg-card/60">
              <span className="text-muted-foreground flex items-center gap-1 mb-1">
                <Calendar className="w-3.5 h-3.5" /> Initiated
              </span>
              <span className="font-medium text-foreground">
                {new Date(current.created_at).toLocaleString()}
              </span>
            </div>

            <div className="p-3 rounded-lg border border-border/60 bg-card/60">
              <span className="text-muted-foreground flex items-center gap-1 mb-1">
                <Clock className="w-3.5 h-3.5" /> Bank / TX Reference
              </span>
              <span className="font-mono font-bold text-foreground">
                {current.bank_reference || 'Not provided'}
              </span>
            </div>
          </div>

          {/* Receipt Slip Preview Card & In-Modal Viewer */}
          {current.receipt_url ? (
            <div className="space-y-2">
              <div className="p-3.5 rounded-lg border border-emerald-500/30 bg-emerald-500/5 flex items-center justify-between">
                <div className="flex items-center space-x-2.5">
                  <div className="p-2 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    <FileCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-foreground">
                      {current.receipt_original_name || 'Proof-of-Payment Document'}
                    </div>
                    {current.receipt_uploaded_at && (
                      <div className="text-[10px] text-muted-foreground">
                        Attached on {new Date(current.receipt_uploaded_at).toLocaleString()}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs gap-1.5"
                    onClick={handleInspectSlip}
                    disabled={isInspectingReceipt || isDownloadingReceipt}
                  >
                    {isInspectingReceipt ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                    {receiptPreview ? 'Hide Slip' : 'Inspect Slip'}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
                    title="Download receipt file"
                    onClick={handleDownloadSlip}
                    disabled={isInspectingReceipt || isDownloadingReceipt}
                  >
                    {isDownloadingReceipt ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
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
                    <div className="flex justify-center bg-black/5 dark:bg-black/30 rounded-md p-2 max-h-96 overflow-auto">
                      <img
                        src={receiptPreview.objectUrl}
                        alt="Bank Receipt Slip"
                        className="max-h-80 object-contain rounded border border-border/50 shadow-sm"
                      />
                    </div>
                  ) : receiptPreview.mimeType === 'application/pdf' ? (
                    <iframe
                      src={receiptPreview.objectUrl}
                      title="Bank Receipt Slip PDF"
                      className="w-full h-80 rounded border border-border/60"
                    />
                  ) : (
                    <div className="text-xs text-muted-foreground p-3 text-center">
                      Preview not supported for this file format ({receiptPreview.mimeType}).
                      Please use the download button to inspect the file.
                    </div>
                  )}
                </div>
              )}

              {/* Receipt specific error */}
              {receiptError && (
                <div className="p-2.5 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center gap-2">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{receiptError}</span>
                </div>
              )}
            </div>
          ) : (
            <div className="p-3 rounded-lg border border-dashed border-amber-500/30 bg-amber-500/5 text-xs text-amber-800 dark:text-amber-300">
              No deposit receipt slip was attached to this transaction.
            </div>
          )}

          {/* Payer Remarks if present */}
          {Boolean(detail?.notes) && (
            <div className="p-3 rounded-lg border border-border bg-muted/20 text-xs space-y-1">
              <span className="text-muted-foreground font-medium">Payer Remarks</span>
              <p className="text-foreground whitespace-pre-wrap">{detail?.notes}</p>
            </div>
          )}

          {/* Error Message */}
          {errorMsg && (
            <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>{errorMsg}</div>
            </div>
          )}

          {/* Action Panels */}
          {activeAction === 'APPROVE' && (
            <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 space-y-3 animate-in fade-in">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                <ShieldCheck className="w-4 h-4" />
                Confirm Payment Verification & Subscription Activation
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                By approving this transaction, the payment will be settled as{' '}
                <span className="font-semibold text-foreground">SUCCESSFUL</span>, a formal invoice will be
                generated, and the tenant organization will be immediately provisioned with their plan entitlements.
              </p>
              <div className="space-y-1">
                <label htmlFor={approveNotesInputId} className="text-xs font-medium text-foreground block">
                  Admin Verification Notes (Optional)
                </label>
                <Input
                  id={approveNotesInputId}
                  placeholder="e.g. Verified funds deposited in CBE statement 10/10/2026."
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  className="h-8 text-xs bg-background"
                />
              </div>
            </div>
          )}

          {activeAction === 'REJECT' && (
            <div className="p-4 rounded-xl border border-destructive/30 bg-destructive/5 space-y-3 animate-in fade-in">
              <div className="flex items-center gap-2 text-xs font-bold text-destructive">
                <ShieldAlert className="w-4 h-4" />
                Reject Payment Transaction
              </div>
              <div className="space-y-1">
                <label htmlFor={reasonInputId} className="text-xs font-medium text-foreground block">
                  Rejection Reason *
                </label>
                <Input
                  id={reasonInputId}
                  placeholder="e.g. Deposit slip illegible or funds not found in bank account."
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  className="h-8 text-xs bg-background"
                  required
                />
              </div>
              <div className="space-y-1">
                <label htmlFor={notesInputId} className="text-xs font-medium text-foreground block">
                  Internal Remarks (Optional)
                </label>
                <Input
                  id={notesInputId}
                  placeholder="e.g. Called customer at +251911..., no answer."
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  className="h-8 text-xs bg-background"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between p-4 border-t border-border bg-muted/10">
          {activeAction !== 'NONE' ? (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setActiveAction('NONE');
                  setErrorMsg(null);
                }}
                disabled={isSubmitting}
              >
                Back
              </Button>
              {activeAction === 'APPROVE' ? (
                <Button
                  size="sm"
                  onClick={handleApprove}
                  disabled={isSubmitting}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {approveMutation.isPending ? 'Activating Plan...' : 'Confirm & Activate'}
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={handleReject}
                  disabled={isSubmitting || !rejectionReason.trim()}
                  className="gap-1.5"
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  {rejectMutation.isPending ? 'Rejecting...' : 'Confirm Rejection'}
                </Button>
              )}
            </>
          ) : (
            <>
              <Button variant="outline" size="sm" onClick={handleClose}>
                Close
              </Button>
              {isPending && (
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setActiveAction('REJECT')}
                    className="text-destructive border-destructive/30 hover:bg-destructive/10"
                  >
                    Reject
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => setActiveAction('APPROVE')}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Approve Payment
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
