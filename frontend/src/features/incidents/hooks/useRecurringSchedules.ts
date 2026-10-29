/**
 * React hook for recurring incident schedules.
 * 
 * Provides TanStack Query integration for fetching, creating,
 * updating, deleting, and manually triggering recurring schedules.
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useCurrentOrganization } from '../../organizations/context/organizationContextDef';
import {
  getRecurringSchedules,
  createRecurringSchedule,
  updateRecurringSchedule,
  deleteRecurringSchedule,
  triggerRecurringSchedule,
} from '../services/incidentService';
import type {
  RecurringIncidentSchedule,
  CreateRecurringScheduleRequest,
  UpdateRecurringScheduleRequest,
  Incident,
} from '../types/incident.types';

export function useRecurringSchedules(isActive?: boolean) {
  const organization = useCurrentOrganization();
  const queryClient = useQueryClient();

  const queryKey = ['recurring-schedules', organization?.id, { isActive }];

  const schedulesQuery = useQuery<RecurringIncidentSchedule[]>({
    queryKey,
    queryFn: () => {
      if (!organization?.id) {
        throw new Error('Organization context is required');
      }
      return getRecurringSchedules(organization.id, isActive);
    },
    enabled: Boolean(organization?.id),
    staleTime: 5 * 60 * 1000,
  });

  const createMutation = useMutation<
    RecurringIncidentSchedule,
    Error,
    CreateRecurringScheduleRequest
  >({
    mutationFn: (data) => {
      if (!organization?.id) throw new Error('Organization context is required');
      return createRecurringSchedule(organization.id, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recurring-schedules', organization?.id] });
    },
  });

  const updateMutation = useMutation<
    RecurringIncidentSchedule,
    Error,
    { scheduleId: string; data: UpdateRecurringScheduleRequest }
  >({
    mutationFn: ({ scheduleId, data }) => {
      if (!organization?.id) throw new Error('Organization context is required');
      return updateRecurringSchedule(organization.id, scheduleId, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recurring-schedules', organization?.id] });
    },
  });

  const deleteMutation = useMutation<void, Error, string>({
    mutationFn: (scheduleId) => {
      if (!organization?.id) throw new Error('Organization context is required');
      return deleteRecurringSchedule(organization.id, scheduleId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recurring-schedules', organization?.id] });
    },
  });

  const triggerMutation = useMutation<Incident, Error, string>({
    mutationFn: (scheduleId) => {
      if (!organization?.id) throw new Error('Organization context is required');
      return triggerRecurringSchedule(organization.id, scheduleId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recurring-schedules', organization?.id] });
      queryClient.invalidateQueries({ queryKey: ['incidents', organization?.id] });
    },
  });

  return {
    schedules: schedulesQuery.data ?? [],
    isLoading: schedulesQuery.isLoading,
    error: schedulesQuery.error,
    createSchedule: createMutation.mutateAsync,
    isCreating: createMutation.isPending,
    updateSchedule: updateMutation.mutateAsync,
    isUpdating: updateMutation.isPending,
    deleteSchedule: deleteMutation.mutateAsync,
    isDeleting: deleteMutation.isPending,
    triggerSchedule: triggerMutation.mutateAsync,
    isTriggering: triggerMutation.isPending,
    refetch: schedulesQuery.refetch,
  };
}
