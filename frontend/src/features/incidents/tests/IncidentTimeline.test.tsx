import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { IncidentTimeline } from '../components/IncidentTimeline';
import { OrganizationContext, type OrganizationContextValue } from '../../organizations/context/organizationContextDef';
import * as incidentService from '../services/incidentService';
import type { TimelineEvent } from '../types/incident.types';

function renderWithContext(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const mockContext: OrganizationContextValue = {
    organizations: [],
    currentOrganization: { id: 'org-1', name: 'Test Org', slug: 'test-org' } as never,
    isLoadingOrganizations: false,
    isLoadingCurrent: false,
    organizationsError: null,
    currentError: null,
    hasOrganizations: true,
    selectOrganization: () => {},
    clearCurrentOrganization: () => {},
    createOrganization: async () => ({}) as never,
    refreshOrganizations: async () => {},
    hasPermission: () => true,
    getCurrentRole: () => 'admin',
  };

  return render(
    <QueryClientProvider client={queryClient}>
      <OrganizationContext.Provider value={mockContext}>
        {ui}
      </OrganizationContext.Provider>
    </QueryClientProvider>
  );
}

const mockTimelineEvents: TimelineEvent[] = [
  {
    id: 'ev-1',
    event_type: 'comment.created',
    category: 'comment',
    title: 'New Comment',
    description: 'Investigating network latency issues.',
    actor: { id: 'u-1', email: 'agent@example.com', first_name: 'John' },
    created_at: '2026-10-29T10:15:00Z',
    is_internal: false,
    metadata: {},
  },
  {
    id: 'ev-2',
    event_type: 'comment.created',
    category: 'comment',
    title: 'Internal Note',
    description: 'Internal diagnosis: database connection pool exhausted.',
    actor: { id: 'u-2', email: 'lead@example.com', first_name: 'Sarah' },
    created_at: '2026-10-29T10:20:00Z',
    is_internal: true,
    metadata: {},
  },
  {
    id: 'ev-3',
    event_type: 'incident.status_changed',
    category: 'status',
    title: 'Incident Status Transition',
    description: 'Status changed to IN_PROGRESS',
    actor: { id: 'u-1', email: 'agent@example.com' },
    created_at: '2026-10-29T10:25:00Z',
    is_internal: false,
    metadata: { old_status: 'OPEN', new_status: 'IN_PROGRESS' },
  },
];

describe('IncidentTimeline', () => {
  it('renders timeline header, event counts, and category tabs', async () => {
    vi.spyOn(incidentService, 'getIncidentTimeline').mockResolvedValue(mockTimelineEvents);

    renderWithContext(<IncidentTimeline incidentId="inc-1" />);

    expect(screen.getByText('Incident Timeline & Activity Feed')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /All Activity/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Notes & Comments/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Status & Lifecycle/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Attachments/i })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('3 events')).toBeInTheDocument();
      expect(screen.getAllByTestId('timeline-event-item')).toHaveLength(3);
    });
  });

  it('renders public comments and distinct internal notes with badge', async () => {
    vi.spyOn(incidentService, 'getIncidentTimeline').mockResolvedValue(mockTimelineEvents);

    renderWithContext(<IncidentTimeline incidentId="inc-1" />);

    await waitFor(() => {
      expect(screen.getByText('Investigating network latency issues.')).toBeInTheDocument();
      expect(screen.getByText('Public')).toBeInTheDocument();

      expect(screen.getByText('Internal diagnosis: database connection pool exhausted.')).toBeInTheDocument();
      expect(screen.getAllByText('Internal Note').length).toBeGreaterThanOrEqual(1);
    });
  });

  it('switches category tabs to filter timeline events', async () => {
    const timelineSpy = vi
      .spyOn(incidentService, 'getIncidentTimeline')
      .mockResolvedValue(mockTimelineEvents.filter((e) => e.category === 'status'));

    renderWithContext(<IncidentTimeline incidentId="inc-1" />);

    const statusTab = screen.getByTestId('timeline-tab-status');
    fireEvent.click(statusTab);

    await waitFor(() => {
      expect(timelineSpy).toHaveBeenCalledWith('org-1', 'inc-1', {
        category: 'status',
        ordering: '-created_at',
      });
    });
  });

  it('toggles chronological sort order', async () => {
    const timelineSpy = vi
      .spyOn(incidentService, 'getIncidentTimeline')
      .mockResolvedValue(mockTimelineEvents);

    renderWithContext(<IncidentTimeline incidentId="inc-1" />);

    const orderBtn = screen.getByTestId('timeline-order-toggle');
    expect(orderBtn).toHaveTextContent('Newest First');

    fireEvent.click(orderBtn);

    await waitFor(() => {
      expect(orderBtn).toHaveTextContent('Oldest First');
      expect(timelineSpy).toHaveBeenCalledWith('org-1', 'inc-1', {
        category: undefined,
        ordering: 'created_at',
      });
    });
  });

  it('renders empty state when no events exist for a filter', async () => {
    vi.spyOn(incidentService, 'getIncidentTimeline').mockResolvedValue([]);

    renderWithContext(<IncidentTimeline incidentId="inc-1" />);

    await waitFor(() => {
      expect(screen.getByText('No timeline events found')).toBeInTheDocument();
    });
  });
});
