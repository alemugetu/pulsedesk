/**
 * React hooks for Platform Subscription & Plan Tier management using TanStack Query.
 * Startup Capability 03 — Phase 03B.
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as planService from '../services/platformPlanService';
import type {
  AssignPlanPayload,
  PlanCreatePayload,
  PlanStatus,
  PlanUpdatePayload,
} from '../types/subscriptions';

export const planKeys = {
  all: ['platform', 'plans'] as const,
  lists: () => [...planKeys.all, 'list'] as const,
  list: (params?: { status?: string; search?: string; include_archived?: boolean }) =>
    [...planKeys.lists(), params] as const,
  detail: (id: string) => [...planKeys.all, 'detail', id] as const,
  orgSubscription: (orgId: string) =>
    ['platform', 'organizations', orgId, 'subscription'] as const,
};

export function usePlatformPlans(params?: {
  status?: string;
  search?: string;
  include_archived?: boolean;
}) {
  return useQuery({
    queryKey: planKeys.list(params),
    queryFn: () => planService.getPlatformPlans(params),
    staleTime: 30 * 1000,
  });
}

export function usePlatformPlanDetail(id: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: planKeys.detail(id),
    queryFn: () => planService.getPlatformPlanDetail(id),
    enabled: options?.enabled ?? Boolean(id),
    staleTime: 30 * 1000,
  });
}

export function useCreatePlatformPlan() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: PlanCreatePayload) => planService.createPlatformPlan(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: planKeys.all });
    },
  });
}

export function useUpdatePlatformPlan() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: PlanUpdatePayload }) =>
      planService.updatePlatformPlan(id, payload),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: planKeys.lists() });
      queryClient.invalidateQueries({ queryKey: planKeys.detail(variables.id) });
    },
  });
}

export function useTransitionPlanStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: PlanStatus }) =>
      planService.transitionPlatformPlanStatus(id, status),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: planKeys.lists() });
      queryClient.invalidateQueries({ queryKey: planKeys.detail(variables.id) });
    },
  });
}

export function usePlatformOrganizationSubscription(
  organizationId: string,
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: planKeys.orgSubscription(organizationId),
    queryFn: () => planService.getPlatformOrganizationSubscription(organizationId),
    enabled: options?.enabled ?? Boolean(organizationId),
    staleTime: 30 * 1000,
  });
}

export function useAssignOrganizationPlan() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      organizationId,
      payload,
    }: {
      organizationId: string;
      payload: AssignPlanPayload;
    }) => planService.assignPlatformOrganizationPlan(organizationId, payload),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: planKeys.orgSubscription(variables.organizationId),
      });
      queryClient.invalidateQueries({ queryKey: planKeys.all });
    },
  });
}
