/**
 * Platform Payment Method Configuration Modal.
 * Startup Capability 04: Platform Control Side Payment Administration.
 * Allows platform administrators to dynamically add or edit Ethiopian bank accounts,
 * Telebirr mobile wallet numbers, and online payment channels.
 */

import { AlertCircle, Building2, Check, CreditCard, PhoneCall, X } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';
import {
  useCreatePlatformPaymentMethod,
  useUpdatePlatformPaymentMethod,
} from '../hooks/useBilling';
import type { PaymentMethodConfig, PaymentMethodType } from '../types/billing.types';

interface PlatformPaymentMethodModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialConfig?: PaymentMethodConfig | null;
}

const METHOD_TYPE_OPTIONS = [
  { value: 'BANK_TRANSFER', label: 'Ethiopian Bank Transfer (CBE, Awash, BOA, etc.)' },
  { value: 'TELEBIRR', label: 'Telebirr Mobile Wallet / Merchant Payment' },
  { value: 'CHAPA', label: 'Chapa Hosted Online Gateway' },
];

function PlatformPaymentMethodDialog({
  onClose,
  initialConfig,
}: Omit<PlatformPaymentMethodModalProps, 'isOpen'>) {
  const isEditing = Boolean(initialConfig);

  const [name, setName] = useState(initialConfig?.name || '');
  const [code, setCode] = useState(initialConfig?.code || '');
  const [methodType, setMethodType] = useState<PaymentMethodType>(
    initialConfig?.method_type || 'BANK_TRANSFER'
  );
  const [accountName, setAccountName] = useState(
    initialConfig?.account_name || 'PulseDesk Technologies PLC'
  );
  const [accountNumber, setAccountNumber] = useState(
    initialConfig?.account_number || ''
  );
  const [instructions, setInstructions] = useState(
    initialConfig?.instructions || ''
  );
  const [displayOrder, setDisplayOrder] = useState<number>(
    initialConfig?.display_order ?? 1
  );
  const [isActive, setIsActive] = useState<boolean>(
    initialConfig?.is_active ?? true
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const nameInputId = useId();
  const codeInputId = useId();
  const accNameInputId = useId();
  const accNumInputId = useId();
  const orderInputId = useId();
  const instructionsId = useId();
  const activeCheckboxId = useId();

  const createMutation = useCreatePlatformPaymentMethod();
  const updateMutation = useUpdatePlatformPaymentMethod();

  const isPending = createMutation.isPending || updateMutation.isPending;

  // Auto-generate slug code from name when creating a new method
  const handleNameChange = (val: string) => {
    setName(val);
    if (!isEditing && !code) {
      const slug = val
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)+/g, '');
      setCode(slug);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedName = name.trim();
    const trimmedCode = code.trim().toLowerCase();
    const trimmedAccNum = accountNumber.trim();

    if (!trimmedName) {
      setErrorMsg('Please enter a display name for the payment channel.');
      return;
    }

    if (!trimmedCode) {
      setErrorMsg('Please enter a unique identifier code/slug.');
      return;
    }

    if ((methodType === 'BANK_TRANSFER' || methodType === 'TELEBIRR') && !trimmedAccNum) {
      setErrorMsg(
        methodType === 'TELEBIRR'
          ? 'Please enter the Telebirr phone number or merchant shortcode.'
          : 'Please enter the bank account number.'
      );
      return;
    }

    try {
      if (isEditing && initialConfig) {
        await updateMutation.mutateAsync({
          configId: initialConfig.id,
          data: {
            name: trimmedName,
            method_type: methodType,
            account_name: accountName.trim(),
            account_number: trimmedAccNum,
            instructions: instructions.trim(),
            display_order: Number(displayOrder) || 0,
            is_active: isActive,
          },
        });
      } else {
        await createMutation.mutateAsync({
          code: trimmedCode,
          name: trimmedName,
          method_type: methodType,
          account_name: accountName.trim(),
          account_number: trimmedAccNum,
          instructions: instructions.trim(),
          display_order: Number(displayOrder) || 0,
          is_active: isActive,
        });
      }
      onClose();
    } catch (err: unknown) {
      const errorObj = err as {
        detail?: string;
        message?: string;
        code?: string[];
        account_number?: string[];
      };
      const msg =
        errorObj.detail ||
        errorObj.code?.[0] ||
        errorObj.account_number?.[0] ||
        errorObj.message ||
        'Failed to save payment channel. Please try again.';
      setErrorMsg(msg);
    }
  };

  const getMethodIcon = () => {
    switch (methodType) {
      case 'TELEBIRR':
        return <PhoneCall className="w-5 h-5 text-emerald-500" />;
      case 'CHAPA':
        return <CreditCard className="w-5 h-5 text-purple-500" />;
      default:
        return <Building2 className="w-5 h-5 text-primary" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="w-full max-w-lg bg-card border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        role="dialog"
        aria-labelledby="platform-payment-modal-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border bg-muted/20 shrink-0">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
              {getMethodIcon()}
            </div>
            <div>
              <h3 id="platform-payment-modal-title" className="text-base font-bold text-foreground">
                {isEditing ? 'Edit Payment Channel' : 'Add Bank or Wallet Channel'}
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                {isEditing
                  ? 'Update account numbers, instructions, or active status'
                  : 'Configure dynamic Ethiopian bank accounts or Telebirr wallets'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div className="p-5 space-y-4 overflow-y-auto flex-1">
            {errorMsg && (
              <div className="p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="font-medium">{errorMsg}</div>
              </div>
            )}

            {/* Method Type Selector */}
            <div>
              <Select
                label="Channel Category"
                options={METHOD_TYPE_OPTIONS}
                value={methodType}
                onChange={(e) => setMethodType(e.target.value as PaymentMethodType)}
                fullWidth
              />
            </div>

            {/* Channel Display Name */}
            <div className="space-y-1">
              <label htmlFor={nameInputId} className="text-xs font-semibold text-foreground flex items-center justify-between">
                <span>Display Name</span>
                <span className="text-[11px] text-muted-foreground font-normal">e.g. Commercial Bank of Ethiopia (CBE)</span>
              </label>
              <Input
                id={nameInputId}
                required
                placeholder="e.g. Commercial Bank of Ethiopia (CBE) or Telebirr SuperApp"
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                className="h-10 text-xs bg-background"
              />
            </div>

            {/* Unique Code Slug */}
            <div className="space-y-1">
              <label htmlFor={codeInputId} className="text-xs font-semibold text-foreground flex items-center justify-between">
                <span>Unique Code Slug</span>
                <span className="text-[11px] text-muted-foreground font-normal">System identifier</span>
              </label>
              <Input
                id={codeInputId}
                required
                disabled={isEditing}
                placeholder="e.g. cbe, awash, telebirr, boa"
                value={code}
                onChange={(e) => setCode(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))}
                className="h-10 font-mono text-xs bg-background disabled:opacity-60"
              />
            </div>

            {/* Account / Beneficiary Name */}
            <div className="space-y-1">
              <label htmlFor={accNameInputId} className="text-xs font-semibold text-foreground flex items-center justify-between">
                <span>Organization Beneficiary Name</span>
                <span className="text-[11px] text-muted-foreground font-normal">Shown to customer</span>
              </label>
              <Input
                id={accNameInputId}
                placeholder="e.g. PulseDesk Technologies PLC"
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                className="h-10 text-xs bg-background"
              />
            </div>

            {/* Account Number or Wallet Number */}
            <div className="space-y-1">
              <label htmlFor={accNumInputId} className="text-xs font-semibold text-foreground flex items-center justify-between">
                <span>
                  {methodType === 'TELEBIRR'
                    ? 'Telebirr Mobile / Merchant Number'
                    : methodType === 'CHAPA'
                    ? 'Merchant Gateway ID'
                    : 'Bank Account Number'}
                </span>
                <span className="text-[11px] text-primary font-medium">1-Click Copyable</span>
              </label>
              <Input
                id={accNumInputId}
                required={methodType !== 'CHAPA'}
                placeholder={
                  methodType === 'TELEBIRR'
                    ? 'e.g. 0911000000 or merchant short code 123456'
                    : 'e.g. 1000123456789'
                }
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                className="h-10 font-mono font-bold text-sm bg-background tracking-wide"
              />
            </div>

            {/* Transfer Instructions */}
            <div className="space-y-1">
              <label htmlFor={instructionsId} className="text-xs font-semibold text-foreground flex items-center justify-between">
                <span>Payment & Deposit Instructions</span>
                <span className="text-[11px] text-muted-foreground font-normal">Step-by-step guidance</span>
              </label>
              <textarea
                id={instructionsId}
                rows={3}
                placeholder="e.g. Transfer via CBE Birr or deposit directly to CBE account 1000123456789. Include your organization reference in the remark."
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-input bg-background text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors resize-none"
              />
            </div>

            {/* Display Order & Active Toggle Grid */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="space-y-1">
                <label htmlFor={orderInputId} className="text-xs font-semibold text-foreground block">
                  Display Order
                </label>
                <Input
                  id={orderInputId}
                  type="number"
                  min={0}
                  value={displayOrder}
                  onChange={(e) => setDisplayOrder(parseInt(e.target.value, 10) || 0)}
                  className="h-10 text-xs bg-background"
                />
              </div>

              <div className="flex flex-col justify-end pb-1">
                <label
                  htmlFor={activeCheckboxId}
                  className="flex items-center gap-2 p-2.5 rounded-xl border border-border bg-muted/20 hover:bg-muted/40 transition-colors cursor-pointer"
                >
                  <input
                    type="checkbox"
                    id={activeCheckboxId}
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="h-4 w-4 rounded border-border text-primary focus:ring-primary accent-primary cursor-pointer"
                  />
                  <div className="min-w-0">
                    <span className="text-xs font-semibold text-foreground block">Active</span>
                    <span className="text-[10px] text-muted-foreground block truncate">
                      {isActive ? 'Visible in checkout' : 'Hidden from checkout'}
                    </span>
                  </div>
                </label>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between p-4 border-t border-border bg-muted/10 shrink-0">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isPending}
              className="gap-1.5 bg-primary text-primary-foreground font-semibold"
            >
              {isPending ? (
                'Saving Channel...'
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>{isEditing ? 'Save Changes' : 'Create Channel'}</span>
                </>
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function PlatformPaymentMethodModal(props: PlatformPaymentMethodModalProps) {
  if (!props.isOpen) return null;
  return (
    <PlatformPaymentMethodDialog
      key={props.initialConfig?.id || 'new'}
      onClose={props.onClose}
      initialConfig={props.initialConfig}
    />
  );
}

