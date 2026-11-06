/**
 * Hook to fetch the current authenticated user's active membership, role,
 * and permissions in the current organization.
 * 
 * Tenant-scoped query key: ['organizations', organizationId, 'my-membership']
 */

import { useQuery } from '@tanstack/react-query';
import { getMyMembership } from '../services/memberService';
import type { Membership } from '../types/membership';

export function useMyMembership(organizationId: string | null | undefined) {
  return useQuery<Membership, Error>({
    queryKey: ['organizations', organizationId, 'my-membership'] as const,
    queryFn: () => getMyMembership(organizationId!),
    enabled: Boolean(organizationId),
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
}

