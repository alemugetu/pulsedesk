/**
 * Platform Administration Billing & Settlement Reconciliation Page.
 * Startup Capability 04 — Phase 04D: Payment Verification & Reconciliation.
 */

import { Building2, Receipt } from 'lucide-react';
import { useState } from 'react';
import {
  PlatformBillingLedgerCard,
  PlatformPaymentMethodsCard,
} from '../../features/billing';
import { PlatformHeader } from '../../features/platform/components/PlatformHeader';

export function PlatformBillingPage() {
  const [activeTab, setActiveTab] = useState<'transactions' | 'payment_methods'>('transactions');

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <PlatformHeader />

      <main className="flex-1 container max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Page Title Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/60">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0 shadow-xs">
              {activeTab === 'payment_methods' ? (
                <Building2 className="h-5 w-5" />
              ) : (
                <Receipt className="h-5 w-5" />
              )}
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                {activeTab === 'payment_methods'
                  ? 'Select Bank & Payment Channel Control'
                  : 'Billing & Revenue Reconciliation'}
              </h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                {activeTab === 'payment_methods'
                  ? 'Dynamically administer Ethiopian commercial bank accounts, Telebirr merchant wallets, and online checkout gateways.'
                  : 'Audit trail of commercial transactions, manual receipt reviews, and subscription activations across all organizations.'}
              </p>
            </div>
          </div>

          {/* Tab Switcher Pills */}
          <div className="inline-flex items-center p-1 rounded-xl bg-muted/80 border border-border shadow-2xs self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setActiveTab('transactions')}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'transactions'
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>Transactions & Approvals</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('payment_methods')}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'payment_methods'
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Bank & Payment Channels</span>
            </button>
          </div>
        </div>

        {/* Tab Content */}
        {activeTab === 'transactions' ? (
          <PlatformBillingLedgerCard />
        ) : (
          <PlatformPaymentMethodsCard />
        )}
      </main>
    </div>
  );
}
