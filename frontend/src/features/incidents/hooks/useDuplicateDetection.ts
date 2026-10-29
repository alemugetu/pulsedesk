import { useQuery } from '@tanstack/react-query';
import { useCurrentOrganization } from '../../organizations/context/organizationContextDef';
import {
  detectDuplicates,
  getIncidentDuplicates,
} from '../services/incidentService';
import type { DuplicateDetectionItem } from '../types/incident.types';

export interface UseDuplicateDetectionOptions {
  incidentId?: string;
  title?: string;
  description?: string;
  categoryId?: string;
  enabled?: boolean;
}

export function useDuplicateDetection({
  incidentId,
  title = '',
  description = '',
  categoryId,
  enabled = true,
}: UseDuplicateDetectionOptions = {}) {
  const organization = useCurrentOrganization();
  const trimmedTitle = title.trim();

  const isEnabled =
    enabled &&
    !!organization?.id &&
    (!!incidentId || trimmedTitle.length >= 3);

  const queryKey = incidentId
    ? ['incident-duplicates', organization?.id, incidentId]
    : [
        'detect-duplicates',
        organization?.id,
        trimmedTitle,
        description.trim(),
        categoryId || null,
      ];

  const query = useQuery<DuplicateDetectionItem[]>({
    queryKey,
    queryFn: async () => {
      if (!organization?.id) {
        throw new Error('Organization context is required');
      }

      if (incidentId) {
        const res = await getIncidentDuplicates(organization.id, incidentId);
        return res.results;
      }

      const res = await detectDuplicates(organization.id, {
        title: trimmedTitle,
        description: description.trim() || undefined,
        category_id: categoryId || undefined,
      });
      return res.results;
    },
    enabled: isEnabled,
    staleTime: 15000,
  });

  return {
    duplicates: query.data ?? [],
    count: query.data?.length ?? 0,
    isLoading: query.isLoading && query.fetchStatus !== 'idle',
    isError: query.isError,
    refetch: query.refetch,
  };
}
