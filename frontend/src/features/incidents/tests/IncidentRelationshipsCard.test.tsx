/**
 * Unit tests for IncidentRelationshipsCard component
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { IncidentRelationshipsCard } from '../components/IncidentRelationshipsCard';
import type { Incident, IncidentRelationship } from '../types/incident.types';

const mockCreateRelationship = vi.fn();
const mockDeleteRelationship = vi.fn();
const mockRelationships: IncidentRelationship[] = [
  {
    id: 'rel-1',
    relationship_type: 'BLOCKS',
    raw_relationship_type: 'BLOCKS',
    is_source: true,
    related_incident: {
      id: 'inc-2',
      incident_number: 'INC-000002',
      title: 'Secondary Payment Gateway Failure',
      status: 'OPEN',
      priority: 'P1',
      category: { id: 'cat-1', name: 'Payments' },
    },
    created_by: { id: 'user-1', email: 'lead@example.com' },
    created_at: '2026-10-29T10:00:00Z',
  },
  {
    id: 'rel-2',
    relationship_type: 'IS_BLOCKED_BY',
    raw_relationship_type: 'BLOCKS',
    is_source: false,
    related_incident: {
      id: 'inc-3',
      incident_number: 'INC-000003',
      title: 'Network Switch Maintenance',
      status: 'IN_PROGRESS',
      priority: 'P2',
      category: null,
    },
    created_by: { id: 'user-2', email: 'netops@example.com' },
    created_at: '2026-10-29T09:00:00Z',
  },
];

vi.mock('../hooks/useIncidentRelationships', () => ({
  useIncidentRelationships: () => ({
    relationships: mockRelationships,
    isLoading: false,
    isCreating: false,
    isDeleting: false,
    createRelationship: mockCreateRelationship,
    deleteRelationship: mockDeleteRelationship,
  }),
}));

vi.mock('../../organizations/context/organizationContextDef', () => ({
  useOrganizationContext: () => ({
    hasPermission: vi.fn().mockReturnValue(true),
  }),
  useCurrentOrganization: () => ({
    id: 'org-123',
    name: 'Test Org',
  }),
}));

vi.mock('../hooks/useIncidents', () => ({
  useIncidents: () => ({
    data: {
      results: [
        {
          id: 'inc-4',
          incident_number: 'INC-000004',
          title: 'Database Replica Lag',
          status: 'OPEN',
        },
      ],
    },
    isLoading: false,
  }),
}));

describe('IncidentRelationshipsCard', () => {
  const mockIncident: Incident = {
    id: 'inc-1',
    incident_number: 'INC-000001',
    title: 'Primary Service Degraded',
    description: 'System down',
    status: 'OPEN',
    priority: 'P1',
    category: null,
    reporter: null,
    assignee: null,
    sla: null,
    created_at: '2026-10-29T08:00:00Z',
    updated_at: '2026-10-29T08:00:00Z',
    resolved_at: null,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders linked incident list with badges and metadata', () => {
    render(
      <MemoryRouter>
        <IncidentRelationshipsCard incident={mockIncident} />
      </MemoryRouter>
    );

    expect(
      screen.getByText(/linked incidents \(2\)/i)
    ).toBeInTheDocument();
    expect(screen.getByText('Blocks')).toBeInTheDocument();
    expect(screen.getByText('INC-000002')).toBeInTheDocument();
    expect(
      screen.getByText('Secondary Payment Gateway Failure')
    ).toBeInTheDocument();

    expect(screen.getByText('Blocked by')).toBeInTheDocument();
    expect(screen.getByText('INC-000003')).toBeInTheDocument();
  });

  it('calls deleteRelationship when unlink button is clicked', async () => {
    mockDeleteRelationship.mockResolvedValueOnce(undefined);

    render(
      <MemoryRouter>
        <IncidentRelationshipsCard incident={mockIncident} />
      </MemoryRouter>
    );

    const unlinkBtn = screen.getByRole('button', {
      name: /unlink inc-000002/i,
    });
    fireEvent.click(unlinkBtn);

    await waitFor(() => {
      expect(mockDeleteRelationship).toHaveBeenCalledWith('rel-1');
    });
  });

  it('opens LinkIncidentModal when link button is clicked', () => {
    render(
      <MemoryRouter>
        <IncidentRelationshipsCard incident={mockIncident} />
      </MemoryRouter>
    );

    const linkBtn = screen.getByTestId('link-incident-button');
    fireEvent.click(linkBtn);

    expect(
      screen.getByRole('heading', { name: /link incident/i })
    ).toBeInTheDocument();
  });
});
