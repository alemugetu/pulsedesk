/**
 * React hooks for Platform Administrator management using TanStack Query.
 * Phase 01C - Platform Administrator Management.
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as platformAdminService from '../services/platformAdminService';
import type {
  CreatePlatformAdminRequest,
  PlatformAdministratorFilterParams,
  UpdatePlatformAdminRequest,
} from '../types/platform';

export const platformAdminKeys = {
  all: ['platform', 'administrators'] as const,
  list: (params?: PlatformAdministratorFilterParams) =>
    [...platformAdminKeys.all, 'list', params] as const,
  metrics: () => [...platformAdminKeys.all, 'metrics'] as const,
  detail: (id: string) => [...platformAdminKeys.all, 'detail', id] as const,
};

export function usePlatformAdministrators(params?: PlatformAdministratorFilterParams) {
  return useQuery({
    queryKey: platformAdminKeys.list(params),
    queryFn: () => platformAdminService.getPlatformAdministrators(params),
    staleTime: 60 * 1000,
  });
}

export function usePlatformAdminMetrics() {
  return useQuery({
    queryKey: platformAdminKeys.metrics(),
    queryFn: platformAdminService.getPlatformAdminMetrics,
    staleTime: 60 * 1000,
  });
}

export function usePlatformAdministratorDetail(id: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: platformAdminKeys.detail(id),
    queryFn: () => platformAdminService.getPlatformAdministratorDetail(id),
    enabled: options?.enabled ?? Boolean(id),
    staleTime: 60 * 1000,
  });
}

export function useCreatePlatformAdministrator() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreatePlatformAdminRequest) =>
      platformAdminService.createPlatformAdministrator(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: platformAdminKeys.all });
    },
  });
}

export function useUpdatePlatformAdministrator() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdatePlatformAdminRequest }) =>
      platformAdminService.updatePlatformAdministrator(id, data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: platformAdminKeys.all });
      queryClient.invalidateQueries({ queryKey: platformAdminKeys.detail(variables.id) });
    },
  });
}

export function useDeactivatePlatformAdministrator() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      platformAdminService.deactivatePlatformAdministrator(id, reason),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: platformAdminKeys.all });
      queryClient.invalidateQueries({ queryKey: platformAdminKeys.detail(variables.id) });
    },
  });
}
