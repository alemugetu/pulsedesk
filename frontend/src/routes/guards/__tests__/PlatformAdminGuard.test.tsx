import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { PlatformAdminGuard } from '../PlatformAdminGuard';
import type { UserProfile } from '../../../features/auth/types/auth';

let mockAuthState = {
  isAuthenticated: false,
  isLoading: false,
  user: null as UserProfile | null,
  error: null as string | null,
};

vi.mock('../../../features/auth/hooks/useAuth', () => ({
  useAuth: () => ({
    authState: mockAuthState,
  }),
}));

describe('PlatformAdminGuard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthState = {
      isAuthenticated: false,
      isLoading: false,
      user: null,
      error: null,
    };
  });

  it('renders loading state when auth is loading', () => {
    mockAuthState = {
      isAuthenticated: false,
      isLoading: true,
      user: null,
      error: null,
    };

    render(
      <MemoryRouter>
        <PlatformAdminGuard>
          <div>Protected Content</div>
        </PlatformAdminGuard>
      </MemoryRouter>
    );

    expect(screen.getByText('Verifying platform authority...')).toBeInTheDocument();
    expect(screen.queryByText('Protected Content')).not.toBeInTheDocument();
  });

  it('denies access with 404 when user is a regular tenant user without platform authority', () => {
    mockAuthState = {
      isAuthenticated: true,
      isLoading: false,
      user: {
        id: 'u1',
        email: 'tenant@example.com',
        is_active: true,
        is_verified: true,
        is_staff: false,
        is_superuser: false,
      },
      error: null,
    };

    render(
      <MemoryRouter>
        <PlatformAdminGuard>
          <div>Protected Content</div>
        </PlatformAdminGuard>
      </MemoryRouter>
    );

    expect(screen.getByText('404 - Page Not Found')).toBeInTheDocument();
    expect(screen.queryByText('Platform Administrator Access Required')).not.toBeInTheDocument();
    expect(screen.queryByText('Protected Content')).not.toBeInTheDocument();
  });

  it('allows access when user is platform staff', () => {
    mockAuthState = {
      isAuthenticated: true,
      isLoading: false,
      user: {
        id: 'u2',
        email: 'staff@example.com',
        is_active: true,
        is_verified: true,
        is_staff: true,
        is_superuser: false,
      },
      error: null,
    };

    render(
      <MemoryRouter>
        <PlatformAdminGuard>
          <div>Protected Content</div>
        </PlatformAdminGuard>
      </MemoryRouter>
    );

    expect(screen.getByText('Protected Content')).toBeInTheDocument();
    expect(screen.queryByText('Platform Administrator Access Required')).not.toBeInTheDocument();
  });

  it('allows access when user is platform superuser', () => {
    mockAuthState = {
      isAuthenticated: true,
      isLoading: false,
      user: {
        id: 'u3',
        email: 'superuser@example.com',
        is_active: true,
        is_verified: true,
        is_staff: true,
        is_superuser: true,
      },
      error: null,
    };

    render(
      <MemoryRouter>
        <PlatformAdminGuard>
          <div>Protected Content</div>
        </PlatformAdminGuard>
      </MemoryRouter>
    );

    expect(screen.getByText('Protected Content')).toBeInTheDocument();
  });

  it('denies staff when requireSuperuser is set and user is not superuser', () => {
    mockAuthState = {
      isAuthenticated: true,
      isLoading: false,
      user: {
        id: 'u4',
        email: 'staff.only@example.com',
        is_active: true,
        is_verified: true,
        is_staff: true,
        is_superuser: false,
      },
      error: null,
    };

    render(
      <MemoryRouter>
        <PlatformAdminGuard requireSuperuser>
          <div>Superuser Only Content</div>
        </PlatformAdminGuard>
      </MemoryRouter>
    );

    expect(screen.getByText('Platform Administrator Access Required')).toBeInTheDocument();
    expect(screen.getByText('This area requires platform superuser authority.')).toBeInTheDocument();
    expect(screen.queryByText('Superuser Only Content')).not.toBeInTheDocument();
  });

  it('allows superuser when requireSuperuser is set and user is superuser', () => {
    mockAuthState = {
      isAuthenticated: true,
      isLoading: false,
      user: {
        id: 'u5',
        email: 'superuser@example.com',
        is_active: true,
        is_verified: true,
        is_staff: true,
        is_superuser: true,
      },
      error: null,
    };

    render(
      <MemoryRouter>
        <PlatformAdminGuard requireSuperuser>
          <div>Superuser Only Content</div>
        </PlatformAdminGuard>
      </MemoryRouter>
    );

    expect(screen.getByText('Superuser Only Content')).toBeInTheDocument();
  });
});
