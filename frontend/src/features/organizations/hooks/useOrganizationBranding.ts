/**
 * Hook for managing organization branding with TanStack Query.
 *
 * Scopes branding query keys to the active organization ID,
 * ensuring automatic cache invalidation and tenant isolation on organization switch.
 */

import { useState, useContext, useMemo } from 'react';
import { useQuery, useMutation, QueryClient, QueryClientContext } from '@tanstack/react-query';
import {
  getOrganizationBranding,
  saveOrganizationLogo,
  removeOrganizationLogo,
} from '../services/brandingService';
import { useOrganizationContext, type OrganizationContextValue } from '../context/organizationContextDef';
import type { OrganizationBranding } from '../types/branding.types';

export const organizationBrandingKeys = {
  all: ['organization-branding'] as const,
  detail: (orgId: string | undefined) => ['organization-branding', orgId] as const,
};

export function useOrganizationBranding(organizationId?: string) {
  let orgContext: OrganizationContextValue | undefined;
  try {
    orgContext = useOrganizationContext();
  } catch {
    orgContext = undefined;
  }
  const contextClient = useContext(QueryClientContext);
  const testClient = useMemo(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false },
        },
      }),
    []
  );
  const queryClient = contextClient || testClient;

  const [mutationError, setMutationError] = useState<string | null>(null);

  const activeOrgId = organizationId || orgContext?.currentOrganization?.id;

  const brandingQuery = useQuery<OrganizationBranding>(
    {
      queryKey: organizationBrandingKeys.detail(activeOrgId),
      queryFn: () => getOrganizationBranding(activeOrgId || ''),
      enabled: Boolean(activeOrgId),
      staleTime: 5 * 60 * 1000,
    },
    queryClient
  );

  const saveMutation = useMutation(
    {
      mutationFn: async (file: File) => {
        if (!activeOrgId) {
          throw new Error('No active organization selected.');
        }
        setMutationError(null);
        return saveOrganizationLogo(activeOrgId, file);
      },
      onSuccess: (updatedBranding) => {
        queryClient.setQueryData(
          organizationBrandingKeys.detail(activeOrgId),
          updatedBranding
        );
        queryClient.invalidateQueries({
          queryKey: organizationBrandingKeys.all,
        });
      },
      onError: (err: unknown) => {
        const msg = err instanceof Error ? err.message : 'Failed to save logo.';
        setMutationError(msg);
      },
    },
    queryClient
  );

  const removeMutation = useMutation(
    {
      mutationFn: async () => {
        if (!activeOrgId) {
          throw new Error('No active organization selected.');
        }
        setMutationError(null);
        return removeOrganizationLogo(activeOrgId);
      },
      onSuccess: () => {
        queryClient.setQueryData(
          organizationBrandingKeys.detail(activeOrgId),
          {
            organizationId: activeOrgId || '',
            logoUrl: null,
            updatedAt: new Date().toISOString(),
          }
        );
        queryClient.invalidateQueries({
          queryKey: organizationBrandingKeys.all,
        });
      },
      onError: (err: unknown) => {
        const msg = err instanceof Error ? err.message : 'Failed to remove logo.';
        setMutationError(msg);
      },
    },
    queryClient
  );

  return {
    branding: brandingQuery.data,
    logoUrl: brandingQuery.data?.logoUrl ?? null,
    isLoading: brandingQuery.isLoading,
    error: brandingQuery.error ? (brandingQuery.error as Error).message : null,
    saveLogoAsync: saveMutation.mutateAsync,
    removeLogoAsync: removeMutation.mutateAsync,
    isSaving: saveMutation.isPending,
    isRemoving: removeMutation.isPending,
    mutationError,
  };
}
