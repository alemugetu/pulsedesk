/**
 * Unit tests for PlatformPaymentMethodsCard and dynamic bank/wallet administration.
 * Startup Capability 04: Platform Control Side Payment Administration.
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as platformBillingApi from '../api/platformBillingApi';
import { PlatformPaymentMethodsCard } from '../components/PlatformPaymentMethodsCard';
import type { PaymentMethodConfig } from '../types/billing.types';

vi.mock('../api/platformBillingApi');

const mockMethods: PaymentMethodConfig[] = [
  {
    id: 'method-cbe-id',
    code: 'cbe',
    name: 'Commercial Bank of Ethiopia (CBE)',
    method_type: 'BANK_TRANSFER',
    method_type_display: 'Bank Transfer',
    account_name: 'PulseDesk Technologies PLC',
    account_number: '1000123456789',
    instructions: 'Deposit directly to CBE account 1000123456789 with reference.',
    is_active: true,
    display_order: 1,
    metadata: {},
  },
  {
    id: 'method-telebirr-id',
    code: 'telebirr',
    name: 'Telebirr SuperApp',
    method_type: 'TELEBIRR',
    method_type_display: 'Telebirr',
    account_name: 'PulseDesk Technologies',
    account_number: '0911000000',
    instructions: 'Send money to merchant wallet 0911000000.',
    is_active: true,
    display_order: 2,
    metadata: {},
  },
  {
    id: 'method-chapa-id',
    code: 'chapa',
    name: 'Chapa Hosted Gateway',
    method_type: 'CHAPA',
    method_type_display: 'Chapa',
    account_name: 'PulseDesk Technologies PLC',
    account_number: 'MERCHANT-CHAPA-01',
    instructions: 'Online checkout with cards and Telebirr.',
    is_active: false,
    display_order: 3,
    metadata: {},
  },
];

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };
}

describe('PlatformPaymentMethodsCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(platformBillingApi.getPlatformPaymentMethods).mockResolvedValue(mockMethods);
  });

  it('renders all configured payment channels with account numbers and wallet numbers', async () => {
    render(<PlatformPaymentMethodsCard />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(
        screen.getByText('Select Bank & Payment Channel Configuration')
      ).toBeInTheDocument();
      expect(
        screen.getByText('Commercial Bank of Ethiopia (CBE)')
      ).toBeInTheDocument();
      expect(screen.getByText('Telebirr SuperApp')).toBeInTheDocument();
      expect(screen.getByText('Chapa Hosted Gateway')).toBeInTheDocument();
    });

    // Account numbers and wallet numbers
    expect(screen.getByText('1000123456789')).toBeInTheDocument();
    expect(screen.getByText('0911000000')).toBeInTheDocument();
    expect(screen.getByText('MERCHANT-CHAPA-01')).toBeInTheDocument();

    // Summary metrics
    expect(screen.getByText('Total Configured Channels')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
  });

  it('toggles a payment method active status', async () => {
    vi.mocked(platformBillingApi.updatePlatformPaymentMethod).mockResolvedValue({
      ...mockMethods[0],
      is_active: false,
    });

    render(<PlatformPaymentMethodsCard />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(
        screen.getByText('Commercial Bank of Ethiopia (CBE)')
      ).toBeInTheDocument();
    });

    // Find active toggle button for CBE
    const activeBtns = screen.getAllByRole('button', { name: /active/i });
    fireEvent.click(activeBtns[0]);

    await waitFor(() => {
      expect(platformBillingApi.updatePlatformPaymentMethod).toHaveBeenCalledWith(
        'method-cbe-id',
        { is_active: false }
      );
    });
  });

  it('opens add modal and creates a new bank or wallet channel', async () => {
    const newMethod: PaymentMethodConfig = {
      id: 'method-awash-id',
      code: 'awash',
      name: 'Awash Bank',
      method_type: 'BANK_TRANSFER',
      method_type_display: 'Bank Transfer',
      account_name: 'PulseDesk Technologies PLC',
      account_number: '01320123456789',
      instructions: 'Transfer to Awash Bank account 01320123456789',
      is_active: true,
      display_order: 4,
      metadata: {},
    };

    vi.mocked(platformBillingApi.createPlatformPaymentMethod).mockResolvedValue(newMethod);

    render(<PlatformPaymentMethodsCard />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /add bank \/ payment channel/i })
      ).toBeInTheDocument();
    });

    // Click Add
    fireEvent.click(screen.getByRole('button', { name: /add bank \/ payment channel/i }));

    // Verify modal is open
    expect(screen.getByText('Add Bank or Wallet Channel')).toBeInTheDocument();

    // Fill form
    const nameInput = screen.getByPlaceholderText(/e\.g\. Commercial Bank of Ethiopia/i);
    fireEvent.change(nameInput, { target: { value: 'Awash Bank' } });

    const codeInput = screen.getByPlaceholderText(/e\.g\. cbe, awash, telebirr/i);
    fireEvent.change(codeInput, { target: { value: 'awash' } });

    const accInput = screen.getByPlaceholderText(/e\.g\. 1000123456789/i);
    fireEvent.change(accInput, { target: { value: '01320123456789' } });

    // Submit form
    const createBtn = screen.getByRole('button', { name: /create channel/i });
    fireEvent.click(createBtn);

    await waitFor(() => {
      expect(platformBillingApi.createPlatformPaymentMethod).toHaveBeenCalledWith(
        expect.objectContaining({
          code: 'awash',
          name: 'Awash Bank',
          method_type: 'BANK_TRANSFER',
          account_number: '01320123456789',
        })
      );
    });
  });

  it('opens edit modal and updates account number for existing channel', async () => {
    vi.mocked(platformBillingApi.updatePlatformPaymentMethod).mockResolvedValue({
      ...mockMethods[1],
      account_number: '0922334455',
    });

    render(<PlatformPaymentMethodsCard />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByText('Telebirr SuperApp')).toBeInTheDocument();
    });

    // Click Edit Details on Telebirr
    const editBtns = screen.getAllByRole('button', { name: /edit details/i });
    fireEvent.click(editBtns[1]);

    // Modal should be open in edit mode
    expect(screen.getByText('Edit Payment Channel')).toBeInTheDocument();
    expect(screen.getByDisplayValue('0911000000')).toBeInTheDocument();

    // Change account number
    const accInput = screen.getByDisplayValue('0911000000');
    fireEvent.change(accInput, { target: { value: '0922334455' } });

    // Save
    const saveBtn = screen.getByRole('button', { name: /save changes/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(platformBillingApi.updatePlatformPaymentMethod).toHaveBeenCalledWith(
        'method-telebirr-id',
        expect.objectContaining({
          account_number: '0922334455',
        })
      );
    });
  });
});
