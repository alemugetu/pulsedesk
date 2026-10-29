/**
 * Unit tests for RecurringSchedulesModal component.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { RecurringSchedulesModal } from '../components/RecurringSchedulesModal';
import type { RecurringIncidentSchedule } from '../types/incident.types';

const mockCreateSchedule = vi.fn();
const mockDeleteSchedule = vi.fn();
const mockTriggerSchedule = vi.fn();

const mockSchedules: RecurringIncidentSchedule[] = [
  {
    id: 'sched-1',
    title: 'Weekly DB Check',
    description: 'Verify DB replication and storage',
    priority: 'P2',
    category: { id: 'cat-1', name: 'Database' },
    assignee: null,
    template: null,
    frequency: 'WEEKLY',
    interval_count: 1,
    next_run_at: '2026-11-05T00:00:00Z',
    last_run_at: null,
    is_active: true,
    created_by: { id: 'user-1', email: 'admin@example.com' },
    created_at: '2026-10-29T00:00:00Z',
    updated_at: '2026-10-29T00:00:00Z',
  },
];

vi.mock('../hooks/useRecurringSchedules', () => ({
  useRecurringSchedules: () => ({
    schedules: mockSchedules,
    isLoading: false,
    createSchedule: mockCreateSchedule,
    isCreating: false,
    deleteSchedule: mockDeleteSchedule,
    triggerSchedule: mockTriggerSchedule,
    isTriggering: false,
  }),
}));

vi.mock('../hooks/useIncidentCategories', () => ({
  useIncidentCategories: () => ({
    data: [{ id: 'cat-1', name: 'Database' }],
  }),
}));

vi.mock('../hooks/useIncidentTemplates', () => ({
  useIncidentTemplates: () => ({
    templates: [],
  }),
}));

vi.mock('../../organizations/context/organizationContextDef', () => ({
  useCurrentOrganization: () => ({
    id: 'org-123',
    name: 'Acme Tech',
  }),
}));

describe('RecurringSchedulesModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('does not render when isOpen is false', () => {
    const { container } = render(
      <RecurringSchedulesModal isOpen={false} onClose={vi.fn()} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders active schedules list when open', () => {
    render(<RecurringSchedulesModal isOpen={true} onClose={vi.fn()} />);

    expect(screen.getByText('Recurring Incident Schedules')).toBeInTheDocument();
    expect(screen.getByText('Weekly DB Check')).toBeInTheDocument();
    expect(screen.getByText(/WEEKLY/)).toBeInTheDocument();
    expect(screen.getByText('Run Now')).toBeInTheDocument();
  });

  it('triggers manual run on "Run Now" click', async () => {
    mockTriggerSchedule.mockResolvedValueOnce({
      id: 'inc-new-1',
      incident_number: 'INC-000099',
      title: 'Weekly DB Check (2026-10-29)',
    });

    render(<RecurringSchedulesModal isOpen={true} onClose={vi.fn()} />);

    const runNowBtn = screen.getByRole('button', { name: /Run Now/i });
    fireEvent.click(runNowBtn);

    await waitFor(() => {
      expect(mockTriggerSchedule).toHaveBeenCalledWith('sched-1');
      expect(screen.getByText(/Triggered incident INC-000099/i)).toBeInTheDocument();
    });
  });

  it('calls deleteSchedule when delete button is clicked', async () => {
    mockDeleteSchedule.mockResolvedValueOnce(undefined);

    render(<RecurringSchedulesModal isOpen={true} onClose={vi.fn()} />);

    const deleteBtn = screen.getByRole('button', { name: /Delete schedule Weekly DB Check/i });
    fireEvent.click(deleteBtn);

    await waitFor(() => {
      expect(mockDeleteSchedule).toHaveBeenCalledWith('sched-1');
      expect(screen.getByText('Schedule removed.')).toBeInTheDocument();
    });
  });
});
