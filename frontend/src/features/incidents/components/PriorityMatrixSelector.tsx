import React from 'react';
import type { IncidentImpact, IncidentPriority, IncidentUrgency } from '../types/incident.types';

interface PriorityMatrixSelectorProps {
  impact: IncidentImpact | null;
  urgency: IncidentUrgency | null;
  priority: IncidentPriority;
  onChange: (impact: IncidentImpact, urgency: IncidentUrgency, computedPriority: IncidentPriority) => void;
  onPriorityOverride?: (priority: IncidentPriority) => void;
  disabled?: boolean;
}

export function calculatePriority(impact: IncidentImpact | null, urgency: IncidentUrgency | null): IncidentPriority {
  if (impact === 'HIGH' && urgency === 'HIGH') return 'P1';
  if ((impact === 'HIGH' && urgency === 'MEDIUM') || (impact === 'MEDIUM' && urgency === 'HIGH')) return 'P2';
  if (
    (impact === 'HIGH' && urgency === 'LOW') ||
    (impact === 'MEDIUM' && urgency === 'MEDIUM') ||
    (impact === 'LOW' && urgency === 'HIGH')
  ) {
    return 'P3';
  }
  return 'P4';
}

const PRIORITY_THEMES: Record<IncidentPriority, { label: string; badgeClass: string; desc: string }> = {
  P1: {
    label: 'P1 - Critical',
    badgeClass: 'bg-red-500/10 text-red-400 border border-red-500/30',
    desc: 'Critical business impact requiring immediate emergency response',
  },
  P2: {
    label: 'P2 - High',
    badgeClass: 'bg-orange-500/10 text-orange-400 border border-orange-500/30',
    desc: 'Significant degradation impacting core workflows',
  },
  P3: {
    label: 'P3 - Medium',
    badgeClass: 'bg-amber-500/10 text-amber-400 border border-amber-500/30',
    desc: 'Moderate issue with available workaround',
  },
  P4: {
    label: 'P4 - Low',
    badgeClass: 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30',
    desc: 'Minor defect or routine maintenance inquiry',
  },
};

export const PriorityMatrixSelector: React.FC<PriorityMatrixSelectorProps> = ({
  impact,
  urgency,
  priority,
  onChange,
  onPriorityOverride,
  disabled = false,
}) => {
  const currentImpact = impact || 'MEDIUM';
  const currentUrgency = urgency || 'MEDIUM';
  const matrixPriority = calculatePriority(currentImpact, currentUrgency);
  const isOverridden = priority !== matrixPriority;

  const handleImpactChange = (newImpact: IncidentImpact) => {
    const computed = calculatePriority(newImpact, currentUrgency);
    onChange(newImpact, currentUrgency, computed);
  };

  const handleUrgencyChange = (newUrgency: IncidentUrgency) => {
    const computed = calculatePriority(currentImpact, newUrgency);
    onChange(currentImpact, newUrgency, computed);
  };

  const impactLevels: { key: IncidentImpact; label: string; subtext: string }[] = [
    { key: 'HIGH', label: 'High', subtext: 'Extensive / Critical operations' },
    { key: 'MEDIUM', label: 'Medium', subtext: 'Single team or partial workflow' },
    { key: 'LOW', label: 'Low', subtext: 'Single user or cosmetic' },
  ];

  const urgencyLevels: { key: IncidentUrgency; label: string; subtext: string }[] = [
    { key: 'HIGH', label: 'High', subtext: 'Time-critical, immediate attention' },
    { key: 'MEDIUM', label: 'Medium', subtext: 'Operations hindered, can wait hours' },
    { key: 'LOW', label: 'Low', subtext: 'Workaround exists, scheduled resolution' },
  ];

  return (
    <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/60 p-4 shadow-sm" data-testid="priority-matrix-selector">
      <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
        <div>
          <h4 className="text-sm font-semibold text-slate-100">ITIL Priority Matrix</h4>
          <p className="text-xs text-slate-400">Impact × Urgency automated calculation</p>
        </div>
        <div className="flex items-center space-x-2">
          <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${PRIORITY_THEMES[priority].badgeClass}`}>
            {PRIORITY_THEMES[priority].label}
          </span>
          {isOverridden && (
            <span className="text-[10px] font-medium uppercase tracking-wider text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
              Manual Override
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Impact Selector */}
        <div>
          <label className="block text-xs font-medium uppercase tracking-wider text-slate-300 mb-2">
            Impact (Scope of Damage)
          </label>
          <div className="grid grid-cols-3 gap-2">
            {impactLevels.map((lvl) => {
              const isSelected = currentImpact === lvl.key;
              return (
                <button
                  key={lvl.key}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleImpactChange(lvl.key)}
                  className={`flex flex-col items-center justify-center py-2 px-1 rounded-lg text-xs font-medium transition-all ${
                    isSelected
                      ? 'bg-blue-600/20 border-2 border-blue-500 text-blue-200 shadow-sm'
                      : 'bg-slate-800/60 border border-slate-700/60 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                  }`}
                  aria-pressed={isSelected}
                  data-testid={`impact-btn-${lvl.key.toLowerCase()}`}
                >
                  <span className="font-semibold">{lvl.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Urgency Selector */}
        <div>
          <label className="block text-xs font-medium uppercase tracking-wider text-slate-300 mb-2">
            Urgency (Time Criticality)
          </label>
          <div className="grid grid-cols-3 gap-2">
            {urgencyLevels.map((lvl) => {
              const isSelected = currentUrgency === lvl.key;
              return (
                <button
                  key={lvl.key}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleUrgencyChange(lvl.key)}
                  className={`flex flex-col items-center justify-center py-2 px-1 rounded-lg text-xs font-medium transition-all ${
                    isSelected
                      ? 'bg-purple-600/20 border-2 border-purple-500 text-purple-200 shadow-sm'
                      : 'bg-slate-800/60 border border-slate-700/60 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                  }`}
                  aria-pressed={isSelected}
                  data-testid={`urgency-btn-${lvl.key.toLowerCase()}`}
                >
                  <span className="font-semibold">{lvl.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Matrix Result & Manual Override Option */}
      <div className="mt-3 pt-3 border-t border-slate-800/60 flex flex-col sm:flex-row sm:items-center justify-between text-xs text-slate-400 gap-2">
        <span>
          Calculated priority: <strong className="text-slate-200">{matrixPriority}</strong> ({PRIORITY_THEMES[matrixPriority].desc})
        </span>
        {onPriorityOverride && (
          <div className="flex items-center space-x-2">
            <span className="text-slate-500">Override:</span>
            {(['P1', 'P2', 'P3', 'P4'] as IncidentPriority[]).map((p) => (
              <button
                key={p}
                type="button"
                disabled={disabled}
                onClick={() => onPriorityOverride(p)}
                className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors ${
                  priority === p
                    ? 'bg-slate-700 text-white font-bold border border-slate-500'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
