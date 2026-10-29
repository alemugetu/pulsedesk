/**
 * React hook for cloning incidents.
 * 
 * Provides TanStack Query mutation integration for duplicating an incident
 * with customizable title, description, priority, category, and assignee settings.
 */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCurrentOrganization } from '../../organizations/context/organizationContextDef';
import { cloneIncident } from '../services/incidentService';
import type { CloneIncidentRequest, Incident } from '../types/incident.types';

export function useCloneIncident() {
  const organization = useCurrentOrganization();
  const queryClient = useQueryClient();

  const mutation = useMutation<Incident, Error, { incidentId: string; data?: CloneIncidentRequest }>({
    mutationFn: ({ incidentId, data = {} }) => {
      if (!organization?.id) {
        throw new Error('Organization context is required');
      }
      return cloneIncident(organization.id, incidentId, data);
    },
    onSuccess: (newIncident) => {
      if (organization?.id) {
        queryClient.invalidateQueries({
          queryKey: ['incidents', organization.id],
        });
        queryClient.setQueryData(['incident', organization.id, newIncident.id], newIncident);
      }
    },
  });

  return {
    ...mutation,
    cloneIncident: mutation.mutate,
    cloneIncidentAsync: mutation.mutateAsync,
    isCloning: mutation.isPending,
  };
}
