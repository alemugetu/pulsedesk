/**
 * React hook for incident templates.
 * 
 * Provides TanStack Query integration for fetching, creating,
 * updating, and deleting reusable incident templates.
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useCurrentOrganization } from '../../organizations/context/organizationContextDef';
import {
  getIncidentTemplates,
  createIncidentTemplate,
  updateIncidentTemplate,
  deleteIncidentTemplate,
} from '../services/incidentService';
import type {
  IncidentTemplate,
  CreateTemplateRequest,
  UpdateTemplateRequest,
} from '../types/incident.types';

export function useIncidentTemplates(isActive?: boolean) {
  const organization = useCurrentOrganization();
  const queryClient = useQueryClient();

  const queryKey = ['incident-templates', organization?.id, { isActive }];

  const templatesQuery = useQuery<IncidentTemplate[]>({
    queryKey,
    queryFn: () => {
      if (!organization?.id) {
        throw new Error('Organization context is required');
      }
      return getIncidentTemplates(organization.id, isActive);
    },
    enabled: Boolean(organization?.id),
    staleTime: 5 * 60 * 1000,
  });

  const createMutation = useMutation<IncidentTemplate, Error, CreateTemplateRequest>({
    mutationFn: (data) => {
      if (!organization?.id) throw new Error('Organization context is required');
      return createIncidentTemplate(organization.id, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['incident-templates', organization?.id] });
    },
  });

  const updateMutation = useMutation<
    IncidentTemplate,
    Error,
    { templateId: string; data: UpdateTemplateRequest }
  >({
    mutationFn: ({ templateId, data }) => {
      if (!organization?.id) throw new Error('Organization context is required');
      return updateIncidentTemplate(organization.id, templateId, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['incident-templates', organization?.id] });
    },
  });

  const deleteMutation = useMutation<void, Error, string>({
    mutationFn: (templateId) => {
      if (!organization?.id) throw new Error('Organization context is required');
      return deleteIncidentTemplate(organization.id, templateId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['incident-templates', organization?.id] });
    },
  });

  const rawData = templatesQuery.data;
  const templates: IncidentTemplate[] = Array.isArray(rawData)
    ? rawData
    : (rawData as unknown as { results?: IncidentTemplate[] })?.results ?? [];

  return {
    templates,
    isLoading: templatesQuery.isLoading,
    error: templatesQuery.error,
    createTemplate: createMutation.mutateAsync,
    isCreating: createMutation.isPending,
    updateTemplate: updateMutation.mutateAsync,
    isUpdating: updateMutation.isPending,
    deleteTemplate: deleteMutation.mutateAsync,
    isDeleting: deleteMutation.isPending,
    refetch: templatesQuery.refetch,
  };
}
