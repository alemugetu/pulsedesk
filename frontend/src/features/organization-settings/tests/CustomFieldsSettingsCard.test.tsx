/**
 * Tests for CustomFieldsSettingsCard component
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CustomFieldsSettingsCard } from '../components/CustomFieldsSettingsCard';

const mockCreateCustomField = vi.fn();
const mockUpdateCustomField = vi.fn();
const mockDeleteCustomField = vi.fn();

const mockCustomFields = [
  {
    id: 'cf-1',
    name: 'Impacted Region',
    field_key: 'impacted_region',
    field_type: 'DROPDOWN',
    options: ['US-East', 'EU-West'],
    is_required: true,
    is_active: true,
    default_value: 'US-East',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'cf-2',
    name: 'Customer Account ID',
    field_key: 'customer_account_id',
    field_type: 'TEXT',
    options: [],
    is_required: false,
    is_active: false,
    default_value: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
];

vi.mock('../../incidents/hooks/useCustomFields', () => ({
  useCustomFields: () => ({
    customFields: mockCustomFields,
    isLoading: false,
    createCustomField: mockCreateCustomField,
    isCreating: false,
    updateCustomField: mockUpdateCustomField,
    isUpdating: false,
    deleteCustomField: mockDeleteCustomField,
    isDeleting: false,
  }),
}));

describe('CustomFieldsSettingsCard', () => {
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
        <CustomFieldsSettingsCard canManage={canManage} />
      </QueryClientProvider>
    );
  };

  it('renders custom fields table with definitions', () => {
    renderComponent();
    expect(screen.getByText('Custom Incident Fields')).toBeInTheDocument();
    expect(screen.getByText('Impacted Region')).toBeInTheDocument();
    expect(screen.getByText('impacted_region')).toBeInTheDocument();
    expect(screen.getByText('Customer Account ID')).toBeInTheDocument();
    expect(screen.getAllByText('Required').length).toBeGreaterThan(0);
  });

  it('triggers toggle active when button clicked', async () => {
    renderComponent(true);
    const deactivateBtn = screen.getByRole('button', { name: 'Deactivate' });
    fireEvent.click(deactivateBtn);
    expect(mockUpdateCustomField).toHaveBeenCalledWith({
      fieldId: 'cf-1',
      data: { is_active: false },
    });
  });

  it('opens create modal when Add Field is clicked', async () => {
    renderComponent(true);
    const addBtn = screen.getByTestId('add-custom-field-button');
    fireEvent.click(addBtn);

    expect(screen.getByText('Add Custom Field')).toBeInTheDocument();
    expect(screen.getByLabelText(/Field Name/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Field Name/i), {
      target: { value: 'Cluster ID' },
    });

    const submitBtn = screen.getByRole('button', { name: 'Save Field' });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mockCreateCustomField).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Cluster ID',
          field_key: 'cluster_id',
          field_type: 'TEXT',
          is_required: false,
        })
      );
    });
  });
});
