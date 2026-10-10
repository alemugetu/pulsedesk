/**
 * Platform Health Dashboard Component.
 * Comprehensive operational telemetry and subsystem monitoring.
 * Startup Capability 02 — Platform Health (Phase 02B).
 */

import { useState } from 'react';
import {
  Activity,
  AlertCircle,
  Clock,
  Cpu,
  Database,
  HardDrive,
  History,
  Radio,
  RefreshCw,
  Server,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { usePlatformHealth } from '../hooks/usePlatformHealth';
import { ServiceHealthCard } from './ServiceHealthCard';
import { HealthStatusBadge } from './HealthStatusBadge';
import {
  SubsystemDiagnosticModal,
  type SubsystemDiagnosticTarget,
} from './SubsystemDiagnosticModal';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { Loading } from '../../../components/ui/Loading';
import { cn } from '../../../utils/cn';

export function PlatformHealthDashboard() {
  const [selectedDiagnostic, setSelectedDiagnostic] =
    useState<SubsystemDiagnosticTarget | null>(null);
  const {
    data,
    loading,
    isRefreshing,
    error,
    lastFetched,
    refetch,
    autoRefresh,
    toggleAutoRefresh,
  } = usePlatformHealth({ autoRefreshInterval: 30000, initialAutoRefresh: true });

  if (loading && !data) {
    return (
      <div className="py-20 flex flex-col items-center justify-center space-y-4">
        <Loading size="lg" text="Probing infrastructure health across dependencies..." />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="p-8 rounded-xl border border-destructive/30 bg-destructive/5 text-center space-y-4 max-w-xl mx-auto my-12">
        <div className="w-12 h-12 rounded-full bg-destructive/10 text-destructive flex items-center justify-center mx-auto">
          <AlertCircle className="w-6 h-6" />
        </div>
        <h3 className="text-lg font-bold text-foreground">
          Platform Health Query Failed
        </h3>
        <p className="text-sm text-muted-foreground">{error}</p>
        <Button variant="primary" onClick={refetch}>
          <RefreshCw className="w-4 h-4 mr-2" />
          Retry Health Diagnostic
        </Button>
      </div>
    );
  }

  if (!data) return null;

  const { status, checked_at, duration_ms, environment, system, services } = data;

  const overallConfig = {
    healthy: {
      headline: 'All Systems Fully Operational',
      description:
        'All core dependencies, services, and message channels are responding normally.',
      bannerBg:
        'from-emerald-500/10 via-emerald-500/5 to-transparent border-emerald-500/20 text-emerald-800 dark:text-emerald-300',
      glow: 'shadow-emerald-500/10',
    },
    degraded: {
      headline: 'Operational With Degraded Dependencies',
      description:
        'Core application is online, but auxiliary services (such as workers or queue nodes) require attention.',
      bannerBg:
        'from-amber-500/10 via-amber-500/5 to-transparent border-amber-500/20 text-amber-800 dark:text-amber-300',
      glow: 'shadow-amber-500/10',
    },
    unhealthy: {
      headline: 'Critical Infrastructure Disruption',
      description:
        'One or more primary services (such as database or storage) are failing health checks.',
      bannerBg:
        'from-rose-500/10 via-rose-500/5 to-transparent border-rose-500/20 text-rose-800 dark:text-rose-300',
      glow: 'shadow-rose-500/10',
    },
  }[status];

  return (
    <div className="space-y-6">
      {/* ── Overall Status Banner ────────────────────────────────────────── */}
      <section
        className={cn(
          'relative rounded-2xl border bg-gradient-to-r p-6 shadow-sm overflow-hidden transition-all',
          overallConfig.bannerBg,
          overallConfig.glow
        )}
        aria-label="Overall System Status"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-3">
              <HealthStatusBadge status={status} size="lg" />
              <Badge
                variant="secondary"
                className="uppercase tracking-wider text-[10px] font-bold border-border bg-card/60 backdrop-blur-xs"
              >
                {environment}
              </Badge>
              {isRefreshing && (
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground animate-pulse">
                  <RefreshCw className="w-3 h-3 animate-spin" />
                  <span>Probing...</span>
                </span>
              )}
            </div>

            <h2 className="text-xl md:text-2xl font-bold tracking-tight text-foreground">
              {overallConfig.headline}
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {overallConfig.description}
            </p>
          </div>

          {/* Action & Refresh Controls */}
          <div className="flex flex-wrap items-center gap-3 self-start md:self-center shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={toggleAutoRefresh}
              className={cn(
                'text-xs gap-1.5 transition-all',
                autoRefresh
                  ? 'border-primary/40 bg-primary/10 text-primary font-semibold'
                  : 'text-muted-foreground'
              )}
              title="Toggle automatic health polling every 30s"
              aria-label="Toggle auto refresh"
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Auto-refresh: {autoRefresh ? 'ON' : 'OFF'}</span>
            </Button>

            <Button
              variant="primary"
              size="sm"
              onClick={refetch}
              disabled={isRefreshing}
              className="text-xs gap-1.5"
              aria-label="Refresh platform health now"
            >
              <RefreshCw className={cn('w-3.5 h-3.5', isRefreshing && 'animate-spin')} />
              <span>Refresh</span>
            </Button>
          </div>
        </div>

        {/* Telemetry Summary Bar */}
        <div className="mt-5 pt-4 border-t border-border/40 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div>
            <span className="text-muted-foreground block mb-0.5">Probe Execution Time</span>
            <span className="font-semibold text-foreground">
              {duration_ms.toFixed(1)} ms
            </span>
          </div>

          <div>
            <span className="text-muted-foreground block mb-0.5">Server UTC Time</span>
            <span className="font-semibold text-foreground truncate block">
              {new Date(checked_at).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}
            </span>
          </div>

          <div>
            <span className="text-muted-foreground block mb-0.5">Client Last Checked</span>
            <span className="font-semibold text-foreground">
              {lastFetched ? lastFetched.toLocaleTimeString() : 'Just now'}
            </span>
          </div>

          <div>
            <span className="text-muted-foreground block mb-0.5">Protected Access</span>
            <span className="font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
              <ShieldCheck className="w-3 h-3" />
              Platform Staff
            </span>
          </div>
        </div>
      </section>

      {/* ── Subsystem Health Cards Grid ─────────────────────────────────── */}
      <section aria-label="Subsystem Health Services">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-bold text-foreground">
              Infrastructure & Subsystem Services
            </h3>
            <p className="text-xs text-muted-foreground">
              Live status, response latency, and operational telemetry for connected dependencies.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {/* 1. Database Card */}
          <ServiceHealthCard
            title="Relational Database"
            subtitle="PostgreSQL Primary Storage"
            icon={Database}
            iconGradient="from-cyan-500 to-blue-600"
            status={services.database.status}
            latencyMs={services.database.latency_ms}
            message={services.database.message}
            onInspect={() =>
              setSelectedDiagnostic({
                key: 'database',
                title: 'Relational Database',
                subtitle: 'PostgreSQL Primary Storage',
                icon: Database,
                iconGradient: 'from-cyan-500 to-blue-600',
                data: services.database,
              })
            }
            details={[
              { label: 'Engine', value: services.database.engine.toUpperCase() },
              { label: 'Connectivity', value: services.database.status === 'healthy' ? 'Active Pool' : 'Failed' },
            ]}
          />

          {/* 2. Redis Cache & Broker Card */}
          <ServiceHealthCard
            title="Redis Broker & Cache"
            subtitle="Message Queue & Ephemeral Store"
            icon={Zap}
            iconGradient="from-rose-500 to-orange-500"
            status={services.redis.status}
            latencyMs={services.redis.latency_ms}
            message={services.redis.message}
            onInspect={() =>
              setSelectedDiagnostic({
                key: 'redis',
                title: 'Redis Broker & Cache',
                subtitle: 'Message Queue & Ephemeral Store',
                icon: Zap,
                iconGradient: 'from-rose-500 to-orange-500',
                data: services.redis,
              })
            }
            details={[
              {
                label: 'Endpoint',
                value: (
                  <span className="font-mono text-xs truncate block" title={services.redis.endpoint}>
                    {services.redis.endpoint}
                  </span>
                ),
              },
              { label: 'Security', value: 'Credentials Scrubbed' },
            ]}
          />

          {/* 3. Celery Worker Cluster Card */}
          <ServiceHealthCard
            title="Celery Worker Cluster"
            subtitle="Asynchronous Task Execution"
            icon={Cpu}
            iconGradient="from-purple-500 to-indigo-600"
            status={services.celery.status}
            badgeLabel={
              services.celery.status === 'degraded'
                ? '0 Workers Active'
                : services.celery.status
            }
            message={services.celery.message}
            onInspect={() =>
              setSelectedDiagnostic({
                key: 'celery',
                title: 'Celery Worker Cluster',
                subtitle: 'Asynchronous Task Execution',
                icon: Cpu,
                iconGradient: 'from-purple-500 to-indigo-600',
                data: services.celery,
              })
            }
            details={[
              {
                label: 'Execution Mode',
                value: (
                  <span className="capitalize font-semibold text-foreground">
                    {services.celery.mode}
                  </span>
                ),
              },
              {
                label: 'Active Workers',
                value: (
                  <Badge variant="secondary" className="text-xs">
                    {services.celery.workers_count} Node(s)
                  </Badge>
                ),
              },
            ]}
          />

          {/* 4. Django Channels / WebSockets Card */}
          <ServiceHealthCard
            title="WebSocket & Channels"
            subtitle="Real-time Event Transport Layer"
            icon={Radio}
            iconGradient="from-sky-500 to-indigo-500"
            status={services.websockets.status}
            latencyMs={services.websockets.latency_ms}
            message={services.websockets.message}
            onInspect={() =>
              setSelectedDiagnostic({
                key: 'websockets',
                title: 'WebSocket & Channels',
                subtitle: 'Real-time Event Transport Layer',
                icon: Radio,
                iconGradient: 'from-sky-500 to-indigo-500',
                data: services.websockets,
              })
            }
            details={[
              {
                label: 'Channel Layer',
                value: (
                  <span className="font-mono text-xs truncate block" title={services.websockets.backend}>
                    {services.websockets.backend.split('.').slice(-2).join('.')}
                  </span>
                ),
              },
              { label: 'Transport', value: 'Bi-directional PubSub' },
            ]}
          />

          {/* 5. Storage Card */}
          <ServiceHealthCard
            title="File & Media Storage"
            subtitle="Persistent Attachment Storage"
            icon={HardDrive}
            iconGradient="from-emerald-500 to-teal-600"
            status={services.storage.status}
            latencyMs={services.storage.latency_ms}
            message={services.storage.message}
            onInspect={() =>
              setSelectedDiagnostic({
                key: 'storage',
                title: 'File & Media Storage',
                subtitle: 'Persistent Attachment Storage',
                icon: HardDrive,
                iconGradient: 'from-emerald-500 to-teal-600',
                data: services.storage,
              })
            }
            details={[
              {
                label: 'Storage Backend',
                value: services.storage.backend,
              },
              { label: 'Permissions', value: 'Read / Write Verified' },
            ]}
          />

          {/* 6. System Runtime Card */}
          <div className="rounded-xl border border-border/80 bg-card/90 p-5 space-y-4 backdrop-blur-xs flex flex-col justify-between">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center text-white bg-gradient-to-tr from-slate-600 to-zinc-800 shadow-sm">
                  <Server className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-semibold text-foreground text-sm tracking-tight">
                    Server Runtime Environment
                  </h4>
                  <p className="text-xs text-muted-foreground">PulseDesk Core Platform</p>
                </div>
              </div>
              <Badge variant="secondary" className="text-xs font-mono">
                v1.0.0
              </Badge>
            </div>

            <div className="space-y-2 pt-2 border-t border-border/60 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Python Version:</span>
                <span className="font-semibold font-mono text-foreground">
                  {system.python_version}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Django Framework:</span>
                <span className="font-semibold font-mono text-foreground">
                  {system.django_version}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Environment:</span>
                <span className="font-semibold capitalize text-foreground">
                  {environment}
                </span>
              </div>
            </div>

            <div className="pt-2 border-t border-border/50 text-xs text-muted-foreground flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-muted-foreground/70" />
              <span>Server UTC: {new Date(system.server_time).toUTCString()}</span>
            </div>
          </div>
        </div>
      </section>

      {/* ── Operational Health History & Diagnostic Timeline ─────────────── */}
      <section aria-label="Operational Health History">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <History className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">
                Operational Monitoring & Diagnostic Timeline
              </h3>
              <p className="text-xs text-muted-foreground">
                Chronological record of recent infrastructure probe results and degradation trends.
              </p>
            </div>
          </div>
          {data.history && data.history.length > 0 && (
            <Badge variant="secondary" className="text-xs self-start sm:self-auto">
              {data.history.length} Snapshot(s)
            </Badge>
          )}
        </div>

        <div className="rounded-xl border border-border/80 bg-card overflow-hidden shadow-xs">
          {data.history && data.history.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/40 border-b border-border text-muted-foreground font-semibold">
                  <tr>
                    <th className="py-3 px-4">Snapshot Time (UTC)</th>
                    <th className="py-3 px-4">System Status</th>
                    <th className="py-3 px-4">Probe Duration</th>
                    <th className="py-3 px-4">Database</th>
                    <th className="py-3 px-4">Redis</th>
                    <th className="py-3 px-4">Celery</th>
                    <th className="py-3 px-4">Channels</th>
                    <th className="py-3 px-4">Storage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {data.history.map((item, idx) => (
                    <tr key={idx} className="hover:bg-muted/20 transition-colors">
                      <td className="py-2.5 px-4 font-mono text-muted-foreground truncate">
                        {new Date(item.checked_at).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </td>
                      <td className="py-2.5 px-4">
                        <HealthStatusBadge status={item.status} size="sm" />
                      </td>
                      <td className="py-2.5 px-4 font-mono text-foreground">
                        {item.duration_ms.toFixed(1)} ms
                      </td>
                      <td className="py-2.5 px-4">
                        <HealthStatusBadge status={item.services.database} size="sm" />
                      </td>
                      <td className="py-2.5 px-4">
                        <HealthStatusBadge status={item.services.redis} size="sm" />
                      </td>
                      <td className="py-2.5 px-4">
                        <HealthStatusBadge status={item.services.celery} size="sm" />
                      </td>
                      <td className="py-2.5 px-4">
                        <HealthStatusBadge status={item.services.websockets} size="sm" />
                      </td>
                      <td className="py-2.5 px-4">
                        <HealthStatusBadge status={item.services.storage} size="sm" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-8 text-center text-xs text-muted-foreground">
              Initial health check recorded. Diagnostic snapshots accumulate continuously across polling intervals.
            </div>
          )}
        </div>
      </section>

      {/* ── Subsystem Diagnostic Modal ───────────────────────────────────── */}
      <SubsystemDiagnosticModal
        isOpen={Boolean(selectedDiagnostic)}
        onClose={() => setSelectedDiagnostic(null)}
        subsystem={selectedDiagnostic}
      />
    </div>
  );
}
