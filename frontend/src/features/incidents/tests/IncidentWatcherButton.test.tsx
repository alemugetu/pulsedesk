import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { IncidentWatcherButton } from '../components/IncidentWatcherButton';
import { OrganizationContext, type OrganizationContextValue } from '../../organizations/context/organizationContextDef';
import * as incidentService from '../services/incidentService';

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

describe('IncidentWatcherButton', () => {
  it('renders initial Watch button and watcher count', () => {
    vi.spyOn(incidentService, 'getIncidentWatchers').mockResolvedValue({
      is_watching: false,
      watchers_count: 2,
      watchers: [
        {
          id: 'w-1',
          user: { id: 'u-1', email: 'agent@example.com', first_name: 'Alex' },
          created_at: '2026-10-29T10:00:00Z',
        },
        {
          id: 'w-2',
          user: { id: 'u-2', email: 'lead@example.com', first_name: 'Sarah' },
          created_at: '2026-10-29T10:05:00Z',
        },
      ],
    });

    renderWithContext(
      <IncidentWatcherButton
        incidentId="inc-1"
        initialIsWatching={false}
        initialWatchersCount={2}
      />
    );

    expect(screen.getByTestId('incident-watch-toggle')).toBeInTheDocument();
    expect(screen.getByText('Watch')).toBeInTheDocument();
    expect(screen.getByTestId('incident-watchers-count')).toHaveTextContent('2');
  });

  it('renders Watching state when isWatching is true', async () => {
    vi.spyOn(incidentService, 'getIncidentWatchers').mockResolvedValue({
      is_watching: true,
      watchers_count: 1,
      watchers: [
        {
          id: 'w-1',
          user: { id: 'u-1', email: 'agent@example.com' },
          created_at: '2026-10-29T10:00:00Z',
        },
      ],
    });

    renderWithContext(
      <IncidentWatcherButton
        incidentId="inc-1"
        initialIsWatching={true}
        initialWatchersCount={1}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Watching')).toBeInTheDocument();
    });
  });

  it('toggles watch subscription when clicked', async () => {
    const toggleSpy = vi.spyOn(incidentService, 'toggleIncidentWatch').mockResolvedValue({
      is_watching: true,
      watchers_count: 1,
      watchers: [
        {
          id: 'w-new',
          user: { id: 'u-self', email: 'current@example.com' },
          created_at: '2026-10-29T10:10:00Z',
        },
      ],
    });

    renderWithContext(
      <IncidentWatcherButton
        incidentId="inc-1"
        initialIsWatching={false}
        initialWatchersCount={0}
      />
    );

    const toggleBtn = screen.getByTestId('incident-watch-toggle');
    fireEvent.click(toggleBtn);

    await waitFor(() => {
      expect(toggleSpy).toHaveBeenCalledWith('org-1', 'inc-1', undefined);
    });
  });

  it('opens and closes watchers popover showing active subscribers', async () => {
    vi.spyOn(incidentService, 'getIncidentWatchers').mockResolvedValue({
      is_watching: true,
      watchers_count: 1,
      watchers: [
        {
          id: 'w-1',
          user: { id: 'u-1', email: 'agent@example.com', first_name: 'John', last_name: 'Doe' },
          created_at: '2026-10-29T10:00:00Z',
        },
      ],
    });

    renderWithContext(
      <IncidentWatcherButton
        incidentId="inc-1"
        initialIsWatching={true}
        initialWatchersCount={1}
      />
    );

    const dropdownBtn = screen.getByTestId('incident-watchers-dropdown-btn');
    fireEvent.click(dropdownBtn);

    expect(screen.getByTestId('incident-watchers-popover')).toBeInTheDocument();
    expect(screen.getByText('Incident Subscribers')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('John Doe')).toBeInTheDocument();
      expect(screen.getByText('agent@example.com')).toBeInTheDocument();
    });
  });
});
