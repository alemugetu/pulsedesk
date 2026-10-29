import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCurrentOrganization } from '../../organizations/context/organizationContextDef';
import { mergeIncidents } from '../services/incidentService';
import type {
  MergeIncidentsRequest,
  MergeIncidentsResponse,
} from '../types/incident.types';

export function useMergeIncidents() {
  const organization = useCurrentOrganization();
  const queryClient = useQueryClient();

  const mutation = useMutation<
    MergeIncidentsResponse,
    Error,
    { incidentId: string; data: MergeIncidentsRequest }
  >({
    mutationFn: ({ incidentId, data }) => {
      if (!organization?.id) {
        throw new Error('Organization context is required');
      }
      return mergeIncidents(organization.id, incidentId, data);
    },
    onSuccess: (_response, variables) => {
      if (organization?.id) {
        queryClient.invalidateQueries({
          queryKey: ['incidents', organization.id],
        });
        queryClient.invalidateQueries({
          queryKey: ['incident', organization.id, variables.incidentId],
        });
        queryClient.invalidateQueries({
          queryKey: [
            'incident-relationships',
            organization.id,
            variables.incidentId,
          ],
        });
        queryClient.invalidateQueries({
          queryKey: ['incident-timeline', organization.id, variables.incidentId],
        });
      }
    },
  });

  return {
    ...mutation,
    mergeIncidents: mutation.mutate,
    mergeIncidentsAsync: mutation.mutateAsync,
    isMerging: mutation.isPending,
  };
}
