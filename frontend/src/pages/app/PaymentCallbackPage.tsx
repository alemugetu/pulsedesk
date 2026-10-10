/**
 * Chapa Return & Payment Verification Callback Page.
 * Startup Capability 04 — Phase 04B: Chapa Integration.
 * 
 * Verifies transaction with backend server-side and activates subscription (Rule 1).
 */

import { AlertCircle, ArrowRight, CheckCircle2, FileText, Hash, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardContent } from '../../components/ui/Card';
import { useVerifyChapaPayment } from '../../features/billing/hooks/useBilling';
import type { PaymentTransactionDetail } from '../../features/billing/types/billing.types';
import { useOptionalOrganizationContext } from '../../features/organizations/context/organizationContextDef';

export function PaymentCallbackPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const txRef = searchParams.get('tx_ref');
  const queryOrgId = searchParams.get('org_id');

  const orgContext = useOptionalOrganizationContext();
  const activeOrgId = queryOrgId || orgContext?.currentOrganization?.id;

  const verifyMutation = useVerifyChapaPayment(activeOrgId);
  const [verifiedTx, setVerifiedTx] = useState<PaymentTransactionDetail | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const hasTriggeredRef = useRef(false);

  const performVerification = useCallback(async () => {
    if (!txRef) {
      setErrorMsg('No transaction reference found in callback parameters.');
      return;
    }
    setErrorMsg(null);
    try {
      const res = await verifyMutation.mutateAsync(txRef);
      setVerifiedTx(res);
    } catch (err: unknown) {
      const errorObj = err as { detail?: string; message?: string };
      setErrorMsg(
        errorObj?.detail ||
        errorObj?.message ||
        'Server-side payment verification could not be completed. Please contact support.'
      );
    }
  }, [txRef, verifyMutation]);

  useEffect(() => {
    if (!hasTriggeredRef.current && txRef && activeOrgId) {
      hasTriggeredRef.current = true;
      performVerification();
    }
  }, [txRef, activeOrgId, performVerification]);

  return (
    <div className="min-h-[75vh] flex items-center justify-center p-4">
      <Card className="w-full max-w-lg border-border shadow-xl overflow-hidden">
        <CardContent className="p-8 text-center space-y-6">
          {/* State 1: Verifying */}
          {verifyMutation.isPending && (
            <div className="space-y-4 py-8">
              <div className="relative mx-auto w-16 h-16 flex items-center justify-center">
                <div className="absolute inset-0 rounded-full border-4 border-primary/20 animate-ping opacity-75" />
                <div className="w-16 h-16 rounded-full border-4 border-primary border-t-transparent animate-spin flex items-center justify-center">
                  <Loader2 className="w-8 h-8 text-primary" />
                </div>
              </div>
              <div className="space-y-1">
                <h2 className="text-xl font-bold text-foreground">
                  Verifying Payment with Chapa
                </h2>
                <p className="text-xs text-muted-foreground max-w-xs mx-auto">
                  Validating settlement directly with the payment gateway server-side...
                </p>
                {txRef && (
                  <p className="text-[11px] font-mono text-muted-foreground/80 pt-1">
                    Ref: {txRef}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* State 2: Verified Success */}
          {!verifyMutation.isPending && verifiedTx && verifiedTx.status === 'SUCCESSFUL' && (
            <div className="space-y-5 animate-in fade-in duration-300">
              <div className="w-16 h-16 mx-auto rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <CheckCircle2 className="w-10 h-10" />
              </div>

              <div className="space-y-1">
                <Badge variant="success" className="text-xs px-2.5 py-0.5">
                  Payment Confirmed
                </Badge>
                <h2 className="text-2xl font-extrabold text-foreground tracking-tight pt-1">
                  Subscription Activated!
                </h2>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                  Your commercial plan tier has been successfully upgraded and activated.
                </p>
              </div>

              {/* Settlement Summary Card */}
              <div className="p-4 rounded-xl bg-muted/40 border border-border text-left space-y-2 text-xs">
                <div className="flex justify-between items-center py-1 border-b border-border/50">
                  <span className="text-muted-foreground flex items-center gap-1">
                    <Hash className="w-3.5 h-3.5" /> Plan Tier
                  </span>
                  <span className="font-bold text-foreground">
                    {verifiedTx.plan_name} ({verifiedTx.billing_cycle?.toLowerCase()})
                  </span>
                </div>

                <div className="flex justify-between items-center py-1 border-b border-border/50">
                  <span className="text-muted-foreground flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" /> Reference
                  </span>
                  <span className="font-mono font-medium text-foreground">
                    {verifiedTx.tx_ref}
                  </span>
                </div>

                <div className="flex justify-between items-center py-1 border-b border-border/50">
                  <span className="text-muted-foreground">Amount Paid</span>
                  <span className="font-extrabold text-sm text-foreground">
                    {Number(verifiedTx.amount).toLocaleString()} {verifiedTx.currency}
                  </span>
                </div>

                {verifiedTx.invoice_number && (
                  <div className="flex justify-between items-center py-1">
                    <span className="text-muted-foreground flex items-center gap-1">
                      <FileText className="w-3.5 h-3.5" /> Invoice Number
                    </span>
                    <span className="font-mono text-primary font-semibold">
                      {verifiedTx.invoice_number}
                    </span>
                  </div>
                )}
              </div>

              <div className="pt-2 flex flex-col sm:flex-row gap-2 justify-center">
                <Button
                  onClick={() => navigate('/app/settings')}
                  className="gap-1.5 w-full sm:w-auto"
                >
                  View Subscription Settings
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}

          {/* State 3: Failure or Error */}
          {!verifyMutation.isPending && (errorMsg || (verifiedTx && verifiedTx.status !== 'SUCCESSFUL')) && (
            <div className="space-y-5 animate-in fade-in duration-300">
              <div className="w-16 h-16 mx-auto rounded-full bg-destructive/10 border border-destructive/20 text-destructive flex items-center justify-center">
                <AlertCircle className="w-10 h-10" />
              </div>

              <div className="space-y-1">
                <Badge variant="error" className="text-xs">
                  Payment Verification Failed
                </Badge>
                <h2 className="text-xl font-bold text-foreground pt-1">
                  Could Not Verify Payment
                </h2>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                  {errorMsg ||
                    verifiedTx?.failure_reason ||
                    'Payment was cancelled or rejected by the gateway.'}
                </p>
                {txRef && (
                  <p className="text-[11px] font-mono text-muted-foreground pt-1">
                    Reference: {txRef}
                  </p>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-2 justify-center pt-2">
                <Button
                  variant="outline"
                  onClick={performVerification}
                  disabled={verifyMutation.isPending}
                  className="gap-1.5 text-xs"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry Verification
                </Button>
                <Button
                  onClick={() => navigate('/app/settings')}
                  className="text-xs"
                >
                  Return to Settings
                </Button>
              </div>
            </div>
          )}

          {/* State 4: Missing txRef entirely */}
          {!txRef && (
            <div className="space-y-4 py-4">
              <AlertCircle className="w-12 h-12 text-muted-foreground mx-auto" />
              <h3 className="text-base font-bold text-foreground">
                Invalid Return Link
              </h3>
              <p className="text-xs text-muted-foreground">
                No transaction reference was provided in the URL parameters.
              </p>
              <Button onClick={() => navigate('/app/settings')} className="mt-2 text-xs">
                Back to Settings
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
