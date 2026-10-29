import { useState } from 'react';
import { AlertTriangle, ExternalLink, X, Sparkles } from 'lucide-react';
import { useDuplicateDetection } from '../hooks/useDuplicateDetection';
import { IncidentStatusBadge } from './IncidentStatusBadge';
import { IncidentPriorityBadge } from './IncidentPriorityBadge';

interface DuplicateDetectionAlertProps {
  title: string;
  description?: string;
  categoryId?: string;
  incidentId?: string;
  className?: string;
}

export function DuplicateDetectionAlert({
  title,
  description = '',
  categoryId,
  incidentId,
  className = '',
}: DuplicateDetectionAlertProps) {
  const [isDismissed, setIsDismissed] = useState(false);
  const { duplicates, isLoading } = useDuplicateDetection({
    title,
    description,
    categoryId,
    incidentId,
    enabled: !isDismissed,
  });

  if (isDismissed || duplicates.length === 0) {
    return null;
  }

  return (
    <div
      role="alert"
      className={`rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-foreground animate-in fade-in slide-in-from-top-1 duration-200 ${className}`}
      data-testid="duplicate-detection-alert"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-amber-500/20 text-amber-500 shrink-0">
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-sm font-semibold text-amber-500 flex items-center gap-1.5">
              <span>Potential Duplicate Incidents Detected</span>
              <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-full text-[11px] bg-amber-500/20 font-medium text-amber-600 dark:text-amber-400">
                <Sparkles className="w-3 h-3" />
                {duplicates.length} match{duplicates.length > 1 ? 'es' : ''}
              </span>
            </h4>
            <p className="text-xs text-muted-foreground mt-0.5">
              Similar incidents already exist. Check them before filing to avoid duplicate tickets.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsDismissed(true)}
          className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
          aria-label="Dismiss duplicate warning"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="mt-3 space-y-2">
        {duplicates.map((dup) => {
          const matchPercent = Math.round(dup.similarity_score * 100);
          return (
            <div
              key={dup.incident.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-lg bg-card/80 border border-border/60 hover:border-amber-500/40 transition-colors"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-xs font-semibold text-primary">
                    {dup.incident.incident_number}
                  </span>
                  <IncidentStatusBadge status={dup.incident.status} />
                  <IncidentPriorityBadge priority={dup.incident.priority} />
                  <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400">
                    {matchPercent}% match
                  </span>
                </div>
                <p className="text-sm font-medium text-foreground truncate">
                  {dup.incident.title}
                </p>
                {dup.match_reasons.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Reason: {dup.match_reasons.join(' • ')}
                  </p>
                )}
              </div>

              <a
                href={`/app/incidents/${dup.incident.id}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline shrink-0"
              >
                <span>View</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          );
        })}
      </div>
    </div>
  );
}
