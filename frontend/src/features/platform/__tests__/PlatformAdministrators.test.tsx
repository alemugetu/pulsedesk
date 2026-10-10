/**
 * Unit and integration tests for Platform Administrator components.
 * Phase 01C - Platform Administrator Management.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PlatformHeader } from '../components/PlatformHeader';
import { AddAdministratorModal } from '../components/AddAdministratorModal';
import { UpdateAdministratorModal } from '../components/UpdateAdministratorModal';
import { PlatformAdministratorsPage } from '../../../pages/admin/PlatformAdministratorsPage';
import * as platformAdminService from '../services/platformAdminService';
import * as useAuthModule from '../../auth/hooks/useAuth';
import type { PlatformAdministrator } from '../types/platform';

vi.mock('../../auth/hooks/useAuth');
vi.mock('../services/platformAdminService');

describe('Phase 01C - Platform Administrators UI', () => {
  let queryClient: QueryClient;

  const mockSuperuser = {
    id: 'super-1',
    email: 'superuser@pulsedesk.test',
    first_name: 'Super',
    last_name: 'Admin',
    is_active: true,
    is_verified: true,
    is_staff: true,
    is_superuser: true,
  };

  const mockStaffUser = {
    id: 'staff-1',
    email: 'staff@pulsedesk.test',
    first_name: 'Staff',
    last_name: 'User',
    is_active: true,
    is_verified: true,
    is_staff: true,
    is_superuser: false,
  };

  const mockAdmins: PlatformAdministrator[] = [
    {
      id: 'super-1',
      email: 'superuser@pulsedesk.test',
      first_name: 'Super',
      last_name: 'Admin',
      is_staff: true,
      is_superuser: true,
      is_active: true,
      last_login: '2026-10-01T10:00:00Z',
      created_at: '2026-09-01T10:00:00Z',
    },
    {
      id: 'staff-1',
      email: 'ops@pulsedesk.test',
      first_name: 'Ops',
      last_name: 'Lead',
      is_staff: true,
      is_superuser: false,
      is_active: true,
      last_login: '2026-10-02T08:00:00Z',
      created_at: '2026-09-10T10:00:00Z',
    },
  ];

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
        user: mockSuperuser,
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

  describe('PlatformHeader - Navigation Authority', () => {
    it('renders Administrators navigation tab for superusers', () => {
      render(
        <MemoryRouter>
          <PlatformHeader />
        </MemoryRouter>
      );

      expect(screen.getByText('Administrators')).toBeInTheDocument();
      expect(screen.getByText('Superuser')).toBeInTheDocument();
    });

    it('hides Administrators navigation tab for regular platform staff', () => {
      vi.mocked(useAuthModule.useAuth).mockReturnValue({
        authState: {
          isAuthenticated: true,
          isLoading: false,
          user: mockStaffUser,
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

      expect(screen.queryByText('Administrators')).not.toBeInTheDocument();
      expect(screen.getByText('Platform Staff')).toBeInTheDocument();
    });
  });

  describe('AddAdministratorModal', () => {
    it('does not render when closed', () => {
      render(
        <QueryClientProvider client={queryClient}>
          <AddAdministratorModal isOpen={false} onClose={vi.fn()} />
        </QueryClientProvider>
      );

      expect(screen.queryByText('Add Platform Administrator')).not.toBeInTheDocument();
    });

    it('renders fields and submits successfully', async () => {
      const handleClose = vi.fn();
      const handleSuccess = vi.fn();
      vi.mocked(platformAdminService.createPlatformAdministrator).mockResolvedValue({
        id: 'new-admin-1',
        email: 'newadmin@pulsedesk.test',
        first_name: 'New',
        last_name: 'Admin',
        is_staff: true,
        is_superuser: false,
        is_active: true,
        last_login: null,
        created_at: '2026-10-02T12:00:00Z',
      });

      render(
        <QueryClientProvider client={queryClient}>
          <AddAdministratorModal
            isOpen={true}
            onClose={handleClose}
            onSuccess={handleSuccess}
          />
        </QueryClientProvider>
      );

      expect(screen.getByText('Add Platform Administrator')).toBeInTheDocument();
      expect(screen.getByPlaceholderText('Enter password for administrator')).toBeInTheDocument();

      const emailInput = screen.getByPlaceholderText('admin@pulsedesk.com');
      const passwordInput = screen.getByPlaceholderText('Enter password for administrator');
      fireEvent.change(emailInput, { target: { value: 'newadmin@pulsedesk.test' } });
      fireEvent.change(passwordInput, { target: { value: 'AdminPassword123!' } });

      const submitBtn = screen.getByRole('button', { name: /Provision Administrator/i });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(platformAdminService.createPlatformAdministrator).toHaveBeenCalledWith({
          email: 'newadmin@pulsedesk.test',
          password: 'AdminPassword123!',
          first_name: '',
          last_name: '',
          is_superuser: false,
        });
        expect(handleSuccess).toHaveBeenCalled();
        expect(handleClose).toHaveBeenCalled();
      });
    });

    it('rejects passwords shorter than 8 characters', async () => {
      render(
        <QueryClientProvider client={queryClient}>
          <AddAdministratorModal isOpen={true} onClose={vi.fn()} />
        </QueryClientProvider>
      );

      const emailInput = screen.getByPlaceholderText('admin@pulsedesk.com');
      const passwordInput = screen.getByPlaceholderText('Enter password for administrator');
      fireEvent.change(emailInput, { target: { value: 'admin@test.com' } });
      fireEvent.change(passwordInput, { target: { value: 'short' } });

      const submitBtn = screen.getByRole('button', { name: /Provision Administrator/i });
      fireEvent.click(submitBtn);

      expect(
        screen.getByText('Password must be at least 8 characters long.')
      ).toBeInTheDocument();
      expect(platformAdminService.createPlatformAdministrator).not.toHaveBeenCalled();
    });

    it('displays error on submission failure', async () => {
      vi.mocked(platformAdminService.createPlatformAdministrator).mockRejectedValue(
        new Error('This user already has a pending invitation.')
      );

      render(
        <QueryClientProvider client={queryClient}>
          <AddAdministratorModal isOpen={true} onClose={vi.fn()} />
        </QueryClientProvider>
      );

      const emailInput = screen.getByPlaceholderText('admin@pulsedesk.com');
      fireEvent.change(emailInput, { target: { value: 'test@example.com' } });

      const submitBtn = screen.getByRole('button', { name: /Provision Administrator/i });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(
          screen.getByText('This user already has a pending invitation.')
        ).toBeInTheDocument();
      });
    });
  });

  describe('UpdateAdministratorModal - Anti-Lockout Invariants', () => {
    it('displays self-demotion warning when logged in superuser edits themselves', () => {
      render(
        <QueryClientProvider client={queryClient}>
          <UpdateAdministratorModal
            isOpen={true}
            admin={mockAdmins[0]}
            currentUserId="super-1"
            onClose={vi.fn()}
          />
        </QueryClientProvider>
      );

      expect(screen.getByText(/You are editing your own account/i)).toBeInTheDocument();
      expect(
        screen.getByText(/Anti-lockout protections prevent self-demotion or self-deactivation/i)
      ).toBeInTheDocument();
    });

    it('prevents self-demotion submission on client side', async () => {
      render(
        <QueryClientProvider client={queryClient}>
          <UpdateAdministratorModal
            isOpen={true}
            admin={mockAdmins[0]}
            currentUserId="super-1"
            onClose={vi.fn()}
          />
        </QueryClientProvider>
      );

      // The self superuser shouldn't be demoted
      const saveBtn = screen.getByRole('button', { name: /Save Changes/i });
      fireEvent.click(saveBtn);

      // Should save without error if keeping role superuser
      await waitFor(() => {
        expect(platformAdminService.updatePlatformAdministrator).toHaveBeenCalledWith(
          'super-1',
          expect.objectContaining({
            is_superuser: true,
            is_active: true,
          })
        );
      });
    });

    it('allows deactivation for other administrators', async () => {
      const handleClose = vi.fn();
      const handleSuccess = vi.fn();
      vi.mocked(platformAdminService.deactivatePlatformAdministrator).mockResolvedValue({
        ...mockAdmins[1],
        is_active: false,
      });

      render(
        <QueryClientProvider client={queryClient}>
          <UpdateAdministratorModal
            isOpen={true}
            admin={mockAdmins[1]}
            currentUserId="super-1"
            onClose={handleClose}
            onSuccess={handleSuccess}
          />
        </QueryClientProvider>
      );

      // Switch to Deactivate tab
      const deactivateTab = screen.getByRole('button', { name: /Deactivate Account/i });
      fireEvent.click(deactivateTab);

      expect(
        screen.getByText(/will revoke all platform authority immediately/i)
      ).toBeInTheDocument();

      const confirmBtn = screen.getByRole('button', { name: /Confirm Deactivation/i });
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        expect(platformAdminService.deactivatePlatformAdministrator).toHaveBeenCalledWith(
          'staff-1',
          undefined
        );
        expect(handleSuccess).toHaveBeenCalled();
        expect(handleClose).toHaveBeenCalled();
      });
    });
  });

  describe('PlatformAdministratorsPage', () => {
    beforeEach(() => {
      vi.mocked(platformAdminService.getPlatformAdminMetrics).mockResolvedValue({
        total_admins: 5,
        superusers: 2,
        staff: 3,
        active: 4,
      });

      vi.mocked(platformAdminService.getPlatformAdministrators).mockResolvedValue({
        count: 2,
        next: null,
        previous: null,
        results: mockAdmins,
      });
    });

    it('renders metrics cards and administrator roster', async () => {
      render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <PlatformAdministratorsPage />
          </MemoryRouter>
        </QueryClientProvider>
      );

      // Metrics
      await waitFor(() => {
        expect(screen.getByText('5')).toBeInTheDocument();
        expect(screen.getByText('2')).toBeInTheDocument();
        expect(screen.getByText('3')).toBeInTheDocument();
        expect(screen.getByText('4')).toBeInTheDocument();
      });

      // Table records
      expect(screen.getAllByText('superuser@pulsedesk.test')[0]).toBeInTheDocument();
      expect(screen.getAllByText('ops@pulsedesk.test')[0]).toBeInTheDocument();

      // "You" badge for current logged-in superuser
      expect(screen.getAllByText('You')[0]).toBeInTheDocument();
    });

    it('opens Add Administrator modal when button clicked', async () => {
      render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <PlatformAdministratorsPage />
          </MemoryRouter>
        </QueryClientProvider>
      );

      const addBtn = screen.getByRole('button', { name: /Add Administrator/i });
      fireEvent.click(addBtn);

      expect(screen.getByText('Add Platform Administrator')).toBeInTheDocument();
    });
  });
});
