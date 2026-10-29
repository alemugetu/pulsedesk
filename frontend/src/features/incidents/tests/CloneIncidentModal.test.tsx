/**
 * Unit tests for CloneIncidentModal component
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { CloneIncidentModal } from '../components/CloneIncidentModal';
import type { Incident } from '../types/incident.types';

const mockNavigate = vi.fn();
const mockCloneIncidentAsync = vi.fn();

vi.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
}));

vi.mock('../hooks/useCloneIncident', () => ({
  useCloneIncident: () => ({
    cloneIncidentAsync: mockCloneIncidentAsync,
    isCloning: false,
  }),
}));

vi.mock('../hooks/useIncidentCategories', () => ({
  useIncidentCategories: () => ({
    data: [{ id: 'cat-1', name: 'Database' }],
    isLoading: false,
  }),
}));

vi.mock('../../organizations/context/organizationContextDef', () => ({
  useCurrentOrganization: () => ({
    id: 'org-123',
    name: 'Test Org',
  }),
}));

describe('CloneIncidentModal', () => {
  const mockIncident: Incident = {
    id: 'inc-original-123',
    incident_number: 'INC-000042',
    title: 'High CPU on Worker Nodes',
    description: 'Worker nodes spike to 100% CPU under load',
    status: 'OPEN',
    priority: 'P2',
    category: { id: 'cat-1', name: 'Database' },
    reporter: { id: 'user-1', email: 'dev@example.com' },
    assignee: { id: 'assignee-1', user: { id: 'user-2', email: 'oncall@example.com' } },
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
      <CloneIncidentModal incident={mockIncident} isOpen={false} onClose={() => {}} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders with pre-populated clone values when open', () => {
    render(<CloneIncidentModal incident={mockIncident} isOpen={true} onClose={() => {}} />);

    expect(screen.getByRole('heading', { name: /clone incident/i })).toBeInTheDocument();
    expect(screen.getByDisplayValue('Clone: High CPU on Worker Nodes')).toBeInTheDocument();
    expect(
      screen.getByDisplayValue('Worker nodes spike to 100% CPU under load')
    ).toBeInTheDocument();
    expect(
      screen.getByText(/copy current assignee \(oncall@example\.com\)/i)
    ).toBeInTheDocument();
  });

  it('submits clone request and navigates to cloned incident on success', async () => {
    mockCloneIncidentAsync.mockResolvedValueOnce({
      id: 'inc-cloned-456',
      incident_number: 'INC-000043',
    });

    const handleClose = vi.fn();
    render(
      <CloneIncidentModal incident={mockIncident} isOpen={true} onClose={handleClose} />
    );

    const submitBtn = screen.getByRole('button', { name: /^clone incident$/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mockCloneIncidentAsync).toHaveBeenCalledWith({
        incidentId: 'inc-original-123',
        data: {
          title: 'Clone: High CPU on Worker Nodes',
          description: 'Worker nodes spike to 100% CPU under load',
          priority: 'P2',
          category_id: 'cat-1',
          copy_assignee: false,
        },
      });
      expect(handleClose).toHaveBeenCalled();
      expect(mockNavigate).toHaveBeenCalledWith('/app/incidents/inc-cloned-456');
    });
  });
});
