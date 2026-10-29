/**
 * Unit tests for DuplicateDetectionAlert component
 */

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DuplicateDetectionAlert } from '../components/DuplicateDetectionAlert';
import type { DuplicateDetectionItem } from '../types/incident.types';

const mockDuplicates: DuplicateDetectionItem[] = [
  {
    incident: {
      id: 'inc-99',
      incident_number: 'INC-000099',
      title: 'Database connection pool maxed out',
      status: 'OPEN',
      priority: 'P1',
      category: { id: 'cat-1', name: 'Database' },
    },
    similarity_score: 0.88,
    match_reasons: ['Very high title similarity (88%)', 'Matching category'],
  },
];

let mockHookReturn = {
  duplicates: mockDuplicates,
  isLoading: false,
};

vi.mock('../hooks/useDuplicateDetection', () => ({
  useDuplicateDetection: () => mockHookReturn,
}));

describe('DuplicateDetectionAlert', () => {
  it('renders alert when potential duplicates are found', () => {
    mockHookReturn = {
      duplicates: mockDuplicates,
      isLoading: false,
    };

    render(
      <DuplicateDetectionAlert
        title="Database connection pool"
        description="Pool maxed out"
      />
    );

    expect(
      screen.getByText(/potential duplicate incidents detected/i)
    ).toBeInTheDocument();
    expect(screen.getByText('INC-000099')).toBeInTheDocument();
    expect(
      screen.getByText('Database connection pool maxed out')
    ).toBeInTheDocument();
    expect(screen.getByText('88% match')).toBeInTheDocument();
  });

  it('does not render when duplicates list is empty', () => {
    mockHookReturn = {
      duplicates: [],
      isLoading: false,
    };

    const { container } = render(
      <DuplicateDetectionAlert title="Completely unique title" />
    );

    expect(container.firstChild).toBeNull();
  });

  it('dismisses the alert when the close button is clicked', () => {
    mockHookReturn = {
      duplicates: mockDuplicates,
      isLoading: false,
    };

    render(
      <DuplicateDetectionAlert title="Database connection pool" />
    );

    const dismissBtn = screen.getByRole('button', {
      name: /dismiss duplicate warning/i,
    });
    fireEvent.click(dismissBtn);

    expect(
      screen.queryByText(/potential duplicate incidents detected/i)
    ).toBeNull();
  });
});
