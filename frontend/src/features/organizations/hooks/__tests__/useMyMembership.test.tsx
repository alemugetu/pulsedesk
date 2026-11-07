import { describe, it, expect, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useMyMembership } from '../useMyMembership';
import * as memberService from '../../services/memberService';
import type { Membership } from '../../types/membership';

vi.mock('../../services/memberService');
const mockedMemberService = vi.mocked(memberService);

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };
}

describe('useMyMembership', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetches current user membership and role permissions', async () => {
    const mockMembership = {
      id: 'mem-1',
      user: { id: 'user-1', email: 'user@example.com', first_name: 'Alex', last_name: 'G' },
      role: {
        id: 'role-1',
        name: 'Support Agent',
        slug: 'support-agent',
        description: 'Agent role',
        is_system_role: true,
        permissions: ['incident.view', 'incident.create', 'comment.create'],
      },
      status: 'ACTIVE' as const,
      created_at: '2026-01-01',
      updated_at: '2026-01-01',
    };

    mockedMemberService.getMyMembership.mockResolvedValue(mockMembership as unknown as Membership);

    const { result } = renderHook(() => useMyMembership('org-123'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(result.current.data).toEqual(mockMembership);
    expect(mockedMemberService.getMyMembership).toHaveBeenCalledWith('org-123');
  });

  it('does not fetch when organizationId is empty', () => {
    const { result } = renderHook(() => useMyMembership(null), {
      wrapper: createWrapper(),
    });

    expect(result.current.fetchStatus).toBe('idle');
    expect(mockedMemberService.getMyMembership).not.toHaveBeenCalled();
  });
});
