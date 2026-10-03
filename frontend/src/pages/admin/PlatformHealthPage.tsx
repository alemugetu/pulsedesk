/**
 * Platform Health & Telemetry Page.
 * Startup Capability 02 — Platform Health (Phase 02B).
 */

import { Activity } from 'lucide-react';
import { PlatformHeader } from '../../features/platform/components/PlatformHeader';
import { PlatformHealthDashboard } from '../../features/platform/components/PlatformHealthDashboard';

export function PlatformHealthPage() {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <PlatformHeader />

      <main className="flex-1 container max-w-7xl mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Page Title & Breadcrumb */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/60">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0 shadow-xs">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Platform Health & Telemetry
              </h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                Real-time operational monitoring and dependency diagnostics across PulseDesk infrastructure.
              </p>
            </div>
          </div>
        </div>

        {/* Health Dashboard Body */}
        <PlatformHealthDashboard />
      </main>
    </div>
  );
}
