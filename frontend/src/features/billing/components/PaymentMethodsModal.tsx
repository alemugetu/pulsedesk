/**
 * Payment Methods & Transfer Instructions Modal.
 * Startup Capability 04 — Phase 04A.
 * Displays dynamically platform-administered Ethiopian bank accounts and instructions.
 */

import { ArrowRight, Building2, Check, Copy, CreditCard, Info, PhoneCall, X } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { usePaymentMethods } from '../hooks/useBilling';
import type { PaymentMethodConfig } from '../types/billing.types';

interface PaymentMethodsModalProps {
  isOpen: boolean;
  onClose: () => void;
  organizationId: string;
  onSelectMethod?: (method: PaymentMethodConfig) => void;
}

export function PaymentMethodsModal({
  isOpen,
  onClose,
  organizationId,
  onSelectMethod,
}: PaymentMethodsModalProps) {
  const { data: methods = [], isLoading } = usePaymentMethods(organizationId);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (!isOpen) return null;

  const copyAccount = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const getMethodIcon = (type: string) => {
    switch (type) {
      case 'BANK_TRANSFER':
        return <Building2 className="w-5 h-5 text-primary" />;
      case 'TELEBIRR':
        return <PhoneCall className="w-5 h-5 text-emerald-500" />;
      default:
        return <CreditCard className="w-5 h-5 text-blue-500" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="w-full max-w-2xl bg-card border border-border rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
        role="dialog"
        aria-labelledby="payment-methods-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border bg-card">
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-lg bg-primary/10 text-primary">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h3 id="payment-methods-title" className="text-lg font-bold text-foreground">
                Payment Options & Transfer Instructions
              </h3>
              <p className="text-xs text-muted-foreground">
                Direct Ethiopian bank transfers, Telebirr merchant payment, and online gateways
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          <div className="p-3 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-700 dark:text-blue-300 text-xs flex items-start gap-2">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              When making a manual bank or Telebirr transfer, always include your organization name or
              the generated <span className="font-semibold font-mono">PD-TX-XXXX</span> transaction reference
              in the deposit slip/remark.
            </div>
          </div>

          {isLoading ? (
            <div className="text-center py-8 text-sm text-muted-foreground">
              Loading payment channels...
            </div>
          ) : methods.length === 0 ? (
            <div className="text-center py-8 text-sm text-muted-foreground">
              No active payment methods currently configured.
            </div>
          ) : (
            <div className="space-y-3">
              {methods.map((method: PaymentMethodConfig) => (
                <div
                  key={method.id}
                  className="p-4 rounded-xl border border-border bg-card hover:border-primary/40 transition-colors space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <div className="p-2 rounded-lg bg-muted/60 border border-border">
                        {getMethodIcon(method.method_type)}
                      </div>
                      <div>
                        <h4 className="font-semibold text-foreground text-sm">
                          {method.name}
                        </h4>
                        <span className="text-xs text-muted-foreground">
                          {method.method_type_display}
                        </span>
                      </div>
                    </div>
                    <Badge variant="outline" className="text-xs">
                      {method.code.toUpperCase()}
                    </Badge>
                  </div>

                  {/* Account Details if present */}
                  {(method.account_name || method.account_number) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs bg-muted/30 p-2.5 rounded-lg border border-border/50">
                      {method.account_name && (
                        <div>
                          <span className="text-muted-foreground block text-[11px]">
                            Account Name
                          </span>
                          <span className="font-medium text-foreground">
                            {method.account_name}
                          </span>
                        </div>
                      )}
                      {method.account_number && (
                        <div>
                          <span className="text-muted-foreground block text-[11px]">
                            Account / Merchant ID
                          </span>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="font-mono font-bold text-foreground">
                              {method.account_number}
                            </span>
                            <button
                              type="button"
                              onClick={() => copyAccount(method.id, method.account_number)}
                              className="text-muted-foreground hover:text-foreground p-0.5"
                              title="Copy account number"
                            >
                              {copiedId === method.id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-500" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Instructions */}
                  {method.instructions && (
                    <div className="text-xs text-muted-foreground leading-relaxed pl-1">
                      {method.instructions}
                    </div>
                  )}

                  {/* Direct Pay Action */}
                  {onSelectMethod &&
                    (method.method_type === 'BANK_TRANSFER' ||
                      method.method_type === 'TELEBIRR') && (
                      <div className="pt-1 flex justify-end">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            onClose();
                            onSelectMethod(method);
                          }}
                          className="text-xs h-7 gap-1 border-primary/30 hover:bg-primary/10"
                        >
                          {method.method_type === 'TELEBIRR'
                            ? 'Pay via Telebirr'
                            : 'Pay via this Bank'}
                          <ArrowRight className="w-3 h-3 text-primary" />
                        </Button>
                      </div>
                    )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end p-4 border-t border-border bg-muted/10">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}
