/**
 * Unit tests for PriorityMatrixSelector component and calculatePriority pure function.
 */

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PriorityMatrixSelector, calculatePriority } from '../components/PriorityMatrixSelector';

describe('calculatePriority (ITIL Standard Matrix)', () => {
  it('correctly calculates P1 for High Impact and High Urgency', () => {
    expect(calculatePriority('HIGH', 'HIGH')).toBe('P1');
  });

  it('correctly calculates P2 for High Impact + Medium Urgency and Medium Impact + High Urgency', () => {
    expect(calculatePriority('HIGH', 'MEDIUM')).toBe('P2');
    expect(calculatePriority('MEDIUM', 'HIGH')).toBe('P2');
  });

  it('correctly calculates P3 for High/Low, Medium/Medium, and Low/High', () => {
    expect(calculatePriority('HIGH', 'LOW')).toBe('P3');
    expect(calculatePriority('MEDIUM', 'MEDIUM')).toBe('P3');
    expect(calculatePriority('LOW', 'HIGH')).toBe('P3');
  });

  it('correctly calculates P4 for Low/Low, Medium/Low, and Low/Medium', () => {
    expect(calculatePriority('MEDIUM', 'LOW')).toBe('P4');
    expect(calculatePriority('LOW', 'MEDIUM')).toBe('P4');
    expect(calculatePriority('LOW', 'LOW')).toBe('P4');
  });
});

describe('PriorityMatrixSelector Component', () => {
  it('renders matrix selector with active priority badge and calculation', () => {
    const mockOnChange = vi.fn();
    render(
      <PriorityMatrixSelector
        impact="MEDIUM"
        urgency="MEDIUM"
        priority="P3"
        onChange={mockOnChange}
      />
    );

    expect(screen.getByText('ITIL Priority Matrix')).toBeInTheDocument();
    expect(screen.getByText('P3 - Medium')).toBeInTheDocument();
    expect(screen.getByTestId('impact-btn-high')).toBeInTheDocument();
    expect(screen.getByTestId('urgency-btn-high')).toBeInTheDocument();
  });

  it('clicking impact button triggers onChange with recalculated priority', () => {
    const mockOnChange = vi.fn();
    render(
      <PriorityMatrixSelector
        impact="MEDIUM"
        urgency="HIGH"
        priority="P2"
        onChange={mockOnChange}
      />
    );

    // Click High impact button (High Impact + High Urgency -> P1)
    const highImpactBtn = screen.getByTestId('impact-btn-high');
    fireEvent.click(highImpactBtn);

    expect(mockOnChange).toHaveBeenCalledWith('HIGH', 'HIGH', 'P1');
  });

  it('clicking urgency button triggers onChange with recalculated priority', () => {
    const mockOnChange = vi.fn();
    render(
      <PriorityMatrixSelector
        impact="HIGH"
        urgency="LOW"
        priority="P3"
        onChange={mockOnChange}
      />
    );

    // Click High urgency button (High Impact + High Urgency -> P1)
    const highUrgencyBtn = screen.getByTestId('urgency-btn-high');
    fireEvent.click(highUrgencyBtn);

    expect(mockOnChange).toHaveBeenCalledWith('HIGH', 'HIGH', 'P1');
  });

  it('triggers onPriorityOverride when manual override button clicked', () => {
    const mockOnChange = vi.fn();
    const mockOverride = vi.fn();

    render(
      <PriorityMatrixSelector
        impact="LOW"
        urgency="LOW"
        priority="P4"
        onChange={mockOnChange}
        onPriorityOverride={mockOverride}
      />
    );

    const p1OverrideBtn = screen.getByRole('button', { name: 'P1' });
    fireEvent.click(p1OverrideBtn);

    expect(mockOverride).toHaveBeenCalledWith('P1');
  });
});
