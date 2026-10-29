/**
 * Unit tests for MergeIncidentModal component
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MergeIncidentModal } from '../components/MergeIncidentModal';
import type { Incident } from '../types/incident.types';

const mockMergeIncidentsAsync = vi.fn();

vi.mock('../hooks/useMergeIncidents', () => ({
  useMergeIncidents: () => ({
    mergeIncidentsAsync: mockMergeIncidentsAsync,
    isMerging: false,
  }),
}));

vi.mock('../hooks/useIncidents', () => ({
  useIncidents: () => ({
    data: {
      results: [
        {
          id: 'inc-primary',
          incident_number: 'INC-000001',
          title: 'Primary Incident',
          status: 'OPEN',
          priority: 'P1',
        },
        {
          id: 'inc-secondary-1',
          incident_number: 'INC-000002',
          title: 'Duplicate Outage Report A',
          status: 'OPEN',
          priority: 'P2',
        },
        {
          id: 'inc-secondary-2',
          incident_number: 'INC-000003',
          title: 'Duplicate Outage Report B',
          status: 'ACKNOWLEDGED',
          priority: 'P3',
        },
      ],
    },
    isLoading: false,
  }),
}));

describe('MergeIncidentModal', () => {
  const mockPrimary: Incident = {
    id: 'inc-primary',
    incident_number: 'INC-000001',
    title: 'Primary Incident',
    description: 'Master record',
    status: 'OPEN',
    priority: 'P1',
    category: null,
    reporter: null,
    assignee: null,
    sla: null,
    created_at: '2026-10-29T00:00:00Z',
    updated_at: '2026-10-29T00:00:00Z',
    resolved_at: null,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('does not render when isOpen is false', () => {
    const { container } = render(
      <MergeIncidentModal primaryIncident={mockPrimary} isOpen={false} onClose={() => {}} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders candidates and allows selecting secondary incidents', () => {
    render(
      <MergeIncidentModal primaryIncident={mockPrimary} isOpen={true} onClose={() => {}} />
    );

    expect(
      screen.getByRole('heading', { name: /merge incidents/i })
    ).toBeInTheDocument();
    // Excludes inc-primary itself
    expect(screen.queryByTestId('merge-candidate-inc-primary')).toBeNull();
    // Includes secondary candidates
    expect(screen.getByTestId('merge-candidate-inc-secondary-1')).toBeInTheDocument();
    expect(screen.getByTestId('merge-candidate-inc-secondary-2')).toBeInTheDocument();
  });

  it('submits merge request with selected incidents and reason', async () => {
    mockMergeIncidentsAsync.mockResolvedValueOnce({
      merged_count: 1,
      merged_incident_ids: ['inc-secondary-1'],
    });

    const handleClose = vi.fn();
    render(
      <MergeIncidentModal primaryIncident={mockPrimary} isOpen={true} onClose={handleClose} />
    );

    // Select candidate 1
    const candidate1 = screen.getByTestId('merge-candidate-inc-secondary-1');
    fireEvent.click(candidate1);

    // Input reason
    const reasonInput = screen.getByPlaceholderText(/duplicate notification/i);
    fireEvent.change(reasonInput, {
      target: { value: 'Identical stack trace on payment processor' },
    });

    // Submit
    const submitBtn = screen.getByRole('button', { name: /merge 1 incident/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mockMergeIncidentsAsync).toHaveBeenCalledWith({
        incidentId: 'inc-primary',
        data: {
          secondary_incident_ids: ['inc-secondary-1'],
          reason: 'Identical stack trace on payment processor',
        },
      });
      expect(handleClose).toHaveBeenCalled();
    });
  });
});
