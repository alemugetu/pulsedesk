/**
 * React hooks for Platform Organization management using TanStack Query.
 * Phase 01B - Platform Organization Control & Management.
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as platformService from '../services/platformOrganizationService';
import type { PlatformOrganizationFilterParams } from '../types/platform';

export const platformKeys = {
  all: ['platform'] as const,
  organizations: () => [...platformKeys.all, 'organizations'] as const,
  organizationsList: (params?: PlatformOrganizationFilterParams) =>
    [...platformKeys.organizations(), 'list', params] as const,
  metrics: () => [...platformKeys.organizations(), 'metrics'] as const,
  detail: (id: string) => [...platformKeys.organizations(), 'detail', id] as const,
};

export function usePlatformOrganizations(params?: PlatformOrganizationFilterParams) {
  return useQuery({
    queryKey: platformKeys.organizationsList(params),
    queryFn: () => platformService.getPlatformOrganizations(params),
    staleTime: 60 * 1000,
  });
}

export function usePlatformOrganizationMetrics() {
  return useQuery({
    queryKey: platformKeys.metrics(),
    queryFn: platformService.getPlatformOrganizationMetrics,
    staleTime: 60 * 1000,
  });
}

export function usePlatformOrganizationDetail(id: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: platformKeys.detail(id),
    queryFn: () => platformService.getPlatformOrganizationDetail(id),
    enabled: options?.enabled ?? Boolean(id),
    staleTime: 60 * 1000,
  });
}

export function useSuspendOrganization() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      platformService.suspendPlatformOrganization(id, reason),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: platformKeys.organizations() });
      queryClient.invalidateQueries({ queryKey: platformKeys.detail(variables.id) });
    },
  });
}

export function useReactivateOrganization() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      platformService.reactivatePlatformOrganization(id, reason),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: platformKeys.organizations() });
      queryClient.invalidateQueries({ queryKey: platformKeys.detail(variables.id) });
    },
  });
}

export function useArchiveOrganization() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      platformService.archivePlatformOrganization(id, reason),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: platformKeys.organizations() });
      queryClient.invalidateQueries({ queryKey: platformKeys.detail(variables.id) });
    },
  });
}

export function useUnarchiveOrganization() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      platformService.unarchivePlatformOrganization(id, reason),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: platformKeys.organizations() });
      queryClient.invalidateQueries({ queryKey: platformKeys.detail(variables.id) });
    },
  });
}

