import React, { useState } from 'react';
import {
  Activity,
  MessageSquare,
  Lock,
  Paperclip,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Clock,
  User,
  Shield,
  ShieldAlert,
  ArrowUpDown,
  Filter,
} from 'lucide-react';
import { useIncidentTimeline } from '../hooks/useIncidentTimeline';
import type { TimelineCategory, TimelineEvent } from '../types/incident.types';
import { Button } from '../../../components/ui/Button';
import { Loading } from '../../../components/ui/Loading';

interface IncidentTimelineProps {
  incidentId: string;
  className?: string;
}

const CATEGORY_TABS: { key: TimelineCategory; label: string; icon: React.ElementType }[] = [
  { key: 'all', label: 'All Activity', icon: Activity },
  { key: 'comment', label: 'Notes & Comments', icon: MessageSquare },
  { key: 'status', label: 'Status & Lifecycle', icon: CheckCircle2 },
  { key: 'attachment', label: 'Attachments', icon: Paperclip },
  { key: 'system', label: 'System & SLA', icon: Shield },
];

export const IncidentTimeline: React.FC<IncidentTimelineProps> = ({
  incidentId,
  className = '',
}) => {
  const [selectedCategory, setSelectedCategory] = useState<TimelineCategory>('all');
  const [ordering, setOrdering] = useState<'-created_at' | 'created_at'>('-created_at');

  const {
    events,
    isLoading,
    isError,
    refetch,
    invalidateTimeline,
  } = useIncidentTimeline(incidentId, selectedCategory, ordering);

  const toggleOrdering = () => {
    setOrdering((prev) => (prev === '-created_at' ? 'created_at' : '-created_at'));
  };

  const getEventIcon = (event: TimelineEvent) => {
    if (event.event_type === 'escalation' || event.category === 'escalation') {
      return <ShieldAlert className="w-4 h-4 text-rose-500" />;
    }
    if (event.is_internal) {
      return <Lock className="w-4 h-4 text-amber-500" />;
    }
    switch (event.category) {
      case 'comment':
        return <MessageSquare className="w-4 h-4 text-sky-500" />;
      case 'status':
        return <CheckCircle2 className="w-4 h-4 text-emerald-500" />;
      case 'attachment':
        return <Paperclip className="w-4 h-4 text-indigo-500" />;
      case 'system':
      default:
        return <Activity className="w-4 h-4 text-primary" />;
    }
  };

  const getEventBg = (event: TimelineEvent) => {
    if (event.event_type === 'escalation' || event.category === 'escalation') {
      return 'bg-rose-500/10 border-rose-500/30 text-rose-500';
    }
    if (event.is_internal) {
      return 'bg-amber-500/10 border-amber-500/30 text-amber-500';
    }
    switch (event.category) {
      case 'comment':
        return 'bg-sky-500/10 border-sky-500/30 text-sky-500';
      case 'status':
        return 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500';
      case 'attachment':
        return 'bg-indigo-500/10 border-indigo-500/30 text-indigo-500';
      case 'system':
      default:
        return 'bg-primary/10 border-primary/30 text-primary';
    }
  };

  const formatTimestamp = (iso: string) => {
    try {
      const date = new Date(iso);
      if (isNaN(date.getTime())) return iso;
      return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
        hour12: true,
      }).format(date);
    } catch {
      return iso;
    }
  };

  return (
    <div
      className={`rounded-2xl border border-border bg-card p-5 shadow-sm space-y-4 ${className}`}
      data-testid="incident-timeline"
    >
      {/* Header with Title and Ordering Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-primary" />
          <h2 className="text-sm font-semibold text-foreground">Incident Timeline & Activity Feed</h2>
          <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-mono">
            {events.length} events
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={toggleOrdering}
            aria-label="Toggle chronological sorting"
            className="text-xs h-8 px-2.5 text-muted-foreground hover:text-foreground"
            data-testid="timeline-order-toggle"
          >
            <ArrowUpDown className="w-3.5 h-3.5 mr-1" />
            {ordering === '-created_at' ? 'Newest First' : 'Oldest First'}
          </Button>

          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              invalidateTimeline();
              refetch();
            }}
            aria-label="Refresh timeline activity feed"
            className="text-xs h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
            data-testid="timeline-refresh-btn"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none" role="tablist">
        {CATEGORY_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = selectedCategory === tab.key;
          return (
            <button
              key={tab.key}
              role="tab"
              aria-selected={isActive}
              onClick={() => setSelectedCategory(tab.key)}
              data-testid={`timeline-tab-${tab.key}`}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all shrink-0 select-none ${
                isActive
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Timeline Content */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-12 text-sm text-muted-foreground">
          <Loading size="md" />
          <p className="mt-2 text-xs">Aggregating incident history and events...</p>
        </div>
      ) : isError ? (
        <div className="flex items-center gap-2 p-4 rounded-xl bg-destructive/10 text-destructive text-xs border border-destructive/20">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>Failed to load incident activity feed. Please refresh.</span>
        </div>
      ) : events.length === 0 ? (
        <div className="py-12 text-center text-xs text-muted-foreground bg-muted/20 rounded-xl border border-dashed border-border p-6">
          <Filter className="w-6 h-6 mx-auto mb-2 text-muted-foreground/60" />
          <p className="font-medium text-foreground">No timeline events found</p>
          <p className="mt-1 text-muted-foreground">No events recorded for the selected filter category.</p>
        </div>
      ) : (
        <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-border/60">
          {events.map((event) => {
            const actorName = event.actor?.first_name || event.actor?.last_name
              ? `${event.actor.first_name ?? ''} ${event.actor.last_name ?? ''}`.trim()
              : event.actor?.email
              ? event.actor.email.split('@')[0]
              : 'System';

            return (
              <div
                key={event.id}
                className="relative flex items-start gap-3.5 group"
                data-testid="timeline-event-item"
              >
                {/* Timeline Dot / Icon */}
                <div
                  className={`absolute -left-6 top-1 w-5 h-5 rounded-full border flex items-center justify-center bg-card shadow-xs transition-transform duration-200 group-hover:scale-110 ${getEventBg(
                    event
                  )}`}
                >
                  {getEventIcon(event)}
                </div>

                {/* Event Card */}
                <div
                  className={`flex-1 rounded-xl p-3.5 text-xs border transition-all ${
                    event.is_internal
                      ? 'bg-amber-500/5 border-amber-500/30'
                      : 'bg-muted/20 border-border/60 hover:bg-muted/30'
                  }`}
                >
                  {/* Top Bar: Title, Badges, Timestamp */}
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-foreground text-xs">{event.title}</span>

                      {event.is_internal && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-500 border border-amber-500/30">
                          <Lock className="w-2.5 h-2.5" />
                          Internal Note
                        </span>
                      )}

                      {event.category === 'comment' && !event.is_internal && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-sky-500/10 text-sky-600 border border-sky-500/20">
                          Public
                        </span>
                      )}

                      {event.category === 'status' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                          Lifecycle
                        </span>
                      )}

                      {(event.event_type === 'escalation' || event.category === 'escalation') && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/15 text-rose-500 border border-rose-500/30">
                          <ShieldAlert className="w-2.5 h-2.5" />
                          Escalated
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 text-[11px] text-muted-foreground font-mono">
                      <Clock className="w-3 h-3 text-muted-foreground/70" />
                      <time dateTime={event.created_at}>{formatTimestamp(event.created_at)}</time>
                    </div>
                  </div>

                  {/* Event Description */}
                  {event.description && (
                    <p className="text-muted-foreground whitespace-pre-wrap leading-relaxed mt-1 text-xs">
                      {event.description}
                    </p>
                  )}

                  {/* Actor details */}
                  <div className="mt-2.5 pt-2 border-t border-border/40 flex items-center justify-between text-[11px] text-muted-foreground">
                    <div className="flex items-center gap-1.5">
                      <div className="w-4 h-4 rounded-full bg-muted flex items-center justify-center text-[9px] font-semibold">
                        <User className="w-2.5 h-2.5" />
                      </div>
                      <span className="font-medium text-foreground">{actorName}</span>
                      {event.actor?.email && (
                        <span className="text-muted-foreground/80">({event.actor.email})</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
