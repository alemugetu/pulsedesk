/**
 * Manual Bank Transfer & Telebirr Payment Initiation Modal.
 * Startup Capability 04 — Phase 04C: Manual Payment Methods.
 * Supports Ethiopian bank accounts (CBE, Awash, BOA, etc.) and Telebirr merchant payments,
 * including bank reference input and receipt slip uploads.
 */

import {
  AlertCircle,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  FileCheck,
  FileUp,
  PhoneCall,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { useId, useState } from 'react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import {
  useInitiateManualPayment,
  usePaymentMethods,
} from '../hooks/useBilling';
import type {
  PaymentMethodConfig,
  PaymentTransactionDetail,
} from '../types/billing.types';

export interface PlanSummary {
  id: string;
  name: string;
  code: string;
  price_monthly: string | number;
  price_yearly: string | number;
  currency: string;
  description?: string;
}

interface ManualPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  organizationId: string;
  plan: PlanSummary | null;
  initialMethodId?: string;
  initialBillingCycle?: 'MONTHLY' | 'YEARLY';
}

const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
];
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export function ManualPaymentModal({
  isOpen,
  onClose,
  organizationId,
  plan,
  initialMethodId,
  initialBillingCycle = 'MONTHLY',
}: ManualPaymentModalProps) {
  const fileInputId = useId();
  const bankRefInputId = useId();
  const notesInputId = useId();
  const bankSelectId = useId();

  const { data: methods = [], isLoading: isLoadingMethods } =
    usePaymentMethods(organizationId);
  const manualMethods = methods.filter(
    (m: PaymentMethodConfig) =>
      m.is_active &&
      (m.method_type === 'BANK_TRANSFER' || m.method_type === 'TELEBIRR')
  );

  const [selectedMethodId, setSelectedMethodId] = useState<string>(
    initialMethodId || ''
  );
  const [prevInitialMethodId, setPrevInitialMethodId] = useState<string | undefined>(
    initialMethodId
  );

  if (initialMethodId !== prevInitialMethodId) {
    setPrevInitialMethodId(initialMethodId);
    setSelectedMethodId(initialMethodId || '');
  }

  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'YEARLY'>(
    initialBillingCycle
  );
  const [bankReference, setBankReference] = useState('');
  const [notes, setNotes] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [submittedTx, setSubmittedTx] =
    useState<PaymentTransactionDetail | null>(null);

  const initiateMutation = useInitiateManualPayment(organizationId);

  if (!isOpen || !plan) return null;

  // Resolve active method based strictly on user selection or initialMethodId
  const activeMethod =
    manualMethods.find((m) => m.id === selectedMethodId) || null;

  const currentMethodId = activeMethod?.id || '';

  const monthlyPrice = Number(plan.price_monthly);
  const yearlyPrice = Number(plan.price_yearly);
  const currentPrice = billingCycle === 'YEARLY' ? yearlyPrice : monthlyPrice;

  const handleCopyAccount = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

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

    if (!currentMethodId) {
      setErrorMsg('Please select a bank or payment channel from the dropdown.');
      return;
    }

    try {
      const result = await initiateMutation.mutateAsync({
        plan_id: plan.id,
        billing_cycle: billingCycle,
        payment_method_config_id: currentMethodId,
        bank_reference: bankReference.trim() || undefined,
        notes: notes.trim() || undefined,
        receipt_file: receiptFile,
        // eslint-disable-next-line react-hooks/purity
        idempotency_key: `manual-${organizationId}-${plan.id}-${Date.now()}`,
      });
      setSubmittedTx(result);
    } catch (err: unknown) {
      const errorObj = err as {
        detail?: string;
        message?: string;
        bank_reference?: string[];
        receipt_file?: string[];
      };
      const msg =
        errorObj.detail ||
        errorObj.bank_reference?.[0] ||
        errorObj.receipt_file?.[0] ||
        errorObj.message ||
        'Failed to initiate manual payment. Please try again.';
      setErrorMsg(msg);
    }
  };

  const handleResetAndClose = () => {
    setSubmittedTx(null);
    setBankReference('');
    setNotes('');
    setReceiptFile(null);
    setErrorMsg(null);
    setFileError(null);
    onClose();
  };

  const getMethodIcon = (type: string) => {
    if (type === 'TELEBIRR') {
      return <PhoneCall className="w-4 h-4 text-emerald-500" />;
    }
    return <Building2 className="w-4 h-4 text-primary" />;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="w-full max-w-xl bg-card border border-border rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        role="dialog"
        aria-labelledby="manual-payment-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border bg-card shrink-0">
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-lg bg-primary/10 text-primary">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h3 id="manual-payment-title" className="text-lg font-bold text-foreground">
                Manual Bank Transfer / Telebirr
              </h3>
              <p className="text-xs text-muted-foreground">
                Direct Ethiopian bank deposit, merchant payment, and slip upload
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleResetAndClose}
            disabled={initiateMutation.isPending}
            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        {submittedTx ? (
          /* Post-submission Success / Pending State */
          <div className="p-6 space-y-5 overflow-y-auto">
            <div className="text-center space-y-2 py-2">
              <div className="inline-flex p-3 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 mb-1">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h4 className="text-lg font-bold text-foreground">
                Payment Record Created
              </h4>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                Your manual payment transaction has been registered and is pending verification by our finance team.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-muted/40 border border-border space-y-3 text-xs">
              <div className="flex justify-between items-center py-1 border-b border-border/60">
                <span className="text-muted-foreground">Reference Number</span>
                <span className="font-mono font-bold text-foreground text-sm">
                  {submittedTx.tx_ref}
                </span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-border/60">
                <span className="text-muted-foreground">Plan & Cycle</span>
                <span className="font-medium text-foreground">
                  {submittedTx.plan_name} ({submittedTx.billing_cycle?.toLowerCase()})
                </span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-border/60">
                <span className="text-muted-foreground">Amount</span>
                <span className="font-bold text-foreground">
                  {Number(submittedTx.amount).toLocaleString()} {submittedTx.currency}
                </span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-border/60">
                <span className="text-muted-foreground">Channel</span>
                <span className="font-medium text-foreground">
                  {submittedTx.payment_method_name}
                </span>
              </div>
              {submittedTx.bank_reference && (
                <div className="flex justify-between items-center py-1 border-b border-border/60">
                  <span className="text-muted-foreground">Payer Reference</span>
                  <span className="font-mono font-medium text-foreground">
                    {submittedTx.bank_reference}
                  </span>
                </div>
              )}
              <div className="flex justify-between items-center py-1">
                <span className="text-muted-foreground">Receipt Slip</span>
                <span className="flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
                  {submittedTx.receipt_url ? (
                    <>
                      <FileCheck className="w-3.5 h-3.5" />
                      Uploaded ({submittedTx.receipt_original_name || 'Slip attached'})
                    </>
                  ) : (
                    <span className="text-amber-500">Not attached (can upload later)</span>
                  )}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-300 text-xs flex items-start gap-2.5">
              <Clock className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold block mb-0.5">
                  Verification Pending
                </span>
                Subscriptions are activated upon administrative confirmation. You will receive an invoice once verified.
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <Button onClick={handleResetAndClose} className="w-full sm:w-auto">
                Done
              </Button>
            </div>
          </div>
        ) : (
          /* Form Content */
          <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              {/* Plan & Cycle Summary */}
              <div className="p-3.5 rounded-xl bg-muted/40 border border-border space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                      Plan Tier
                    </span>
                    <h4 className="text-sm font-bold text-foreground">
                      {plan.name}
                    </h4>
                  </div>
                  <Badge variant="outline" className="font-mono text-xs uppercase">
                    {plan.code}
                  </Badge>
                </div>

                {/* Cycle selector */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setBillingCycle('MONTHLY')}
                    className={`p-2 rounded-lg border text-left transition-all ${
                      billingCycle === 'MONTHLY'
                        ? 'border-primary bg-primary/10 text-foreground ring-1 ring-primary'
                        : 'border-border/80 bg-card hover:bg-muted/50 text-muted-foreground'
                    }`}
                  >
                    <div className="text-[11px] font-semibold">Monthly</div>
                    <div className="text-xs font-bold mt-0.5 text-foreground">
                      {monthlyPrice.toLocaleString()} {plan.currency}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setBillingCycle('YEARLY')}
                    className={`p-2 rounded-lg border text-left transition-all relative ${
                      billingCycle === 'YEARLY'
                        ? 'border-primary bg-primary/10 text-foreground ring-1 ring-primary'
                        : 'border-border/80 bg-card hover:bg-muted/50 text-muted-foreground'
                    }`}
                  >
                    <span className="absolute -top-1.5 right-1.5 bg-emerald-500 text-white text-[9px] font-bold px-1.5 py-0.2 rounded-full uppercase">
                      Annual
                    </span>
                    <div className="text-[11px] font-semibold">Yearly</div>
                    <div className="text-xs font-bold mt-0.5 text-foreground">
                      {yearlyPrice.toLocaleString()} {plan.currency}
                    </div>
                  </button>
                </div>

                <div className="pt-2 border-t border-border/60 flex items-center justify-between text-xs">
                  <span className="text-muted-foreground font-medium">Total Transfer Amount</span>
                  <span className="font-extrabold text-base text-foreground">
                    {currentPrice.toLocaleString()} {plan.currency}
                  </span>
                </div>
              </div>

              {/* Payment Channel Selector — Dropdown Select Style */}
              <div className="space-y-1.5">
                <label
                  htmlFor={bankSelectId}
                  className="text-xs font-semibold text-foreground flex items-center justify-between"
                >
                  <span className="flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-primary" />
                    Select Bank / Payment Channel
                  </span>
                  <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">
                    Required
                  </span>
                </label>

                {isLoadingMethods ? (
                  <div className="h-10 rounded-xl border border-border bg-muted/40 animate-pulse flex items-center px-3 text-xs text-muted-foreground">
                    Loading bank & wallet channels...
                  </div>
                ) : manualMethods.length === 0 ? (
                  <div className="p-3.5 rounded-xl border border-dashed border-border text-xs text-muted-foreground text-center">
                    No active bank transfer or Telebirr accounts available. Please contact support.
                  </div>
                ) : (
                  <div className="relative">
                    <select
                      id={bankSelectId}
                      value={selectedMethodId}
                      onChange={(e) => {
                        setSelectedMethodId(e.target.value);
                        setErrorMsg(null);
                      }}
                      className="w-full h-10 px-3 pr-10 rounded-xl border border-border bg-card text-foreground text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all shadow-2xs appearance-none cursor-pointer"
                    >
                      <option value="">
                        — Select Bank or Payment Channel —
                      </option>
                      {manualMethods.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} ({m.method_type === 'TELEBIRR' ? 'Telebirr Mobile Wallet' : 'Ethiopian Bank Transfer'})
                        </option>
                      ))}
                    </select>
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 text-muted-foreground">
                      <ChevronDown className="w-4 h-4" />
                    </div>
                  </div>
                )}
              </div>

              {/* Organization Account Details Card: displayed after user selects a specific bank/wallet */}
              {activeMethod ? (
                <div className="p-4 rounded-xl border border-primary/30 bg-primary/5 space-y-3 animate-in fade-in duration-200">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="p-2 rounded-lg bg-primary/10 text-primary shrink-0">
                        {getMethodIcon(activeMethod.method_type)}
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-bold tracking-wider text-primary block">
                          {activeMethod.method_type === 'TELEBIRR' ? 'Official Telebirr Wallet' : 'Official Ethiopian Bank Account'}
                        </span>
                        <h5 className="text-xs font-bold text-foreground">
                          {activeMethod.name}
                        </h5>
                      </div>
                    </div>
                    <Badge variant="outline" className="text-[10px] font-mono uppercase">
                      {activeMethod.code}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {activeMethod.account_name && (
                      <div className="bg-card/90 p-2.5 rounded-lg border border-border/60">
                        <span className="text-muted-foreground text-[10px] block font-medium">
                          Beneficiary / Organization Name
                        </span>
                        <span className="font-semibold text-foreground mt-0.5 block truncate" title={activeMethod.account_name}>
                          {activeMethod.account_name}
                        </span>
                      </div>
                    )}

                    {activeMethod.account_number && (
                      <div className="bg-card/90 p-2.5 rounded-lg border border-border/60 flex flex-col justify-between">
                        <span className="text-muted-foreground text-[10px] block font-medium">
                          {activeMethod.method_type === 'TELEBIRR'
                            ? 'Telebirr Wallet / Merchant No.'
                            : 'Organization Account Number'}
                        </span>
                        <div className="flex items-center justify-between gap-1.5 mt-0.5">
                          <span className="font-mono font-extrabold text-sm text-foreground tracking-wide">
                            {activeMethod.account_number}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyAccount(activeMethod.id, activeMethod.account_number)}
                            className="inline-flex items-center gap-1 text-[11px] text-primary hover:text-primary/80 font-semibold px-2 py-0.5 rounded hover:bg-primary/10 transition-colors shrink-0"
                            title="Copy account number"
                          >
                            {copiedId === activeMethod.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-500" />
                                <span className="text-emerald-600 dark:text-emerald-400 font-bold">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {activeMethod.instructions && (
                    <div className="p-2.5 rounded-lg bg-card/60 border border-border/40 text-xs text-muted-foreground leading-relaxed">
                      <span className="font-semibold text-foreground block text-[11px] mb-0.5">
                        Payment & Deposit Instructions:
                      </span>
                      {activeMethod.instructions}
                    </div>
                  )}
                </div>
              ) : (
                /* Prompt shown when no bank or wallet is selected yet */
                <div className="p-4 rounded-xl border border-dashed border-border/80 bg-muted/20 text-center space-y-1.5">
                  <Building2 className="w-6 h-6 text-muted-foreground mx-auto opacity-50 mb-0.5" />
                  <p className="text-xs font-semibold text-foreground">
                    Please select a bank or mobile wallet above
                  </p>
                  <p className="text-[11px] text-muted-foreground max-w-sm mx-auto">
                    Choose Commercial Bank of Ethiopia (CBE), Awash, or Telebirr from the dropdown to display the official organization account number and deposit instructions.
                  </p>
                </div>
              )}

              {/* Reference & Remarks Fields */}
              <div className="space-y-3">
                <div className="space-y-1">
                  <label
                    htmlFor={bankRefInputId}
                    className="text-xs font-medium text-foreground flex items-center justify-between"
                  >
                    <span>Bank / Telebirr Reference (FT Number or TX ID)</span>
                    <span className="text-[10px] text-muted-foreground">Optional</span>
                  </label>
                  <Input
                    id={bankRefInputId}
                    placeholder="e.g. FT261019ABCD or TB-987654321"
                    value={bankReference}
                    onChange={(e) => setBankReference(e.target.value)}
                    className="h-8 text-xs bg-background"
                  />
                  <p className="text-[10px] text-muted-foreground">
                    Helps finance staff immediately locate and reconcile your transfer.
                  </p>
                </div>

                {/* Receipt Slip File Upload */}
                <div className="space-y-1">
                  <label
                    htmlFor={fileInputId}
                    className="text-xs font-medium text-foreground flex items-center justify-between"
                  >
                    <span>Upload Proof-of-Payment Slip</span>
                    <span className="text-[10px] text-muted-foreground">PDF / JPG / PNG (Max 10MB)</span>
                  </label>

                  <label
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={handleDrop}
                    className={`flex flex-col items-center justify-center p-4 border-2 border-dashed rounded-lg cursor-pointer transition-colors ${
                      receiptFile
                        ? 'border-emerald-500/50 bg-emerald-500/5'
                        : 'border-border/80 hover:border-primary/50 bg-muted/10'
                    }`}
                  >
                    {receiptFile ? (
                      <div className="flex items-center gap-2 text-xs">
                        <FileCheck className="w-5 h-5 text-emerald-500 shrink-0" />
                        <div className="text-left">
                          <span className="font-semibold text-foreground block truncate max-w-[260px]">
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
                          Click to select or drag & drop deposit slip
                        </div>
                        <div className="text-[10px] text-muted-foreground">
                          PDF, PNG, JPG or WEBP up to 10MB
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

                {/* Remarks/Notes */}
                <div className="space-y-1">
                  <label
                    htmlFor={notesInputId}
                    className="text-xs font-medium text-foreground flex items-center justify-between"
                  >
                    <span>Remarks / Depositor Name</span>
                    <span className="text-[10px] text-muted-foreground">Optional</span>
                  </label>
                  <Input
                    id={notesInputId}
                    placeholder="e.g. Paid by Abebe Kebede on behalf of company"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="h-8 text-xs bg-background"
                  />
                </div>
              </div>

              {/* Policy Invariant Banner */}
              <div className="flex items-center gap-2 p-3 rounded-lg bg-blue-500/10 border border-blue-500/20 text-xs text-blue-800 dark:text-blue-300">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>
                  All manual payments enter a Pending state and are activated after administrative audit verification.
                </span>
              </div>

              {/* Error Message */}
              {errorMsg && (
                <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>{errorMsg}</div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between p-4 border-t border-border bg-muted/10 shrink-0">
              <Button
                type="button"
                variant="outline"
                onClick={handleResetAndClose}
                disabled={initiateMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={initiateMutation.isPending || !currentMethodId}
                className="gap-1.5"
              >
                {initiateMutation.isPending ? (
                  'Submitting Payment...'
                ) : (
                  <>
                    <Upload className="w-3.5 h-3.5" />
                    Submit Manual Payment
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
