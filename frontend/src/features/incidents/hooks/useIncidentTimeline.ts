import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCurrentOrganization } from '../../organizations/context/organizationContextDef';
import { getIncidentTimeline } from '../services/incidentService';
import type { TimelineEvent, TimelineCategory } from '../types/incident.types';

export function getIncidentTimelineQueryKey(
  organizationId: string | null,
  incidentId: string | null,
  category?: TimelineCategory,
  ordering?: string
) {
  return ['incident-timeline', organizationId, incidentId, category || 'all', ordering || '-created_at'] as const;
}

export function useIncidentTimeline(
  incidentId: string | null,
  category: TimelineCategory = 'all',
  ordering: string = '-created_at'
) {
  const organization = useCurrentOrganization();
  const queryClient = useQueryClient();

  const queryKey = getIncidentTimelineQueryKey(
    organization?.id || null,
    incidentId,
    category,
    ordering
  );

  const query = useQuery<TimelineEvent[]>({
    queryKey,
    queryFn: () => {
      if (!organization?.id) {
        throw new Error('Organization context is required');
      }
      if (!incidentId) {
        throw new Error('Incident ID is required');
      }
      return getIncidentTimeline(organization.id, incidentId, {
        category: category === 'all' ? undefined : category,
        ordering,
      });
    },
    enabled: !!organization?.id && !!incidentId,
    staleTime: 30000,
    gcTime: 300000,
  });

  const invalidateTimeline = () => {
    if (organization?.id && incidentId) {
      queryClient.invalidateQueries({
        queryKey: ['incident-timeline', organization.id, incidentId],
      });
    }
  };

  return {
    events: query.data ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
    invalidateTimeline,
  };
}
