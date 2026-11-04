/**
 * Platform Administration Billing Ledger Card.
 * Startup Capability 04 — Phase 04A.
 * Displays cross-tenant or org-specific payment records for platform administrators.
 */

import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  FileCheck,
  FileText,
  Receipt,
  RefreshCw,
  Search,
  ShieldAlert,
  TrendingUp,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../components/ui/Card';
import { Input } from '../../../components/ui/Input';
import { Loading } from '../../../components/ui/Loading';
import { downloadPlatformReceipt } from '../api/platformBillingApi';
import {
  usePlatformReconcileSync,
  usePlatformReconciliationSummary,
  usePlatformTransactions,
} from '../hooks/useBilling';
import type { PaymentTransaction, PlatformPaymentTransaction } from '../types/billing.types';
import { InvoiceDetailModal } from './InvoiceDetailModal';
import { PaymentDetailModal } from './PaymentDetailModal';
import { PaymentReviewModal } from './PaymentReviewModal';

interface PlatformBillingLedgerCardProps {
  organizationId?: string;
  organizationName?: string;
}

export function PlatformBillingLedgerCard({
  organizationId,
  organizationName,
}: PlatformBillingLedgerCardProps) {
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedTx, setSelectedTx] = useState<PaymentTransaction | null>(null);
  const [selectedReviewTx, setSelectedReviewTx] = useState<PlatformPaymentTransaction | null>(null);
  const [selectedInvoiceTx, setSelectedInvoiceTx] = useState<PlatformPaymentTransaction | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [isReviewOpen, setIsReviewOpen] = useState(false);
  const [syncOutcome, setSyncOutcome] = useState<{
    checked: number;
    settled: number;
    failed: number;
    expired: number;
    still_pending: number;
  } | null>(null);

  const reconcileMutation = usePlatformReconcileSync();

  const handleReconcileSync = async () => {
    try {
      const res = await reconcileMutation.mutateAsync({ older_than_minutes: 1 });
      setSyncOutcome({
        checked: res.checked,
        settled: res.settled,
        failed: res.failed,
        expired: res.expired,
        still_pending: res.still_pending,
      });
    } catch {
      // Error handled by mutation
    }
  };

  const { data: transactions = [], isLoading, error } = usePlatformTransactions({
    organization_id: organizationId,
    status: statusFilter === 'ALL' ? undefined : statusFilter,
    search: searchQuery.trim() || undefined,
  });

  const { data: reconciliation } = usePlatformReconciliationSummary(organizationId);

  const handleOpenDetail = (tx: PlatformPaymentTransaction) => {
    setSelectedTx(tx);
    setIsDetailOpen(true);
  };

  const handleOpenReview = (tx: PlatformPaymentTransaction) => {
    setSelectedReviewTx(tx);
    setIsReviewOpen(true);
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'SUCCESSFUL':
        return (
          <Badge variant="success" className="text-xs flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" />
            Successful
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

  return (
    <>
      <div className="space-y-4">
        {/* Reconciliation Settlement Summary Cards */}
        {reconciliation && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 rounded-xl border border-border bg-card shadow-sm space-y-1">
              <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-primary" /> Settled Revenue
              </span>
              <div className="text-2xl font-black text-foreground">
                {Number(reconciliation.total_revenue).toLocaleString()} {reconciliation.currency}
              </div>
              <p className="text-[11px] text-muted-foreground">
                Total commercial subscription volume
              </p>
            </div>

            <div className="p-4 rounded-xl border border-border bg-card shadow-sm space-y-1">
              <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" /> Pending Verification
              </span>
              <div className="text-2xl font-black text-amber-600 dark:text-amber-400">
                {reconciliation.pending_count}
              </div>
              <p className="text-[11px] text-muted-foreground">
                Manual receipts requiring finance approval
              </p>
            </div>

            <div className="p-4 rounded-xl border border-border bg-card shadow-url space-y-1">
              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" /> Settled Payments
              </span>
              <div className="text-2xl font-black text-foreground">
                {reconciliation.successful_count}
              </div>
              <p className="text-[11px] text-muted-foreground">
                Active verified subscriptions
              </p>
            </div>

            <div className="p-4 rounded-xl border border-border bg-card shadow-sm space-y-1">
              <span className="text-[11px] font-semibold text-destructive uppercase tracking-wider flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5" /> Rejected / Failed
              </span>
              <div className="text-2xl font-black text-foreground">
                {reconciliation.rejected_count + reconciliation.failed_count}
              </div>
              <p className="text-[11px] text-muted-foreground">
                Unmatched deposits or rejected slips
              </p>
            </div>
          </div>
        )}

        <Card className="border-border shadow-sm">
          <CardHeader className="pb-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center space-x-2">
                  <Receipt className="w-5 h-5 text-primary" />
                  <CardTitle className="text-xl font-bold tracking-tight text-foreground">
                    {organizationName
                      ? `${organizationName} — Billing Transactions`
                      : 'Platform Billing & Payment Transactions'}
                  </CardTitle>
                  <Badge variant="secondary" className="text-xs font-mono">
                    {transactions.length}
                  </Badge>
                </div>
                <CardDescription className="text-xs text-muted-foreground">
                  Platform administrative payment audit trail and settlement records
                </CardDescription>
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={handleReconcileSync}
                disabled={reconcileMutation.isPending}
                className="gap-1.5 text-xs h-8 self-start sm:self-auto border-primary/30 hover:bg-primary/5"
                title="Trigger automated settlement sweep for pending gateway payments"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-primary ${
                    reconcileMutation.isPending ? 'animate-spin' : ''
                  }`}
                />
                <span>{reconcileMutation.isPending ? 'Reconciling...' : 'Reconcile Gateway'}</span>
              </Button>
            </div>

            {/* Reconciliation Sweep Outcome Alert */}
            {syncOutcome && (
              <div className="mt-3 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs flex items-center justify-between animate-in fade-in">
                <div className="flex items-center gap-2 text-foreground font-medium">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    Reconciliation sweep completed: {syncOutcome.checked} checked (
                    {syncOutcome.settled} settled, {syncOutcome.failed} failed, {syncOutcome.expired}{' '}
                    expired, {syncOutcome.still_pending} still pending).
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSyncOutcome(null)}
                  className="p-1 text-muted-foreground hover:text-foreground"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Filters & Search Toolbar */}
            <div className="pt-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search transaction reference..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-8 h-8 text-xs w-full bg-background"
                />
              </div>

              <div className="flex items-center gap-1 bg-muted/40 p-0.5 rounded-lg border border-border/60 self-start sm:self-auto overflow-x-auto">
                {[
                  { label: 'All', value: 'ALL' },
                  {
                    label: 'Pending',
                    value: 'PENDING',
                    count: reconciliation?.pending_count,
                  },
                  { label: 'Successful', value: 'SUCCESSFUL' },
                  { label: 'Failed', value: 'FAILED' },
                ].map((tab) => (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => setStatusFilter(tab.value)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                      statusFilter === tab.value
                        ? 'bg-card text-foreground shadow-sm font-semibold'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {Boolean(tab.count) && tab.count! > 0 && (
                      <span className="bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[10px] font-bold px-1.5 rounded-full">
                        {tab.count}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          </CardHeader>

          <CardContent className="pt-0">
            {isLoading ? (
              <div className="py-12 flex justify-center items-center">
                <Loading text="Loading platform transactions..." />
              </div>
            ) : error ? (
              <div className="py-8 text-center text-sm text-destructive flex items-center justify-center gap-2">
                <AlertCircle className="w-4 h-4" />
                Failed to load transactions.
              </div>
            ) : transactions.length === 0 ? (
              <div className="py-12 text-center rounded-lg border border-dashed border-border/80 bg-muted/10 space-y-2">
                <FileText className="w-8 h-8 text-muted-foreground mx-auto stroke-1" />
                <div className="text-sm font-medium text-foreground">
                  No billing records found
                </div>
                <p className="text-xs text-muted-foreground">
                  Transactions initiated across organizations will be listed here.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/40 border-b border-border text-muted-foreground uppercase tracking-wider font-semibold">
                    <tr>
                      <th className="py-3 px-4">Tx Reference</th>
                      {!organizationId && <th className="py-3 px-4">Organization</th>}
                      <th className="py-3 px-4">Plan & Cycle</th>
                      <th className="py-3 px-4">Amount</th>
                      <th className="py-3 px-4">Method</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Invoice</th>
                      <th className="py-3 px-4">Bank / Gateway Ref</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60 bg-card">
                    {transactions.map((tx) => (
                      <tr
                        key={tx.id}
                        className="hover:bg-muted/30 transition-colors"
                      >
                        <td className="py-3 px-4 font-mono font-medium text-foreground">
                          {tx.tx_ref}
                        </td>
                        {!organizationId && (
                          <td className="py-3 px-4 font-medium text-foreground">
                            {tx.organization_name}
                          </td>
                        )}
                        <td className="py-3 px-4">
                          <span className="font-semibold text-foreground">
                            {tx.plan_name}
                          </span>
                          <span className="text-[11px] text-muted-foreground ml-1">
                            ({tx.billing_cycle?.toLowerCase()})
                          </span>
                        </td>
                        <td className="py-3 px-4 font-semibold text-foreground">
                          {Number(tx.amount).toLocaleString()} {tx.currency}
                        </td>
                        <td className="py-3 px-4">
                          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                            <CreditCard className="w-3.5 h-3.5" />
                            {tx.payment_method_name || tx.payment_method_type}
                          </span>
                        </td>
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
                              title="View official tax invoice"
                            >
                              <FileText className="w-3.5 h-3.5 text-primary/70 group-hover/inv:text-primary shrink-0" />
                              <span>{tx.invoice_number}</span>
                            </button>
                          ) : (
                            <span className="text-muted-foreground text-[11px]">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-muted-foreground">
                          {tx.bank_reference || tx.gateway_reference || '—'}
                        </td>
                        <td className="py-3 px-4 text-muted-foreground whitespace-nowrap">
                          {new Date(tx.created_at).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </td>
                        <td className="py-3 px-4 text-right">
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
                            {tx.status === 'PENDING' ? (
                              <Button
                                size="sm"
                                onClick={() => handleOpenReview(tx)}
                                className="h-7 px-2.5 text-xs gap-1 bg-primary hover:bg-primary/90 text-primary-foreground font-medium"
                              >
                                <FileCheck className="w-3.5 h-3.5" />
                                Review
                              </Button>
                            ) : (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleOpenDetail(tx)}
                                className="h-7 px-2 text-xs gap-1 text-muted-foreground hover:text-foreground"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                View
                              </Button>
                            )}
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
      </div>

      {/* Transaction Detail Modal */}
      {selectedTx && (
        <PaymentDetailModal
          isOpen={isDetailOpen}
          onClose={() => setIsDetailOpen(false)}
          transaction={selectedTx}
          isPlatform={true}
          organizationId={
            'organization_id' in selectedTx
              ? (selectedTx as PlatformPaymentTransaction).organization_id
              : organizationId || ''
          }
          organizationName={
            'organization_name' in selectedTx
              ? (selectedTx as PlatformPaymentTransaction).organization_name
              : organizationName
          }
        />
      )}

      {/* Formal Tax Invoice Modal */}
      {selectedInvoiceTx && (
        <InvoiceDetailModal
          isOpen={isInvoiceModalOpen}
          onClose={() => {
            setIsInvoiceModalOpen(false);
            setSelectedInvoiceTx(null);
          }}
          transaction={selectedInvoiceTx}
          organizationName={
            selectedInvoiceTx.organization_name || organizationName || 'Tenant Organization'
          }
          onDownloadReceiptSlip={
            selectedInvoiceTx.receipt_url
              ? () =>
                  downloadPlatformReceipt(
                    selectedInvoiceTx.id,
                    selectedInvoiceTx.receipt_original_name
                  )
              : undefined
          }
        />
      )}

      {/* Administrative Review & Verification Modal */}
      {isReviewOpen && selectedReviewTx && (
        <PaymentReviewModal
          isOpen={isReviewOpen}
          onClose={() => {
            setIsReviewOpen(false);
            setSelectedReviewTx(null);
          }}
          transaction={selectedReviewTx}
        />
      )}
    </>
  );
}

