/**
 * Subsystem Diagnostic Modal Component.
 * Deep operational diagnostics, safe telemetry inspector, and failure remediation guidance.
 * Startup Capability 02 — Platform Health (Phase 02C).
 */

import React, { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  ShieldCheck,
  Terminal,
  X,
} from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { HealthStatusBadge } from './HealthStatusBadge';
import type {
  CeleryHealth,
  DatabaseHealth,
  RedisHealth,
  StorageHealth,
  WebSocketsHealth,
} from '../types/platformHealth';
import { cn } from '../../../utils/cn';

export interface SubsystemDiagnosticTarget {
  key: 'database' | 'redis' | 'celery' | 'websockets' | 'storage' | string;
  title: string;
  subtitle: string;
  icon: React.ElementType;
  iconGradient: string;
  data:
    | DatabaseHealth
    | RedisHealth
    | CeleryHealth
    | WebSocketsHealth
    | StorageHealth;
}

interface SubsystemDiagnosticModalProps {
  isOpen: boolean;
  onClose: () => void;
  subsystem: SubsystemDiagnosticTarget | null;
}

export function SubsystemDiagnosticModal({
  isOpen,
  onClose,
  subsystem,
}: SubsystemDiagnosticModalProps) {
  const [copied, setCopied] = useState(false);

  if (!isOpen || !subsystem) return null;

  const { title, subtitle, icon: Icon, iconGradient, data } = subsystem;
  const failure = data.failure_details;
  const isHealthy = data.status === 'healthy';
  const latencyMs = 'latency_ms' in data ? (data as { latency_ms: number | null }).latency_ms : null;

  const copyDiagnosticSummary = () => {
    const summary = [
      `Subsystem: ${title}`,
      `Status: ${data.status.toUpperCase()}`,
      `Message: ${data.message}`,
      latencyMs !== null ? `Latency: ${latencyMs} ms` : null,
      failure ? `Error Type: ${failure.error_type}` : null,
      failure ? `Error Message: ${failure.error_message}` : null,
      failure ? `Remediation Hint: ${failure.remediation_hint}` : null,
    ]
      .filter(Boolean)
      .join('\n');

    navigator.clipboard.writeText(summary);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-background/80 backdrop-blur-xs animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-labelledby="diagnostic-modal-title"
    >
      <div
        className="w-full max-w-2xl bg-card border border-border rounded-2xl shadow-xl overflow-hidden animate-in zoom-in-95 duration-150 flex flex-col max-h-[90vh]"
      >
        {/* ── Modal Header ────────────────────────────────────────────── */}
        <div className="flex items-center justify-between p-4 sm:p-6 border-b border-border bg-muted/20">
          <div className="flex items-center gap-3 sm:gap-3.5">
            <div
              className={cn(
                'w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center text-white shadow-sm shrink-0 bg-gradient-to-tr',
                iconGradient
              )}
            >
              <Icon className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="diagnostic-modal-title"
                  className="text-base sm:text-lg font-bold text-foreground tracking-tight"
                >
                  {title} Diagnostics
                </h2>
                <HealthStatusBadge status={data.status} size="sm" />
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors shrink-0 ml-2"
            aria-label="Close diagnostic inspector"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ── Modal Body (Scrollable) ─────────────────────────────────── */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 sm:space-y-6 text-sm">
          {/* Failure Alert Banner (if degraded or unhealthy) */}
          {!isHealthy && failure && (
            <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 space-y-3">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
                <div className="space-y-1 w-full">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground text-sm">
                      {failure.error_type} Detected
                    </span>
                    <Badge variant="error" className="text-[10px] uppercase">
                      Action Needed
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed font-mono bg-background/50 p-2.5 rounded-lg border border-border/50">
                    {failure.error_message}
                  </p>
                </div>
              </div>

              {failure.remediation_hint && (
                <div className="pt-2 border-t border-destructive/20 flex items-start gap-2.5 text-xs text-foreground/90">
                  <Terminal className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <span className="font-medium text-muted-foreground block text-[11px] uppercase tracking-wider">
                      Remediation Guidance
                    </span>
                    <p className="text-xs text-foreground leading-relaxed">
                      {failure.remediation_hint}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Primary Telemetry Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="p-3 rounded-xl border border-border/60 bg-muted/20">
              <span className="text-xs text-muted-foreground block mb-1">Status</span>
              <span className="font-semibold capitalize text-foreground flex items-center gap-1.5">
                {isHealthy ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-amber-500" />
                )}
                {data.status}
              </span>
            </div>

            <div className="p-3 rounded-xl border border-border/60 bg-muted/20">
              <span className="text-xs text-muted-foreground block mb-1">Response Latency</span>
              <span className="font-semibold text-foreground flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-muted-foreground" />
                {latencyMs !== null ? `${latencyMs} ms` : 'Unreachable'}
              </span>
            </div>

            <div className="p-3 rounded-xl border border-border/60 bg-muted/20">
              <span className="text-xs text-muted-foreground block mb-1">Operational Mode</span>
              <span className="font-semibold text-foreground capitalize">
                {'mode' in data ? (data as CeleryHealth).mode : 'Synchronous'}
              </span>
            </div>
          </div>

          {/* Subsystem-Specific Technical Details */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Technical Configuration & Health Indicators
            </h4>

            <div className="rounded-xl border border-border/70 divide-y divide-border/60 overflow-hidden bg-card">
              {/* Database-specific */}
              {'engine' in data && (
                <>
                  <div className="flex items-center justify-between p-3 text-xs">
                    <span className="text-muted-foreground">Database Engine</span>
                    <span className="font-mono font-medium text-foreground">
                      {(data as DatabaseHealth).engine.toUpperCase()}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-3 text-xs">
                    <span className="text-muted-foreground">Connection Usable</span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {(data as DatabaseHealth).connection_usable !== false ? 'Active & Usable' : 'Unavailable'}
                    </span>
                  </div>
                </>
              )}

              {/* Redis-specific */}
              {'endpoint' in data && (
                <>
                  <div className="flex items-center justify-between p-3 text-xs">
                    <span className="text-muted-foreground">Sanitized Endpoint</span>
                    <span className="font-mono font-medium text-foreground truncate max-w-[60%]">
                      {(data as RedisHealth).endpoint}
                    </span>
                  </div>
                  {(data as RedisHealth).connected_clients !== undefined && (
                    <div className="flex items-center justify-between p-3 text-xs">
                      <span className="text-muted-foreground">Active Client Connections</span>
                      <span className="font-medium text-foreground">
                        {(data as RedisHealth).connected_clients ?? 'N/A (Managed)'}
                      </span>
                    </div>
                  )}
                </>
              )}

              {/* Celery-specific */}
              {'workers_count' in data && (
                <>
                  <div className="flex items-center justify-between p-3 text-xs">
                    <span className="text-muted-foreground">Active Worker Nodes</span>
                    <span className="font-semibold text-foreground">
                      {(data as CeleryHealth).workers_count} Node(s)
                    </span>
                  </div>
                  <div className="p-3 text-xs space-y-1.5">
                    <span className="text-muted-foreground block">Responsive Node Identifiers:</span>
                    {(data as CeleryHealth).workers && (data as CeleryHealth).workers.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {(data as CeleryHealth).workers.map((workerName, i) => (
                          <span
                            key={i}
                            className="px-2 py-0.5 bg-muted rounded font-mono text-[11px] text-foreground border border-border"
                          >
                            {workerName}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-muted-foreground italic">No responding workers detected</span>
                    )}
                  </div>
                </>
              )}

              {/* Channels / WebSockets */}
              {'backend' in data && !('writable' in data) && (
                <>
                  <div className="flex items-center justify-between p-3 text-xs">
                    <span className="text-muted-foreground">Channel Layer Driver</span>
                    <span className="font-mono font-medium text-foreground truncate max-w-[65%]">
                      {(data as WebSocketsHealth).backend}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-3 text-xs">
                    <span className="text-muted-foreground">Transport Backend</span>
                    <span className="font-semibold text-foreground uppercase">
                      {(data as WebSocketsHealth).transport || 'Redis'}
                    </span>
                  </div>
                </>
              )}

              {/* Storage */}
              {'writable' in data && (
                <>
                  <div className="flex items-center justify-between p-3 text-xs">
                    <span className="text-muted-foreground">Storage Backend</span>
                    <span className="font-mono font-medium text-foreground">
                      {(data as StorageHealth).backend}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-3 text-xs">
                    <span className="text-muted-foreground">Write/Read/Delete Cycle</span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {(data as StorageHealth).writable ? 'Verified Functional' : 'Failed'}
                    </span>
                  </div>
                </>
              )}

              {/* General Message */}
              <div className="flex items-start justify-between p-3 text-xs gap-4">
                <span className="text-muted-foreground shrink-0">Probe Summary</span>
                <span className="font-medium text-foreground text-right">
                  {data.message}
                </span>
              </div>
            </div>
          </div>

          {/* Zero Secrets Guarantee Banner */}
          <div className="p-3.5 rounded-xl border border-emerald-500/20 bg-emerald-500/5 flex items-center gap-3 text-xs">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <p className="text-muted-foreground leading-relaxed">
              <strong className="text-emerald-800 dark:text-emerald-300">Safe Telemetry:</strong> All
              passwords, authentication tokens, and private infrastructure URIs are strictly stripped before
              transmission.
            </p>
          </div>
        </div>

        {/* ── Modal Footer ────────────────────────────────────────────── */}
        <div className="p-4 border-t border-border bg-muted/20 flex items-center justify-between gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={copyDiagnosticSummary}
            className="text-xs gap-1.5"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>{copied ? 'Copied to Clipboard' : 'Copy Diagnostics'}</span>
          </Button>

          <Button variant="primary" size="sm" onClick={onClose} className="text-xs">
            Done
          </Button>
        </div>
      </div>
    </div>
  );
}
