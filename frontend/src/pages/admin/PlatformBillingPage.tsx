/**
 * Platform Administration Billing & Settlement Reconciliation Page.
 * Startup Capability 04 — Phase 04D: Payment Verification & Reconciliation.
 */

import { Receipt } from 'lucide-react';
import { PlatformBillingLedgerCard } from '../../features/billing';
import { PlatformHeader } from '../../features/platform/components/PlatformHeader';

export function PlatformBillingPage() {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <PlatformHeader />

      <main className="flex-1 container max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Page Title Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/60">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0 shadow-xs">
              <Receipt className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Billing & Revenue Reconciliation
              </h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                Audit trail of commercial transactions, manual receipt reviews, and subscription activations across all organizations.
              </p>
            </div>
          </div>
        </div>

        {/* Ledger and Reconciliation Cards */}
        <PlatformBillingLedgerCard />
      </main>
    </div>
  );
}
