import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { InvoiceDetailModal } from '../components/InvoiceDetailModal';
import type { Invoice, PaymentTransaction } from '../types/billing.types';

describe('InvoiceDetailModal', () => {
  const mockTransaction: PaymentTransaction = {
    id: 'tx-123',
    tx_ref: 'PD-TX-202611-ABC12345',
    plan_name: 'Professional Plan',
    plan_code: 'professional',
    billing_cycle: 'YEARLY',
    payment_type: 'SUBSCRIPTION_NEW',
    payment_method_type: 'BANK_TRANSFER',
    payment_method_name: 'Commercial Bank of Ethiopia',
    amount: '15000.00',
    currency: 'ETB',
    status: 'SUCCESSFUL',
    status_display: 'Successful',
    bank_reference: 'CBE-FT-998877',
    receipt_url: '/media/billing/receipts/slip.pdf',
    paid_at: '2026-11-02T10:00:00Z',
    created_at: '2026-11-02T09:30:00Z',
    invoice_number: 'INV-202611-0001',
  };

  const mockInvoice: Invoice = {
    id: 'inv-456',
    invoice_number: 'INV-202611-0001',
    tx_ref: 'PD-TX-202611-ABC12345',
    amount: '15000.00',
    currency: 'ETB',
    status: 'PAID',
    billing_cycle: 'YEARLY',
    plan_name: 'Professional Plan',
    period_start: '2026-11-02T10:00:00Z',
    period_end: '2027-11-02T10:00:00Z',
    issued_at: '2026-11-02T10:00:00Z',
    paid_at: '2026-11-02T10:00:00Z',
    pdf_url: '',
  };

  it('renders formal invoice details correctly when open', () => {
    render(
      <InvoiceDetailModal
        isOpen={true}
        onClose={vi.fn()}
        invoice={mockInvoice}
        transaction={mockTransaction}
        organizationName="Acme Technologies"
      />
    );

    expect(screen.getByText('Official Invoice & Payment Receipt')).toBeInTheDocument();
    expect(screen.getByText('INV-202611-0001')).toBeInTheDocument();
    expect(screen.getByText('Acme Technologies')).toBeInTheDocument();
    expect(screen.getByText('PulseDesk Professional Plan')).toBeInTheDocument();
    expect(screen.getByText('Commercial Bank of Ethiopia')).toBeInTheDocument();
    expect(screen.getByText('CBE-FT-998877')).toBeInTheDocument();
    expect(screen.getAllByText('15,000 ETB').length).toBeGreaterThan(0);
    expect(screen.getAllByText('PAID').length).toBeGreaterThan(0);
  });

  it('calls window.print when clicking print button', () => {
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});

    render(
      <InvoiceDetailModal
        isOpen={true}
        onClose={vi.fn()}
        invoice={mockInvoice}
        transaction={mockTransaction}
        organizationName="Acme Technologies"
      />
    );

    const printBtn = screen.getByRole('button', { name: /print \/ pdf/i });
    fireEvent.click(printBtn);

    expect(printSpy).toHaveBeenCalled();
    printSpy.mockRestore();
  });

  it('triggers onClose when clicking close button', () => {
    const onCloseMock = vi.fn();

    render(
      <InvoiceDetailModal
        isOpen={true}
        onClose={onCloseMock}
        invoice={mockInvoice}
        transaction={mockTransaction}
        organizationName="Acme Technologies"
      />
    );

    const closeBtn = screen.getByRole('button', { name: /^close$/i });
    fireEvent.click(closeBtn);

    expect(onCloseMock).toHaveBeenCalled();
  });
});
