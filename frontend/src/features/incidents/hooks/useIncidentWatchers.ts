import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useCurrentOrganization } from '../../organizations/context/organizationContextDef';
import { getIncidentWatchers, toggleIncidentWatch } from '../services/incidentService';
import type { IncidentWatchersResponse } from '../types/incident.types';

export function getIncidentWatchersQueryKey(
  organizationId: string | null,
  incidentId: string | null
) {
  return ['incident-watchers', organizationId, incidentId] as const;
}

export function useIncidentWatchers(incidentId: string | null) {
  const organization = useCurrentOrganization();
  const queryClient = useQueryClient();

  const queryKey = getIncidentWatchersQueryKey(
    organization?.id || null,
    incidentId
  );

  const query = useQuery<IncidentWatchersResponse>({
    queryKey,
    queryFn: () => {
      if (!organization?.id) {
        throw new Error('Organization context is required');
      }
      if (!incidentId) {
        throw new Error('Incident ID is required');
      }
      return getIncidentWatchers(organization.id, incidentId);
    },
    enabled: !!organization?.id && !!incidentId,
    staleTime: 30000,
  });

  const toggleMutation = useMutation({
    mutationFn: (data?: { watch?: boolean; user_id?: string }) => {
      if (!organization?.id || !incidentId) {
        throw new Error('Organization and Incident ID are required');
      }
      return toggleIncidentWatch(organization.id, incidentId, data);
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKey, updated);
      if (organization?.id && incidentId) {
        queryClient.invalidateQueries({
          queryKey: ['incident', organization.id, incidentId],
        });
        queryClient.invalidateQueries({
          queryKey: ['incident-timeline', organization.id, incidentId],
        });
      }
    },
  });

  return {
    hasData: !!query.data,
    watchers: query.data?.watchers ?? [],
    isWatching: query.data?.is_watching ?? false,
    watchersCount: query.data?.watchers_count ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    isToggling: toggleMutation.isPending,
    toggleWatch: toggleMutation.mutateAsync,
    refetch: query.refetch,
  };
}
