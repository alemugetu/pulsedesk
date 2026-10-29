import React, { useState, useRef, useEffect } from 'react';
import { Eye, EyeOff, Users, Loader2, ChevronDown, Check } from 'lucide-react';
import { useIncidentWatchers } from '../hooks/useIncidentWatchers';
import { Button } from '../../../components/ui/Button';

interface IncidentWatcherButtonProps {
  incidentId: string;
  initialIsWatching?: boolean;
  initialWatchersCount?: number;
  className?: string;
}

export const IncidentWatcherButton: React.FC<IncidentWatcherButtonProps> = ({
  incidentId,
  initialIsWatching = false,
  initialWatchersCount = 0,
  className = '',
}) => {
  const {
    hasData,
    watchers,
    isWatching: queryIsWatching,
    watchersCount: queryWatchersCount,
    isLoading,
    isToggling,
    toggleWatch,
  } = useIncidentWatchers(incidentId);

  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Use query data if available, otherwise fall back to initial props
  const isWatching = hasData ? queryIsWatching : initialIsWatching;
  const watchersCount = hasData ? queryWatchersCount : initialWatchersCount;

  // Close dropdown on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleToggle = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await toggleWatch();
    } catch (err) {
      console.error('Failed to toggle watch status:', err);
    }
  };

  return (
    <div className={`relative inline-flex items-center ${className}`} ref={dropdownRef}>
      <div className="inline-flex rounded-lg border border-border bg-card shadow-sm overflow-hidden divide-x divide-border">
        {/* Main Action Button */}
        <button
          type="button"
          onClick={handleToggle}
          disabled={isToggling}
          aria-label={isWatching ? 'Stop watching incident' : 'Watch incident notifications'}
          title={isWatching ? 'You are receiving notifications for this incident' : 'Subscribe to incident notifications'}
          data-testid="incident-watch-toggle"
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors ${
            isWatching
              ? 'bg-primary/10 text-primary hover:bg-primary/20'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground'
          }`}
        >
          {isToggling ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
          ) : isWatching ? (
            <Eye className="w-3.5 h-3.5 text-primary fill-primary/20" />
          ) : (
            <Eye className="w-3.5 h-3.5" />
          )}
          <span>{isWatching ? 'Watching' : 'Watch'}</span>
          <span
            data-testid="incident-watchers-count"
            className={`inline-flex items-center justify-center px-1.5 py-0.2 rounded-full text-[10px] font-semibold ${
              isWatching ? 'bg-primary/20 text-primary' : 'bg-muted text-muted-foreground'
            }`}
          >
            {watchersCount}
          </span>
        </button>

        {/* Dropdown Trigger for Watcher List */}
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          aria-label="View incident watchers list"
          aria-expanded={isOpen}
          data-testid="incident-watchers-dropdown-btn"
          className="px-1.5 py-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
        >
          <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {/* Watchers Popover Menu */}
      {isOpen && (
        <div
          data-testid="incident-watchers-popover"
          className="absolute right-0 top-full mt-1.5 w-72 rounded-xl border border-border bg-popover shadow-xl z-50 p-3 text-popover-foreground animate-in fade-in zoom-in-95 duration-150"
        >
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-border">
            <div className="flex items-center gap-1.5">
              <Users className="w-4 h-4 text-primary" />
              <span className="text-xs font-semibold">Incident Subscribers</span>
            </div>
            <span className="text-[11px] text-muted-foreground">{watchersCount} active</span>
          </div>

          <p className="text-[11px] text-muted-foreground mb-3 leading-tight">
            Subscribers receive real-time notifications on priority updates, assignments, and new comments.
          </p>

          {isLoading ? (
            <div className="flex items-center justify-center py-4 text-xs text-muted-foreground">
              <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
              Loading watchers...
            </div>
          ) : watchers.length === 0 ? (
            <div className="py-3 text-center text-xs text-muted-foreground bg-muted/30 rounded-lg">
              No one is watching this incident yet.
            </div>
          ) : (
            <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
              {watchers.map((w) => {
                const name = w.user.first_name || w.user.last_name
                  ? `${w.user.first_name ?? ''} ${w.user.last_name ?? ''}`.trim()
                  : w.user.email.split('@')[0];
                const initials = (name[0] || 'U').toUpperCase();

                return (
                  <div
                    key={w.id}
                    className="flex items-center justify-between p-1.5 rounded-lg hover:bg-muted/50 text-xs transition-colors"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-6 h-6 rounded-full bg-primary/20 text-primary flex items-center justify-center text-[10px] font-semibold shrink-0">
                        {initials}
                      </div>
                      <div className="truncate">
                        <p className="font-medium truncate text-foreground">{name}</p>
                        <p className="text-[10px] text-muted-foreground truncate">{w.user.email}</p>
                      </div>
                    </div>
                    <Check className="w-3 h-3 text-emerald-500 shrink-0 ml-1" />
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-3 pt-2 border-t border-border flex justify-end">
            <Button
              size="sm"
              variant="outline"
              className="text-xs h-7 px-2.5 w-full"
              onClick={handleToggle}
              disabled={isToggling}
            >
              {isWatching ? (
                <>
                  <EyeOff className="w-3 h-3 mr-1 text-destructive" />
                  Stop Watching
                </>
              ) : (
                <>
                  <Eye className="w-3 h-3 mr-1 text-primary" />
                  Watch Incident
                </>
              )}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
