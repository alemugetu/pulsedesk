/**
 * Proof-of-Payment Receipt Slip Upload Modal.
 * Startup Capability 04 — Phase 04C: Manual Payment Methods.
 * Allows attaching or updating a bank deposit slip or Telebirr transfer screenshot
 * for an existing pending transaction.
 */

import {
  AlertCircle,
  CheckCircle2,
  FileCheck,
  FileUp,
  Info,
  Upload,
  X,
} from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { useUploadPaymentReceipt } from '../hooks/useBilling';
import type { PaymentTransaction } from '../types/billing.types';

interface ReceiptUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  organizationId: string;
  transaction: PaymentTransaction | null;
}

const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
];
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export function ReceiptUploadModal({
  isOpen,
  onClose,
  organizationId,
  transaction,
}: ReceiptUploadModalProps) {
  const fileInputId = useId();
  const bankRefInputId = useId();
  const notesInputId = useId();

  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [bankReference, setBankReference] = useState(
    transaction?.bank_reference || ''
  );
  const [notes, setNotes] = useState('');
  const [fileError, setFileError] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);

  const uploadMutation = useUploadPaymentReceipt(organizationId);

  if (!isOpen || !transaction) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileError(null);
    const file = e.target.files?.[0];
    if (!file) {
      setReceiptFile(null);
      return;
    }

    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      setFileError('Invalid file type. Please upload a PDF, PNG, JPG, or WEBP slip.');
      setReceiptFile(null);
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setFileError('File exceeds 10MB limit. Please upload a smaller receipt slip.');
      setReceiptFile(null);
      return;
    }

    setReceiptFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setFileError(null);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      setFileError('Invalid file type. Please upload a PDF, PNG, JPG, or WEBP slip.');
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setFileError('File exceeds 10MB limit. Please upload a smaller receipt slip.');
      return;
    }

    setReceiptFile(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!receiptFile) {
      setFileError('Please select a receipt file to upload.');
      return;
    }

    try {
      await uploadMutation.mutateAsync({
        transactionId: transaction.id,
        payload: {
          receipt_file: receiptFile,
          bank_reference: bankReference.trim() || undefined,
          notes: notes.trim() || undefined,
        },
      });
      setIsSuccess(true);
    } catch (err: unknown) {
      const errorObj = err as {
        detail?: string;
        message?: string;
        receipt_file?: string[];
      };
      const msg =
        errorObj.detail ||
        errorObj.receipt_file?.[0] ||
        errorObj.message ||
        'Failed to upload receipt slip. Please try again.';
      setErrorMsg(msg);
    }
  };

  const handleClose = () => {
    setIsSuccess(false);
    setReceiptFile(null);
    setBankReference('');
    setNotes('');
    setFileError(null);
    setErrorMsg(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="w-full max-w-md bg-card border border-border rounded-xl shadow-2xl overflow-hidden flex flex-col"
        role="dialog"
        aria-labelledby="receipt-upload-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border bg-card">
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-lg bg-primary/10 text-primary">
              <Upload className="w-5 h-5" />
            </div>
            <div>
              <h3 id="receipt-upload-title" className="text-lg font-bold text-foreground">
                Upload Payment Receipt
              </h3>
              <p className="text-xs text-muted-foreground font-mono">
                {transaction.tx_ref}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={uploadMutation.isPending}
            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        {isSuccess ? (
          <div className="p-6 text-center space-y-4">
            <div className="inline-flex p-3 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <h4 className="text-base font-bold text-foreground">
                Receipt Attached Successfully
              </h4>
              <p className="text-xs text-muted-foreground">
                Your deposit slip has been attached to transaction{' '}
                <span className="font-mono font-semibold">{transaction.tx_ref}</span>.
                Finance staff will review and verify your payment shortly.
              </p>
            </div>
            <Button onClick={handleClose} className="w-full">
              Done
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-4">
            {/* Transaction Overview */}
            <div className="p-3 rounded-lg bg-muted/40 border border-border text-xs flex justify-between items-center">
              <div>
                <span className="text-muted-foreground block text-[11px]">
                  Plan & Amount
                </span>
                <span className="font-semibold text-foreground">
                  {transaction.plan_name} — {Number(transaction.amount).toLocaleString()} {transaction.currency}
                </span>
              </div>
              <div className="text-right">
                <span className="text-muted-foreground block text-[11px]">
                  Channel
                </span>
                <span className="font-medium text-foreground">
                  {transaction.payment_method_name || transaction.payment_method_type}
                </span>
              </div>
            </div>

            {/* Drag & Drop File Area */}
            <div className="space-y-1">
              <label
                htmlFor={fileInputId}
                className="text-xs font-medium text-foreground flex items-center justify-between"
              >
                <span>Proof-of-Payment Document *</span>
                <span className="text-[10px] text-muted-foreground">PDF / JPG / PNG (Max 10MB)</span>
              </label>

              <label
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleDrop}
                className={`flex flex-col items-center justify-center p-5 border-2 border-dashed rounded-lg cursor-pointer transition-colors ${
                  receiptFile
                    ? 'border-emerald-500/50 bg-emerald-500/5'
                    : 'border-border/80 hover:border-primary/50 bg-muted/10'
                }`}
              >
                {receiptFile ? (
                  <div className="flex items-center gap-2 text-xs">
                    <FileCheck className="w-5 h-5 text-emerald-500 shrink-0" />
                    <div className="text-left">
                      <span className="font-semibold text-foreground block truncate max-w-[220px]">
                        {receiptFile.name}
                      </span>
                      <span className="text-[10px] text-muted-foreground">
                        {(receiptFile.size / 1024).toFixed(1)} KB
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        setReceiptFile(null);
                      }}
                      className="ml-2 text-muted-foreground hover:text-destructive p-1"
                      title="Remove file"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="text-center space-y-1">
                    <FileUp className="w-6 h-6 text-muted-foreground mx-auto" />
                    <div className="text-xs text-foreground font-medium">
                      Select or drop deposit receipt slip
                    </div>
                    <div className="text-[10px] text-muted-foreground">
                      Scanned PDF, camera photo, or mobile screenshot
                    </div>
                  </div>
                )}
                <input
                  id={fileInputId}
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>

              {fileError && (
                <p className="text-[11px] text-destructive flex items-center gap-1 mt-1">
                  <AlertCircle className="w-3 h-3" />
                  {fileError}
                </p>
              )}
            </div>

            {/* Bank Reference */}
            <div className="space-y-1">
              <label
                htmlFor={bankRefInputId}
                className="text-xs font-medium text-foreground flex items-center justify-between"
              >
                <span>Bank / Telebirr Reference</span>
                <span className="text-[10px] text-muted-foreground">Optional</span>
              </label>
              <Input
                id={bankRefInputId}
                placeholder="e.g. FT261019ABCD or TX123456"
                value={bankReference}
                onChange={(e) => setBankReference(e.target.value)}
                className="h-8 text-xs bg-background"
              />
            </div>

            {/* Remarks */}
            <div className="space-y-1">
              <label
                htmlFor={notesInputId}
                className="text-xs font-medium text-foreground flex items-center justify-between"
              >
                <span>Depositor Notes</span>
                <span className="text-[10px] text-muted-foreground">Optional</span>
              </label>
              <Input
                id={notesInputId}
                placeholder="e.g. Deposited at CBE Mexico branch"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="h-8 text-xs bg-background"
              />
            </div>

            <div className="p-2.5 rounded-lg bg-blue-500/10 border border-blue-500/20 text-[11px] text-blue-700 dark:text-blue-300 flex items-start gap-2">
              <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <div>
                Uploading a slip alerts platform finance officers to expedite review and confirmation of your subscription.
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>{errorMsg}</div>
              </div>
            )}

            {/* Footer */}
            <div className="flex items-center justify-between pt-3 border-t border-border">
              <Button
                type="button"
                variant="outline"
                onClick={handleClose}
                disabled={uploadMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={uploadMutation.isPending || !receiptFile}
                className="gap-1.5"
              >
                {uploadMutation.isPending ? (
                  'Uploading Slip...'
                ) : (
                  <>
                    <Upload className="w-3.5 h-3.5" />
                    Attach Receipt
                  </>
                )}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
