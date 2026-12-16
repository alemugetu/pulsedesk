import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { Sidebar } from '../../../components/navigation/Sidebar';
import { OrganizationSwitcher } from '../../../components/navigation/OrganizationSwitcher';
import { OrganizationsPage } from '../OrganizationsPage';

const mockEmptyOrgContext = {
  organizations: [],
  currentOrganization: null,
  isLoadingOrganizations: false,
  isLoadingCurrent: false,
  organizationsError: null,
  currentError: null,
  hasOrganizations: false,
  selectOrganization: vi.fn(),
  clearCurrentOrganization: vi.fn(),
  createOrganization: vi.fn(),
  refreshOrganizations: vi.fn(),
  hasPermission: vi.fn(() => false),
  getCurrentRole: vi.fn(() => null),
  userPermissions: [],
  currentUserRole: null,
};

vi.mock('../../../features/organizations/context/organizationContextDef', () => ({
  useOrganizationContext: () => mockEmptyOrgContext,
  useOptionalOrganizationContext: () => mockEmptyOrgContext,
}));

vi.mock('../../../features/auth/hooks/useAuth', () => ({
  useAuth: () => ({
    authState: {
      isAuthenticated: true,
      isLoading: false,
      user: {
        id: 'user-1',
        email: 'newuser@example.com',
        first_name: 'New',
        last_name: 'User',
        is_active: true,
        is_verified: true,
        is_staff: false,
        is_superuser: false,
      },
      error: null,
    },
  }),
}));

function renderWithProviders(ui: React.ReactElement, initialEntries: string[] = ['/app']) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe('New user organization onboarding', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows Organizations tab in Sidebar even when user has no organizations', () => {
    renderWithProviders(<Sidebar />);
    const orgLink = screen.getByRole('link', { name: /Navigate to organizations page/i });
    expect(orgLink).toBeInTheDocument();
    expect(orgLink).toHaveAttribute('href', '/app/organizations');
  });

  it('enables OrganizationSwitcher when user has no organizations and exposes Create Organization', async () => {
    const user = userEvent.setup();
    renderWithProviders(<OrganizationSwitcher />);

    const switcherButton = screen.getByRole('button', { name: /Current organization:/i });
    expect(switcherButton).toBeEnabled();

    await user.click(switcherButton);
    expect(screen.getByText('No organizations yet')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Create Organization/i })).toBeInTheDocument();
  });

  it('shows Create Organization action in empty OrganizationsPage and opens form on click', async () => {
    const user = userEvent.setup();
    renderWithProviders(<OrganizationsPage />, ['/app/organizations']);

    const buttons = screen.getAllByRole('button', { name: /Create Organization/i });
    expect(buttons.length).toBeGreaterThanOrEqual(2);

    await user.click(buttons[0]);
    expect(screen.getByLabelText(/Create organization form/i)).toBeInTheDocument();
  });
});
