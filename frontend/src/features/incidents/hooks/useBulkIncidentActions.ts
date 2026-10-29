/**
 * React hook for bulk incident actions.
 * 
 * Provides TanStack Query mutation integration for performing bulk
 * status, priority, and assignment operations across incidents.
 */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCurrentOrganization } from '../../organizations/context/organizationContextDef';
import { bulkIncidentAction } from '../services/incidentService';
import type { BulkActionRequest, BulkActionResponse } from '../types/incident.types';

export function useBulkIncidentActions() {
  const organization = useCurrentOrganization();
  const queryClient = useQueryClient();

  const mutation = useMutation<BulkActionResponse, Error, BulkActionRequest>({
    mutationFn: (data: BulkActionRequest) => {
      if (!organization?.id) {
        throw new Error('Organization context is required');
      }
      return bulkIncidentAction(organization.id, data);
    },
    onSuccess: () => {
      if (organization?.id) {
        queryClient.invalidateQueries({
          queryKey: ['incidents', organization.id],
        });
      }
    },
  });

  return {
    ...mutation,
    performBulkAction: mutation.mutate,
    performBulkActionAsync: mutation.mutateAsync,
    isLoading: mutation.isPending,
  };
}
