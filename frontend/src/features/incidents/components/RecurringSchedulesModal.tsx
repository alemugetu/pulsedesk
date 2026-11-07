import React, { useState } from 'react';
import {
  X,
  Repeat,
  Plus,
  Play,
  Trash2,
  Clock,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { useRecurringSchedules } from '../hooks/useRecurringSchedules';
import { useIncidentCategories } from '../hooks/useIncidentCategories';
import { useIncidentTemplates } from '../hooks/useIncidentTemplates';
import { useCurrentOrganization } from '../../organizations/context/organizationContextDef';
import type { IncidentPriority, RecurringFrequency } from '../types/incident.types';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';
import { IncidentPriorityBadge } from './IncidentPriorityBadge';
import { getApiErrorMessage } from '../../../api/errors';

interface RecurringSchedulesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const RecurringSchedulesModal: React.FC<RecurringSchedulesModalProps> = ({
  isOpen,
  onClose,
}) => {
  const organization = useCurrentOrganization();
  const orgId = organization?.id ?? '';

  const {
    schedules,
    isLoading,
    createSchedule,
    isCreating,
    deleteSchedule,
    triggerSchedule,
    isTriggering,
  } = useRecurringSchedules();

  const { data: categories = [] } = useIncidentCategories(orgId, true);
  const { templates = [] } = useIncidentTemplates(true);

  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Form states
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [frequency, setFrequency] = useState<RecurringFrequency>('WEEKLY');
  const [intervalCount, setIntervalCount] = useState<number>(1);
  const [priority, setPriority] = useState<IncidentPriority>('P3');
  const [categoryId, setCategoryId] = useState<string>('');
  const [templateId, setTemplateId] = useState<string>('');

  if (!isOpen) return null;

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!title.trim()) {
      setErrorMessage('Schedule title is required');
      return;
    }

    try {
      await createSchedule({
        title: title.trim(),
        description: description.trim(),
        frequency,
        interval_count: intervalCount,
        priority,
        category_id: categoryId || null,
        template_id: templateId || null,
      });

      setSuccessMessage('Recurring schedule created successfully.');
      setTitle('');
      setDescription('');
      setIntervalCount(1);
      setIsCreatingNew(false);
    } catch (err: unknown) {
      setErrorMessage(getApiErrorMessage(err, 'Failed to create schedule'));
    }
  };

  const handleTriggerNow = async (scheduleId: string, scheduleTitle: string) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const created = await triggerSchedule(scheduleId);
      setSuccessMessage(`Triggered incident ${created.incident_number} for "${scheduleTitle}".`);
    } catch (err: unknown) {
      setErrorMessage(getApiErrorMessage(err, 'Failed to trigger schedule'));
    }
  };

  const handleDelete = async (scheduleId: string) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await deleteSchedule(scheduleId);
      setSuccessMessage('Schedule removed.');
    } catch (err: unknown) {
      setErrorMessage(getApiErrorMessage(err, 'Failed to delete schedule'));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="recurring-schedules-title"
    >
      <div className="relative w-full max-w-3xl rounded-xl border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-blue-500/10 text-blue-400">
              <Repeat className="w-5 h-5" />
            </div>
            <div>
              <h3 id="recurring-schedules-title" className="text-lg font-semibold text-slate-100">
                Recurring Incident Schedules
              </h3>
              <p className="text-xs text-slate-400">
                Automated periodic incident generation for routine checks and maintenance.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Alerts */}
        {successMessage && (
          <div className="mx-6 mt-4 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{successMessage}</span>
          </div>
        )}
        {errorMessage && (
          <div className="mx-6 mt-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {!isCreatingNew ? (
            <div>
              <div className="flex items-center justify-between mb-4">
                <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
                  Active Schedules ({schedules.length})
                </span>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => setIsCreatingNew(true)}
                  className="flex items-center gap-1.5 text-xs"
                >
                  <Plus className="w-4 h-4" />
                  New Schedule
                </Button>
              </div>

              {isLoading ? (
                <div className="py-12 text-center text-slate-500 text-sm">Loading recurring schedules...</div>
              ) : schedules.length === 0 ? (
                <div className="py-12 text-center rounded-lg border border-dashed border-slate-800 bg-slate-900/40 p-8">
                  <Repeat className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                  <p className="text-sm font-medium text-slate-300">No recurring incident schedules configured</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Set up schedules to automatically instantiate maintenance, backup, or inspection tickets.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {schedules.map((schedule) => (
                    <div
                      key={schedule.id}
                      className="p-4 rounded-xl border border-slate-800 bg-slate-800/40 hover:bg-slate-800/70 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-semibold text-slate-100">{schedule.title}</h4>
                          <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20">
                            {schedule.frequency} ({schedule.interval_count > 1 ? `Every ${schedule.interval_count}` : 'Every 1'})
                          </span>
                          <IncidentPriorityBadge priority={schedule.priority} />
                        </div>
                        {schedule.description && (
                          <p className="text-xs text-slate-400 line-clamp-1">{schedule.description}</p>
                        )}
                        <div className="flex items-center gap-4 text-[11px] text-slate-500 pt-1">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            Next run: {schedule.next_run_at ? new Date(schedule.next_run_at).toLocaleString() : 'Not scheduled'}
                          </span>
                          {schedule.last_run_at && (
                            <span>Last run: {new Date(schedule.last_run_at).toLocaleDateString()}</span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={isTriggering}
                          onClick={() => handleTriggerNow(schedule.id, schedule.title)}
                          className="flex items-center gap-1 text-xs"
                          title="Generate incident ticket immediately"
                        >
                          <Play className="w-3.5 h-3.5 text-emerald-400" />
                          Run Now
                        </Button>
                        <button
                          type="button"
                          onClick={() => handleDelete(schedule.id)}
                          className="p-2 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                          title="Delete schedule"
                          aria-label={`Delete schedule ${schedule.title}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleCreateSchedule} className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <h4 className="text-sm font-semibold text-slate-200">Configure New Recurring Schedule</h4>
                <button
                  type="button"
                  onClick={() => setIsCreatingNew(false)}
                  className="text-xs text-slate-400 hover:text-slate-200"
                >
                  Cancel
                </button>
              </div>

              <div>
                <Input
                  id="schedule_title"
                  label="Schedule Title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Weekly Database Backup & Replication Check"
                  fullWidth
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Description</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                  className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Instructions for team responding to this ticket..."
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Select
                    id="schedule_frequency"
                    label="Frequency"
                    value={frequency}
                    onChange={(e) => setFrequency(e.target.value as RecurringFrequency)}
                    options={[
                      { value: 'DAILY', label: 'Daily' },
                      { value: 'WEEKLY', label: 'Weekly' },
                      { value: 'MONTHLY', label: 'Monthly' },
                    ]}
                    fullWidth
                  />
                </div>
                <div>
                  <Input
                    id="schedule_interval"
                    label="Interval Count"
                    type="number"
                    min="1"
                    value={intervalCount}
                    onChange={(e) => setIntervalCount(Math.max(1, parseInt(e.target.value, 10) || 1))}
                    fullWidth
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Select
                    id="schedule_priority"
                    label="Priority"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as IncidentPriority)}
                    options={[
                      { value: 'P1', label: 'P1 - Critical' },
                      { value: 'P2', label: 'P2 - High' },
                      { value: 'P3', label: 'P3 - Medium' },
                      { value: 'P4', label: 'P4 - Low' },
                    ]}
                    fullWidth
                  />
                </div>
                <div>
                  <Select
                    id="schedule_category"
                    label="Category"
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    options={[
                      { value: '', label: 'No category' },
                      ...categories.map((c) => ({ value: c.id, label: c.name })),
                    ]}
                    fullWidth
                  />
                </div>
              </div>

              <div>
                <Select
                  id="schedule_template"
                  label="Incident Template (Optional)"
                  value={templateId}
                  onChange={(e) => setTemplateId(e.target.value)}
                  options={[
                    { value: '', label: 'None (Use custom fields above)' },
                    ...templates.map((t) => ({ value: t.id, label: t.name })),
                  ]}
                  fullWidth
                />
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-800">
                <Button type="button" variant="secondary" onClick={() => setIsCreatingNew(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={isCreating}>
                  {isCreating ? 'Saving...' : 'Save Schedule'}
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
