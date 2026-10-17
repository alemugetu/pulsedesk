/**
 * Platform Administration Payment Methods & Bank Accounts Card.
 * Startup Capability 04: Platform Control Side Payment Administration.
 * Allows platform administrators to dynamically administer Ethiopian bank accounts,
 * Telebirr mobile wallet numbers, and online payment gateways without code changes.
 */

import {
  Building2,
  Check,
  Copy,
  CreditCard,
  Edit,
  Layers,
  PhoneCall,
  Plus,
  Power,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { useState } from 'react';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../components/ui/Card';
import { Input } from '../../../components/ui/Input';
import { Loading } from '../../../components/ui/Loading';
import {
  usePlatformPaymentMethods,
  useUpdatePlatformPaymentMethod,
} from '../hooks/useBilling';
import type { PaymentMethodConfig, PaymentMethodType } from '../types/billing.types';
import { PlatformPaymentMethodModal } from './PlatformPaymentMethodModal';

export function PlatformPaymentMethodsCard() {
  const { data: methods = [], isLoading, error } = usePlatformPaymentMethods();
  const updateMutation = useUpdatePlatformPaymentMethod();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMethodForEdit, setSelectedMethodForEdit] = useState<PaymentMethodConfig | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopyAccount = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleToggleActive = async (method: PaymentMethodConfig) => {
    try {
      await updateMutation.mutateAsync({
        configId: method.id,
        data: {
          is_active: !method.is_active,
        },
      });
    } catch {
      // Handled by react-query error states
    }
  };

  const handleOpenAdd = () => {
    setSelectedMethodForEdit(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (method: PaymentMethodConfig) => {
    setSelectedMethodForEdit(method);
    setIsModalOpen(true);
  };

  // Filter channels based on search query
  const filteredMethods = methods.filter((m) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      m.name.toLowerCase().includes(q) ||
      m.code.toLowerCase().includes(q) ||
      m.account_number.toLowerCase().includes(q) ||
      (m.account_name && m.account_name.toLowerCase().includes(q))
    );
  });

  const totalCount = methods.length;
  const activeBanks = methods.filter((m) => m.is_active && m.method_type === 'BANK_TRANSFER').length;
  const activeWallets = methods.filter((m) => m.is_active && m.method_type === 'TELEBIRR').length;
  const activeGateways = methods.filter((m) => m.is_active && m.method_type === 'CHAPA').length;

  const getMethodIcon = (type: PaymentMethodType) => {
    switch (type) {
      case 'TELEBIRR':
        return <PhoneCall className="w-5 h-5 text-emerald-500" />;
      case 'CHAPA':
        return <CreditCard className="w-5 h-5 text-purple-500" />;
      default:
        return <Building2 className="w-5 h-5 text-primary" />;
    }
  };

  const getMethodBadge = (type: PaymentMethodType) => {
    switch (type) {
      case 'TELEBIRR':
        return (
          <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px] font-bold uppercase tracking-wider">
            Telebirr Wallet
          </Badge>
        );
      case 'CHAPA':
        return (
          <Badge className="bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30 text-[10px] font-bold uppercase tracking-wider">
            Online Gateway
          </Badge>
        );
      default:
        return (
          <Badge variant="outline" className="text-[10px] font-bold uppercase tracking-wider text-primary border-primary/30">
            Bank Transfer
          </Badge>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Metric Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border border-border/80 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-xs text-muted-foreground font-medium block">
                Total Configured Channels
              </span>
              <div className="text-2xl font-extrabold text-foreground mt-1">
                {totalCount}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-muted/60 text-muted-foreground border border-border">
              <Layers className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border/80 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-xs text-muted-foreground font-medium block">
                Active Bank Accounts
              </span>
              <div className="text-2xl font-extrabold text-primary mt-1">
                {activeBanks}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-primary/10 text-primary border border-primary/20">
              <Building2 className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border/80 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-xs text-muted-foreground font-medium block">
                Active Telebirr Wallets
              </span>
              <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
                {activeWallets}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
              <PhoneCall className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-border/80 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-xs text-muted-foreground font-medium block">
                Online Gateways
              </span>
              <div className="text-2xl font-extrabold text-purple-600 dark:text-purple-400 mt-1">
                {activeGateways}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
              <CreditCard className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Payment Channels Card */}
      <Card className="border border-border/80 shadow-sm overflow-hidden">
        <CardHeader className="bg-muted/20 border-b border-border/60 pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Badge variant="outline" className="text-[10px] font-bold uppercase tracking-wider text-primary border-primary/30">
                  Platform Control Side
                </Badge>
              </div>
              <CardTitle className="text-lg font-bold text-foreground">
                Select Bank & Payment Channel Configuration
              </CardTitle>
              <CardDescription className="text-xs text-muted-foreground mt-0.5">
                Dynamically add or edit Ethiopian bank accounts (CBE, Awash, BOA) and Telebirr merchant wallets. Updated account numbers appear in client checkout instantly.
              </CardDescription>
            </div>

            <Button
              onClick={handleOpenAdd}
              className="gap-2 text-xs font-semibold bg-primary text-primary-foreground shrink-0 shadow-sm rounded-xl"
            >
              <Plus className="w-4 h-4" />
              <span>Add Bank / Payment Channel</span>
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-5 space-y-4">
          {/* Search bar */}
          <div className="relative max-w-sm">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              placeholder="Search bank, wallet number, or code..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 h-9 text-xs bg-card"
            />
          </div>

          {/* Loading or Error State */}
          {isLoading ? (
            <div className="flex items-center justify-center min-h-[200px]">
              <Loading text="Loading platform payment channels..." />
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs">
              Failed to load platform payment channels.
            </div>
          ) : filteredMethods.length === 0 ? (
            <div className="p-8 text-center rounded-2xl border border-dashed border-border/80 bg-muted/20 space-y-3">
              <Building2 className="w-8 h-8 text-muted-foreground mx-auto opacity-50" />
              <div>
                <h4 className="text-sm font-bold text-foreground">No payment channels found</h4>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {searchQuery ? 'No bank or wallet matches your search filter.' : 'No payment channels currently configured.'}
                </p>
              </div>
              <Button size="sm" onClick={handleOpenAdd} className="gap-1.5 text-xs">
                <Plus className="w-3.5 h-3.5" />
                Add First Payment Channel
              </Button>
            </div>
          ) : (
            /* Channels Grid / List */
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredMethods.map((method) => {
                const isWallet = method.method_type === 'TELEBIRR';
                const isBank = method.method_type === 'BANK_TRANSFER';

                return (
                  <div
                    key={method.id}
                    className={`rounded-2xl border transition-all p-4 flex flex-col justify-between space-y-3.5 ${
                      method.is_active
                        ? 'bg-card border-border/80 shadow-xs hover:border-primary/50'
                        : 'bg-muted/10 border-border/40 opacity-70'
                    }`}
                  >
                    {/* Top Row: Icon, Title, Badges */}
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="p-2.5 rounded-xl bg-muted/60 border border-border/60 shrink-0 mt-0.5">
                            {getMethodIcon(method.method_type)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="text-sm font-bold text-foreground truncate" title={method.name}>
                                {method.name}
                              </h4>
                              {getMethodBadge(method.method_type)}
                            </div>
                            <div className="flex items-center gap-2 mt-1">
                              <span className="font-mono text-[10px] text-muted-foreground uppercase px-1.5 py-0.5 rounded bg-muted/50 border border-border/40">
                                {method.code}
                              </span>
                              <span className="text-[11px] text-muted-foreground">
                                Order: {method.display_order}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Active Toggle Switch */}
                        <button
                          type="button"
                          onClick={() => handleToggleActive(method)}
                          disabled={updateMutation.isPending}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider transition-colors shrink-0 ${
                            method.is_active
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25'
                              : 'bg-muted text-muted-foreground border border-border hover:bg-muted/80'
                          }`}
                          title={method.is_active ? 'Click to deactivate' : 'Click to activate'}
                        >
                          <Power className="w-3 h-3" />
                          <span>{method.is_active ? 'Active' : 'Inactive'}</span>
                        </button>
                      </div>

                      {/* Account Details Box */}
                      <div className="mt-3.5 p-3 rounded-xl bg-muted/30 border border-border/50 space-y-2 text-xs">
                        {method.account_name && (
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-[11px] text-muted-foreground shrink-0 font-medium">
                              Beneficiary:
                            </span>
                            <span className="font-semibold text-foreground text-right truncate" title={method.account_name}>
                              {method.account_name}
                            </span>
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/40">
                          <span className="text-[11px] text-muted-foreground shrink-0 font-medium">
                            {isWallet ? 'Wallet Number:' : isBank ? 'Account Number:' : 'Gateway ID:'}
                          </span>
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-mono font-bold text-sm text-foreground truncate">
                              {method.account_number || 'N/A (Managed in Chapa)'}
                            </span>
                            {method.account_number && (
                              <button
                                type="button"
                                onClick={() => handleCopyAccount(method.id, method.account_number)}
                                className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                                title="Copy account number"
                              >
                                {copiedId === method.id ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}
                          </div>
                        </div>

                        {method.instructions && (
                          <p className="text-[11px] text-muted-foreground pt-1.5 border-t border-border/40 line-clamp-2 leading-relaxed" title={method.instructions}>
                            {method.instructions}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Bottom Action Footer */}
                    <div className="pt-2 border-t border-border/50 flex items-center justify-between text-xs">
                      <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                        Dynamic in Checkout
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleOpenEdit(method)}
                        className="h-7 text-xs gap-1.5 rounded-lg border-border hover:bg-muted"
                      >
                        <Edit className="w-3 h-3 text-muted-foreground" />
                        <span>Edit Details</span>
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add / Edit Modal */}
      <PlatformPaymentMethodModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        initialConfig={selectedMethodForEdit}
      />
    </div>
  );
}
