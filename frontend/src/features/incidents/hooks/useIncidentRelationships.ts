import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useCurrentOrganization } from '../../organizations/context/organizationContextDef';
import {
  getIncidentRelationships,
  createIncidentRelationship,
  deleteIncidentRelationship,
} from '../services/incidentService';
import type {
  IncidentRelationship,
  CreateRelationshipRequest,
} from '../types/incident.types';

export function getIncidentRelationshipsQueryKey(
  organizationId: string | null,
  incidentId: string | null
) {
  return ['incident-relationships', organizationId, incidentId] as const;
}

export function useIncidentRelationships(incidentId: string | null) {
  const organization = useCurrentOrganization();
  const queryClient = useQueryClient();

  const queryKey = getIncidentRelationshipsQueryKey(
    organization?.id || null,
    incidentId
  );

  const query = useQuery<IncidentRelationship[]>({
    queryKey,
    queryFn: () => {
      if (!organization?.id) {
        throw new Error('Organization context is required');
      }
      if (!incidentId) {
        throw new Error('Incident ID is required');
      }
      return getIncidentRelationships(organization.id, incidentId);
    },
    enabled: !!organization?.id && !!incidentId,
    staleTime: 30000,
  });

  const createMutation = useMutation({
    mutationFn: (data: CreateRelationshipRequest) => {
      if (!organization?.id || !incidentId) {
        throw new Error('Organization and Incident ID are required');
      }
      return createIncidentRelationship(organization.id, incidentId, data);
    },
    onSuccess: () => {
      if (organization?.id && incidentId) {
        queryClient.invalidateQueries({ queryKey });
        queryClient.invalidateQueries({
          queryKey: ['incident-timeline', organization.id, incidentId],
        });
      }
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (relationshipId: string) => {
      if (!organization?.id || !incidentId) {
        throw new Error('Organization and Incident ID are required');
      }
      return deleteIncidentRelationship(organization.id, incidentId, relationshipId);
    },
    onSuccess: () => {
      if (organization?.id && incidentId) {
        queryClient.invalidateQueries({ queryKey });
        queryClient.invalidateQueries({
          queryKey: ['incident-timeline', organization.id, incidentId],
        });
      }
    },
  });

  return {
    relationships: query.data ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    isCreating: createMutation.isPending,
    isDeleting: deleteMutation.isPending,
    createRelationship: createMutation.mutateAsync,
    deleteRelationship: deleteMutation.mutateAsync,
    refetch: query.refetch,
  };
}
