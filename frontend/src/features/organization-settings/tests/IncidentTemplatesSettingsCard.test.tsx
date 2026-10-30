/**
 * Tests for IncidentTemplatesSettingsCard component
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { IncidentTemplatesSettingsCard } from '../components/IncidentTemplatesSettingsCard';

const mockCreateTemplate = vi.fn();
const mockUpdateTemplate = vi.fn();
const mockDeleteTemplate = vi.fn();

const mockTemplates = [
  {
    id: 'tpl-1',
    name: 'Major Outage Template',
    description: 'Use during critical system outages',
    title_pattern: '[OUTAGE] Service Down',
    incident_description: 'Standard investigation steps...',
    category: { id: 'cat-1', name: 'Infrastructure' },
    default_priority: 'P1',
    is_active: true,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
];

vi.mock('../../incidents/hooks/useIncidentTemplates', () => ({
  useIncidentTemplates: () => ({
    templates: mockTemplates,
    isLoading: false,
    createTemplate: mockCreateTemplate,
    isCreating: false,
    updateTemplate: mockUpdateTemplate,
    isUpdating: false,
    deleteTemplate: mockDeleteTemplate,
    isDeleting: false,
  }),
}));

vi.mock('../../incidents/hooks/useIncidentCategories', () => ({
  useIncidentCategories: () => ({
    data: [{ id: 'cat-1', name: 'Infrastructure' }],
    isLoading: false,
  }),
}));

vi.mock('../../organizations/context/organizationContextDef', () => ({
  useCurrentOrganization: () => ({ id: 'org-1', name: 'Test Org' }),
}));

describe('IncidentTemplatesSettingsCard', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
  });

  const renderComponent = (canManage = true) => {
    return render(
      <QueryClientProvider client={queryClient}>
        <IncidentTemplatesSettingsCard canManage={canManage} />
      </QueryClientProvider>
    );
  };

  it('renders templates table with configured templates', () => {
    renderComponent();
    expect(screen.getByText('Reusable Incident Templates')).toBeInTheDocument();
    expect(screen.getByText('Major Outage Template')).toBeInTheDocument();
    expect(screen.getByText('[OUTAGE] Service Down')).toBeInTheDocument();
    expect(screen.getByText('P1')).toBeInTheDocument();
    expect(screen.getByText('Infrastructure')).toBeInTheDocument();
  });

  it('triggers toggle active on Deactivate click', async () => {
    renderComponent(true);
    const deactivateBtn = screen.getByRole('button', { name: 'Deactivate' });
    fireEvent.click(deactivateBtn);

    expect(mockUpdateTemplate).toHaveBeenCalledWith({
      templateId: 'tpl-1',
      data: { is_active: false },
    });
  });

  it('opens modal and submits new template', async () => {
    renderComponent(true);
    const addBtn = screen.getByTestId('add-template-button');
    fireEvent.click(addBtn);

    expect(screen.getByText('Create Incident Template')).toBeInTheDocument();
    expect(screen.getByLabelText(/Template Name/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Template Name/i), {
      target: { value: 'DB Replica Lag' },
    });

    const submitBtn = screen.getByRole('button', { name: 'Save Template' });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mockCreateTemplate).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'DB Replica Lag',
          default_priority: 'P3',
          is_active: true,
        })
      );
    });
  });
});
