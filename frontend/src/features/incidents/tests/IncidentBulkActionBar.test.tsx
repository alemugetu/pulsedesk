/**
 * Unit tests for IncidentBulkActionBar component
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { IncidentBulkActionBar } from '../components/IncidentBulkActionBar';

const mockPerformBulkActionAsync = vi.fn();
const mockUseOrganizationMembers = vi.fn();

vi.mock('../hooks/useBulkIncidentActions', () => ({
  useBulkIncidentActions: () => ({
    performBulkActionAsync: mockPerformBulkActionAsync,
    isLoading: false,
  }),
}));

vi.mock('../../organizations/context/organizationContextDef', () => ({
  useCurrentOrganization: () => ({
    id: 'org-123',
    name: 'Test Org',
  }),
}));

vi.mock('../../organizations/hooks/useOrganizationMembers', () => ({
  useOrganizationMembers: () => mockUseOrganizationMembers(),
}));

describe('IncidentBulkActionBar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseOrganizationMembers.mockReturnValue({
      data: [
        { id: 'member-1', user: { email: 'alice@example.com' }, status: 'ACTIVE' },
        { id: 'member-2', user: { email: 'bob@example.com' }, status: 'ACTIVE' },
      ],
    });
  });

  it('renders nothing when selectedCount is 0', () => {
    const { container } = render(
      <IncidentBulkActionBar
        selectedCount={0}
        selectedIds={[]}
        onClearSelection={() => {}}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders selection counter and action buttons when items are selected', () => {
    render(
      <IncidentBulkActionBar
        selectedCount={3}
        selectedIds={['inc-1', 'inc-2', 'inc-3']}
        onClearSelection={() => {}}
      />
    );

    expect(screen.getByText('3 incidents selected')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /set status/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /set priority/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /set assignee/i })).toBeInTheDocument();
  });

  it('calls onClearSelection when clear selection button is clicked', () => {
    const handleClear = vi.fn();
    render(
      <IncidentBulkActionBar
        selectedCount={2}
        selectedIds={['inc-1', 'inc-2']}
        onClearSelection={handleClear}
      />
    );

    const clearButton = screen.getByRole('button', { name: /clear selection/i });
    fireEvent.click(clearButton);
    expect(handleClear).toHaveBeenCalledTimes(1);
  });

  it('opens status dropdown and performs bulk status transition', async () => {
    mockPerformBulkActionAsync.mockResolvedValueOnce({
      total: 2,
      succeeded: 2,
      failed: 0,
      results: [{ incident_id: 'inc-1', success: true }, { incident_id: 'inc-2', success: true }],
    });

    const handleClear = vi.fn();
    render(
      <IncidentBulkActionBar
        selectedCount={2}
        selectedIds={['inc-1', 'inc-2']}
        onClearSelection={handleClear}
      />
    );

    const statusBtn = screen.getByRole('button', { name: /set status/i });
    fireEvent.click(statusBtn);

    const ackOption = screen.getByRole('button', { name: /acknowledge/i });
    expect(ackOption).toBeInTheDocument();

    fireEvent.click(ackOption);

    await waitFor(() => {
      expect(mockPerformBulkActionAsync).toHaveBeenCalledWith({
        incident_ids: ['inc-1', 'inc-2'],
        action: 'set_status',
        status: 'ACKNOWLEDGED',
      });
      expect(handleClear).toHaveBeenCalledTimes(1);
    });
  });

  it('performs bulk priority change when priority option selected', async () => {
    mockPerformBulkActionAsync.mockResolvedValueOnce({
      total: 2,
      succeeded: 2,
      failed: 0,
      results: [],
    });

    const handleClear = vi.fn();
    render(
      <IncidentBulkActionBar
        selectedCount={2}
        selectedIds={['inc-1', 'inc-2']}
        onClearSelection={handleClear}
      />
    );

    const priorityBtn = screen.getByRole('button', { name: /set priority/i });
    fireEvent.click(priorityBtn);

    const p1Option = screen.getByRole('button', { name: /p1 — critical/i });
    fireEvent.click(p1Option);

    await waitFor(() => {
      expect(mockPerformBulkActionAsync).toHaveBeenCalledWith({
        incident_ids: ['inc-1', 'inc-2'],
        action: 'set_priority',
        priority: 'P1',
      });
    });
  });
});
