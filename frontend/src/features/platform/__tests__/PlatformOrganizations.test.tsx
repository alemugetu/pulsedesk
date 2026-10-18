/**
 * Unit and integration tests for Platform Organizations components.
 * Phase 01B - Platform Organization Control & Management.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PlatformHeader } from '../components/PlatformHeader';
import { StatusTransitionModal } from '../components/StatusTransitionModal';
import { PlatformOrganizationsPage } from '../../../pages/admin/PlatformOrganizationsPage';
import * as platformService from '../services/platformOrganizationService';
import * as useAuthModule from '../../auth/hooks/useAuth';

vi.mock('../../auth/hooks/useAuth');
vi.mock('../services/platformOrganizationService');

describe('Phase 01B - Platform Organizations UI', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });
    vi.clearAllMocks();

    vi.mocked(useAuthModule.useAuth).mockReturnValue({
      authState: {
        isAuthenticated: true,
        isLoading: false,
        user: {
          id: 'admin-1',
          email: 'admin@pulsedesk.test',
          first_name: 'Admin',
          last_name: 'User',
          is_active: true,
          is_verified: true,
          is_staff: true,
          is_superuser: true,
        },
        error: null,
      },
      login: vi.fn(),
      register: vi.fn(),
      logout: vi.fn(),
      refreshToken: vi.fn(),
      verifyEmail: vi.fn(),
      resendVerification: vi.fn(),
      requestPasswordReset: vi.fn(),
      confirmPasswordReset: vi.fn(),
      clearError: vi.fn(),
    } as unknown as ReturnType<typeof useAuthModule.useAuth>);
  });

  describe('PlatformHeader', () => {
    it('renders platform branding and superuser badge', () => {
      render(
        <MemoryRouter>
          <PlatformHeader />
        </MemoryRouter>
      );

      expect(screen.getByText('Platform Admin')).toBeInTheDocument();
      expect(screen.getByText('Superuser')).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /^organizations$/i })).not.toBeInTheDocument();
      expect(screen.getByText('Authority Status')).toBeInTheDocument();
      expect(screen.getByText('Back to App')).toBeInTheDocument();
    });

    it('renders staff badge for non-superuser staff', () => {
      vi.mocked(useAuthModule.useAuth).mockReturnValue({
        authState: {
          isAuthenticated: true,
          isLoading: false,
          user: {
            id: 'staff-1',
            email: 'staff@pulsedesk.test',
            first_name: 'Staff',
            last_name: 'User',
            is_active: true,
            is_verified: true,
            is_staff: true,
            is_superuser: false,
          },
          error: null,
        },
        login: vi.fn(),
        register: vi.fn(),
        logout: vi.fn(),
        refreshToken: vi.fn(),
        verifyEmail: vi.fn(),
        resendVerification: vi.fn(),
        requestPasswordReset: vi.fn(),
        confirmPasswordReset: vi.fn(),
        clearError: vi.fn(),
      } as unknown as ReturnType<typeof useAuthModule.useAuth>);

      render(
        <MemoryRouter>
          <PlatformHeader />
        </MemoryRouter>
      );

      expect(screen.getByText('Platform Staff')).toBeInTheDocument();
    });
  });

  describe('StatusTransitionModal', () => {
    it('renders suspend modal details and calls onConfirm with reason', async () => {
      const handleConfirm = vi.fn().mockResolvedValue(undefined);
      const handleClose = vi.fn();

      render(
        <StatusTransitionModal
          isOpen={true}
          onClose={handleClose}
          onConfirm={handleConfirm}
          organizationName="Acme Corp"
          actionType="suspend"
        />
      );

      expect(screen.getByText('Suspend Organization')).toBeInTheDocument();
      expect(
        screen.getByText(/Suspending "Acme Corp" will immediately block all tenant users/)
      ).toBeInTheDocument();

      const input = screen.getByPlaceholderText(/Reason for suspension/);
      fireEvent.change(input, { target: { value: 'Non-payment breach' } });

      const submitBtn = screen.getByRole('button', { name: 'Confirm Suspension' });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(handleConfirm).toHaveBeenCalledWith('Non-payment breach');
        expect(handleClose).toHaveBeenCalled();
      });
    });

    it('renders reactivate modal details correctly', () => {
      render(
        <StatusTransitionModal
          isOpen={true}
          onClose={vi.fn()}
          onConfirm={vi.fn()}
          organizationName="Acme Corp"
          actionType="reactivate"
        />
      );

      expect(screen.getByText('Reactivate Organization')).toBeInTheDocument();
      expect(
        screen.getByText(/Reactivating "Acme Corp" will immediately restore normal access/)
      ).toBeInTheDocument();
    });

    it('renders archive modal details correctly', () => {
      render(
        <StatusTransitionModal
          isOpen={true}
          onClose={vi.fn()}
          onConfirm={vi.fn()}
          organizationName="Acme Corp"
          actionType="archive"
        />
      );

      expect(screen.getByText('Archive Organization')).toBeInTheDocument();
      expect(screen.getByText(/Archiving "Acme Corp" marks it as permanently archived/)).toBeInTheDocument();
    });

    it('renders unarchive modal details correctly and calls onConfirm with reason', async () => {
      const handleConfirm = vi.fn().mockResolvedValue(undefined);
      const handleClose = vi.fn();

      render(
        <StatusTransitionModal
          isOpen={true}
          onClose={handleClose}
          onConfirm={handleConfirm}
          organizationName="Acme Corp"
          actionType="unarchive"
        />
      );

      expect(screen.getByText('Restore Organization from Archive')).toBeInTheDocument();
      expect(
        screen.getByText(/Restoring "Acme Corp" from archive will return it to Active status/)
      ).toBeInTheDocument();

      const input = screen.getByPlaceholderText(/Reason for restoring/);
      fireEvent.change(input, { target: { value: 'Contract renewed' } });

      const submitBtn = screen.getByRole('button', { name: 'Confirm Restore' });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(handleConfirm).toHaveBeenCalledWith('Contract renewed');
        expect(handleClose).toHaveBeenCalled();
      });
    });
  });

  describe('PlatformOrganizationsPage', () => {
    it('renders organization directory with metrics and table data', async () => {
      vi.mocked(platformService.getPlatformOrganizationMetrics).mockResolvedValue({
        total: 2,
        active: 1,
        suspended: 1,
        archived: 0,
      });

      vi.mocked(platformService.getPlatformOrganizations).mockResolvedValue({
        count: 2,
        next: null,
        previous: null,
        results: [
          {
            id: 'org-1',
            name: 'Alpha Technologies',
            slug: 'alpha-tech',
            status: 'ACTIVE',
            members_count: 5,
            incidents_count: 12,
            owner: {
              id: 'user-1',
              email: 'owner@alpha.com',
              first_name: 'John',
              last_name: 'Doe',
              full_name: 'John Doe',
            },
            created_at: '2026-09-01T00:00:00Z',
            updated_at: '2026-09-01T00:00:00Z',
          },
          {
            id: 'org-2',
            name: 'Beta Global',
            slug: 'beta-global',
            status: 'SUSPENDED',
            members_count: 2,
            incidents_count: 4,
            owner: {
              id: 'user-2',
              email: 'owner@beta.com',
              first_name: 'Alice',
              last_name: 'Smith',
              full_name: 'Alice Smith',
            },
            created_at: '2026-09-02T00:00:00Z',
            updated_at: '2026-09-02T00:00:00Z',
          },
        ],
      });

      render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <PlatformOrganizationsPage />
          </MemoryRouter>
        </QueryClientProvider>
      );

      await waitFor(() => {
        expect(screen.getByText('Customer Organizations')).toBeInTheDocument();
        expect(screen.getAllByText('Alpha Technologies')[0]).toBeInTheDocument();
        expect(screen.getAllByText('Beta Global')[0]).toBeInTheDocument();
        expect(screen.getAllByText('alpha-tech')[0]).toBeInTheDocument();
        expect(screen.getAllByText('beta-global')[0]).toBeInTheDocument();
        expect(screen.getAllByText('John Doe')[0]).toBeInTheDocument();
        expect(screen.getAllByText('Alice Smith')[0]).toBeInTheDocument();
        expect(screen.getAllByRole('button', { name: 'Suspend' })[0]).toBeInTheDocument();
        expect(screen.getAllByRole('button', { name: 'Reactivate' })[0]).toBeInTheDocument();
      });
    });

    it('renders unarchive button for archived organizations and handles unarchive flow', async () => {
      vi.mocked(platformService.getPlatformOrganizationMetrics).mockResolvedValue({
        total: 1,
        active: 0,
        suspended: 0,
        archived: 1,
      });

      vi.mocked(platformService.getPlatformOrganizations).mockResolvedValue({
        count: 1,
        next: null,
        previous: null,
        results: [
          {
            id: 'org-archived-1',
            name: 'Gamma Systems',
            slug: 'gamma-sys',
            status: 'ARCHIVED',
            members_count: 3,
            incidents_count: 8,
            owner: {
              id: 'user-3',
              email: 'owner@gamma.com',
              first_name: 'Bob',
              last_name: 'Jones',
              full_name: 'Bob Jones',
            },
            created_at: '2026-09-03T00:00:00Z',
            updated_at: '2026-09-03T00:00:00Z',
          },
        ],
      });

      vi.mocked(platformService.unarchivePlatformOrganization).mockResolvedValue({
        id: 'org-archived-1',
        name: 'Gamma Systems',
        slug: 'gamma-sys',
        status: 'ACTIVE',
        members_count: 3,
        incidents_count: 8,
        owner: null,
        recent_audit_logs: [],
        created_at: '2026-09-03T00:00:00Z',
        updated_at: '2026-09-03T00:00:00Z',
      });

      render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <PlatformOrganizationsPage />
          </MemoryRouter>
        </QueryClientProvider>
      );

      await waitFor(() => {
        expect(screen.getAllByText('Gamma Systems')[0]).toBeInTheDocument();
        expect(screen.getAllByRole('button', { name: 'Unarchive' })[0]).toBeInTheDocument();
      });

      // Click Unarchive
      fireEvent.click(screen.getAllByRole('button', { name: 'Unarchive' })[0]);

      // Verify modal opens
      expect(screen.getByText('Restore Organization from Archive')).toBeInTheDocument();
      const input = screen.getByPlaceholderText(/Reason for restoring/);
      fireEvent.change(input, { target: { value: 'Customer returned' } });

      const confirmBtn = screen.getByRole('button', { name: 'Confirm Restore' });
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        expect(platformService.unarchivePlatformOrganization).toHaveBeenCalledWith(
          'org-archived-1',
          'Customer returned'
        );
      });
    });
  });

});
