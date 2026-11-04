/**
 * Billing History Card for Tenant Organization Settings.
 * Startup Capability 04 — Phase 04A: Billing & Payment Foundation.
 */

import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  FileText,
  Receipt,
  Search,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../components/ui/Card';
import { Input } from '../../../components/ui/Input';
import { Loading } from '../../../components/ui/Loading';
import { downloadTenantReceipt } from '../api/billingApi';
import { useAvailablePlans, useBillingHistory } from '../hooks/useBilling';
import type { PaymentTransaction, PaymentTransactionStatus } from '../types/billing.types';
import { useTenantSubscription } from '../../subscriptions';
import { ChapaCheckoutModal } from './ChapaCheckoutModal';
import { InvoiceDetailModal } from './InvoiceDetailModal';
import { ManualPaymentModal } from './ManualPaymentModal';
import { PaymentDetailModal } from './PaymentDetailModal';
import { PaymentMethodsModal } from './PaymentMethodsModal';
import { ReceiptUploadModal } from './ReceiptUploadModal';

interface BillingHistoryCardProps {
  organizationId: string;
  organizationName?: string;
}

export function BillingHistoryCard({
  organizationId,
  organizationName,
}: BillingHistoryCardProps) {
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedTx, setSelectedTx] = useState<PaymentTransaction | null>(null);
  const [selectedInvoiceTx, setSelectedInvoiceTx] = useState<PaymentTransaction | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [isMethodsOpen, setIsMethodsOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [selectedReceiptTx, setSelectedReceiptTx] = useState<PaymentTransaction | null>(null);
  const [selectedMethodId, setSelectedMethodId] = useState<string | undefined>(undefined);

  const { entitlements } = useTenantSubscription(organizationId);
  const { data: availablePlans = [] } = useAvailablePlans(organizationId);

  const targetPlan =
    (entitlements?.plan && Number(entitlements.plan.price_monthly) > 0
      ? entitlements.plan
      : availablePlans.find((p) => Number(p.price_monthly) > 0)) ||
    entitlements?.plan ||
    null;

  const queryParams = useMemo(() => {
    return {
      status: statusFilter === 'ALL' ? undefined : statusFilter,
      search: searchQuery.trim() || undefined,
    };
  }, [statusFilter, searchQuery]);

  const { data: transactions = [], isLoading, error } = useBillingHistory(
    organizationId,
    queryParams
  );

  const handleOpenDetail = (tx: PaymentTransaction) => {
    setSelectedTx(tx);
    setIsDetailOpen(true);
  };

  const getStatusBadge = (status: PaymentTransactionStatus) => {
    switch (status) {
      case 'SUCCESSFUL':
        return (
          <Badge variant="success" className="text-xs flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" />
            Paid
          </Badge>
        );
      case 'PROCESSING':
        return (
          <Badge variant="secondary" className="text-xs flex items-center gap-1">
            <Clock className="w-3 h-3" />
            Processing
          </Badge>
        );
      case 'PENDING':
        return (
          <Badge variant="warning" className="text-xs flex items-center gap-1">
            <Clock className="w-3 h-3" />
            Pending
          </Badge>
        );
      case 'FAILED':
      case 'REJECTED':
        return (
          <Badge variant="error" className="text-xs flex items-center gap-1">
            <ShieldAlert className="w-3 h-3" />
            {status === 'REJECTED' ? 'Rejected' : 'Failed'}
          </Badge>
        );
      case 'CANCELLED':
        return (
          <Badge variant="outline" className="text-xs flex items-center gap-1">
            <X className="w-3 h-3" />
            Cancelled
          </Badge>
        );
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const getMethodBadge = (tx: PaymentTransaction) => {
    const label = tx.payment_method_name || tx.payment_method_type;
    return (
      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground font-medium">
        <CreditCard className="w-3.5 h-3.5 text-muted-foreground/70" />
        {label}
      </span>
    );
  };

  return (
    <>
      <Card className="border-border shadow-sm">
        <CardHeader className="pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center space-x-2">
                <Receipt className="w-5 h-5 text-primary" />
                <CardTitle className="text-xl font-bold tracking-tight text-foreground">
                  Billing & Payment History
                </CardTitle>
                <Badge variant="secondary" className="text-xs font-mono">
                  {transactions.length}
                </Badge>
              </div>
              <CardDescription className="text-xs text-muted-foreground">
                Audit trail of commercial subscription charges, bank settlements, and invoices
              </CardDescription>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
              {targetPlan && Number(targetPlan.price_monthly) > 0 && (
                <>
                  <Button
                    size="sm"
                    onClick={() => {
                      setSelectedMethodId(undefined);
                      setIsManualModalOpen(true);
                    }}
                    className="gap-1.5 text-xs bg-primary hover:bg-primary/90 text-primary-foreground font-medium"
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    Bank Transfer / Telebirr
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => setIsCheckoutOpen(true)}
                    className="gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-medium"
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    Pay with Chapa
                  </Button>
                </>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsMethodsOpen(true)}
                className="gap-1.5 text-xs"
              >
                <Building2 className="w-4 h-4 text-primary" />
                Bank & Payment Details
              </Button>
            </div>
          </div>

          {/* Filters & Search Toolbar */}
          <div className="pt-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by transaction reference..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 h-8 text-xs w-full bg-background"
              />
            </div>

            {/* Status Tabs */}
            <div className="flex items-center gap-1 bg-muted/40 p-0.5 rounded-lg border border-border/60 self-start sm:self-auto overflow-x-auto max-w-full">
              {[
                { label: 'All', value: 'ALL' },
                { label: 'Successful', value: 'SUCCESSFUL' },
                { label: 'Pending', value: 'PENDING' },
                { label: 'Failed', value: 'FAILED' },
              ].map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setStatusFilter(tab.value)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    statusFilter === tab.value
                      ? 'bg-card text-foreground shadow-sm font-semibold'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-0">
          {isLoading ? (
            <div className="py-12 flex justify-center items-center">
              <Loading text="Loading billing records..." />
            </div>
          ) : error ? (
            <div className="py-8 text-center text-sm text-destructive flex items-center justify-center gap-2">
              <AlertCircle className="w-4 h-4" />
              Failed to load billing history. Please refresh or try again.
            </div>
          ) : transactions.length === 0 ? (
            <div className="py-12 text-center rounded-lg border border-dashed border-border/80 bg-muted/10 space-y-2">
              <FileText className="w-8 h-8 text-muted-foreground mx-auto stroke-1" />
              <div className="text-sm font-medium text-foreground">
                No billing transactions recorded
              </div>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                Payment history, receipt verifications, and invoices will appear here once transactions are processed.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/40 border-b border-border text-muted-foreground uppercase tracking-wider font-semibold">
                  <tr>
                    <th className="py-3 px-4">Reference</th>
                    <th className="py-3 px-4">Plan & Cycle</th>
                    <th className="py-3 px-4">Amount</th>
                    <th className="py-3 px-4">Channel</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Invoice</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60 bg-card">
                  {transactions.map((tx) => (
                    <tr
                      key={tx.id}
                      className="hover:bg-muted/30 transition-colors group"
                    >
                      <td className="py-3 px-4 font-mono font-medium text-foreground">
                        {tx.tx_ref}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-foreground">
                          {tx.plan_name}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {tx.billing_cycle?.toLowerCase()} cycle
                        </div>
                      </td>
                      <td className="py-3 px-4 font-semibold text-foreground">
                        {Number(tx.amount).toLocaleString()} {tx.currency}
                      </td>
                      <td className="py-3 px-4">{getMethodBadge(tx)}</td>
                      <td className="py-3 px-4">{getStatusBadge(tx.status)}</td>
                      <td className="py-3 px-4">
                        {tx.invoice_number ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedInvoiceTx(tx);
                              setIsInvoiceModalOpen(true);
                            }}
                            className="font-mono text-[11px] font-semibold text-primary hover:underline inline-flex items-center gap-1 group/inv cursor-pointer"
                            title="View official invoice"
                          >
                            <FileText className="w-3.5 h-3.5 text-primary/70 group-hover/inv:text-primary shrink-0" />
                            <span>{tx.invoice_number}</span>
                          </button>
                        ) : (
                          <span className="text-muted-foreground text-[11px]">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-muted-foreground whitespace-nowrap">
                        {new Date(tx.created_at).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          {Boolean(tx.invoice_number) && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setSelectedInvoiceTx(tx);
                                setIsInvoiceModalOpen(true);
                              }}
                              className="h-7 px-2 text-xs gap-1 text-primary hover:text-primary/80"
                              title="View formal tax invoice"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              Invoice
                            </Button>
                          )}
                          {tx.status === 'PENDING' && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setSelectedReceiptTx(tx);
                                setIsReceiptModalOpen(true);
                              }}
                              className="h-7 px-2 text-xs gap-1 text-amber-600 dark:text-amber-400 hover:text-amber-700"
                              title={tx.receipt_url ? 'Replace receipt slip' : 'Upload receipt slip'}
                            >
                              <Upload className="w-3.5 h-3.5" />
                              {tx.receipt_url ? 'Slip' : 'Upload Slip'}
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleOpenDetail(tx)}
                            className="h-7 px-2 text-xs gap-1 text-muted-foreground hover:text-foreground"
                            title="View details"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            View
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Transaction Detail Modal */}
      <PaymentDetailModal
        isOpen={isDetailOpen}
        onClose={() => setIsDetailOpen(false)}
        transaction={selectedTx}
        organizationId={organizationId}
        organizationName={organizationName}
        onOpenReceiptUpload={(tx) => {
          setSelectedReceiptTx(tx);
          setIsReceiptModalOpen(true);
        }}
      />

      {/* Payment Methods & Instructions Modal */}
      <PaymentMethodsModal
        isOpen={isMethodsOpen}
        onClose={() => setIsMethodsOpen(false)}
        organizationId={organizationId}
        onSelectMethod={(method) => {
          setSelectedMethodId(method.id);
          setIsManualModalOpen(true);
        }}
      />

      {/* Manual Bank Transfer / Telebirr Modal */}
      {targetPlan && (
        <ManualPaymentModal
          isOpen={isManualModalOpen}
          onClose={() => setIsManualModalOpen(false)}
          organizationId={organizationId}
          plan={targetPlan}
          initialMethodId={selectedMethodId}
        />
      )}

      {/* Receipt Slip Upload Modal */}
      <ReceiptUploadModal
        isOpen={isReceiptModalOpen}
        onClose={() => {
          setIsReceiptModalOpen(false);
          setSelectedReceiptTx(null);
        }}
        organizationId={organizationId}
        transaction={selectedReceiptTx}
      />

      {/* Chapa Online Checkout Modal */}
      {targetPlan && (
        <ChapaCheckoutModal
          isOpen={isCheckoutOpen}
          onClose={() => setIsCheckoutOpen(false)}
          organizationId={organizationId}
          plan={targetPlan}
        />
      )}

      {/* Formal Tax Invoice Modal */}
      <InvoiceDetailModal
        isOpen={isInvoiceModalOpen}
        onClose={() => {
          setIsInvoiceModalOpen(false);
          setSelectedInvoiceTx(null);
        }}
        transaction={selectedInvoiceTx}
        organizationName={organizationName}
        onDownloadReceiptSlip={() => {
          if (selectedInvoiceTx?.receipt_url) {
            downloadTenantReceipt(
              organizationId,
              selectedInvoiceTx.id,
              selectedInvoiceTx.receipt_original_name
            );
          }
        }}
      />
    </>
  );
}
