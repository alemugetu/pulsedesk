/**
 * React hook for incident custom fields.
 * 
 * Provides TanStack Query integration for fetching, creating,
 * updating, and deleting custom incident metadata field definitions.
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useCurrentOrganization } from '../../organizations/context/organizationContextDef';
import {
  getCustomFields,
  createCustomField,
  updateCustomField,
  deleteCustomField,
} from '../services/incidentService';
import type {
  CustomFieldDefinition,
  CreateCustomFieldRequest,
  UpdateCustomFieldRequest,
} from '../types/incident.types';

export function useCustomFields(isActive?: boolean) {
  const organization = useCurrentOrganization();
  const queryClient = useQueryClient();

  const queryKey = ['custom-fields', organization?.id, { isActive }];

  const customFieldsQuery = useQuery<CustomFieldDefinition[]>({
    queryKey,
    queryFn: () => {
      if (!organization?.id) {
        throw new Error('Organization context is required');
      }
      return getCustomFields(organization.id, isActive);
    },
    enabled: Boolean(organization?.id),
    staleTime: 5 * 60 * 1000,
  });

  const createMutation = useMutation<CustomFieldDefinition, Error, CreateCustomFieldRequest>({
    mutationFn: (data) => {
      if (!organization?.id) throw new Error('Organization context is required');
      return createCustomField(organization.id, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['custom-fields', organization?.id] });
    },
  });

  const updateMutation = useMutation<
    CustomFieldDefinition,
    Error,
    { fieldId: string; data: UpdateCustomFieldRequest }
  >({
    mutationFn: ({ fieldId, data }) => {
      if (!organization?.id) throw new Error('Organization context is required');
      return updateCustomField(organization.id, fieldId, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['custom-fields', organization?.id] });
    },
  });

  const deleteMutation = useMutation<void, Error, string>({
    mutationFn: (fieldId) => {
      if (!organization?.id) throw new Error('Organization context is required');
      return deleteCustomField(organization.id, fieldId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['custom-fields', organization?.id] });
    },
  });

  const rawData = customFieldsQuery.data;
  const customFields: CustomFieldDefinition[] = Array.isArray(rawData)
    ? rawData
    : (rawData as unknown as { results?: CustomFieldDefinition[] })?.results ?? [];

  return {
    customFields,
    isLoading: customFieldsQuery.isLoading,
    error: customFieldsQuery.error,
    createCustomField: createMutation.mutateAsync,
    isCreating: createMutation.isPending,
    updateCustomField: updateMutation.mutateAsync,
    isUpdating: updateMutation.isPending,
    deleteCustomField: deleteMutation.mutateAsync,
    isDeleting: deleteMutation.isPending,
    refetch: customFieldsQuery.refetch,
  };
}
