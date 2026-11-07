/**
 * NotificationPreferencesCard.test.tsx
 *
 * Tests for the NotificationPreferencesCard component:
 * - Current preferences display (Email and In-App channel toggles)
 * - Toggling preferences and dirty state tracking
 * - Submitting changes and displaying confirmation
 * - Loading and error states
 * - Critical security alerts override notice
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { NotificationPreferencesCard } from '../components/NotificationPreferencesCard';

let mockPreferences = {
  id: 'pref-1',
  organization: 'org-test',
  organization_name: 'Test Org',
  user: 'user-1',
  email_enabled: true,
  in_app_enabled: true,
};
let mockIsLoading = false;
let mockError: Error | null = null;
const mockRefetch = vi.fn();
const mockUpdateMutate = vi.fn();

vi.mock('../hooks/useNotifications', () => ({
  useCurrentNotificationPreferences: () => ({
    data: mockPreferences,
    isLoading: mockIsLoading,
    error: mockError,
    refetch: mockRefetch,
  }),
  useUpdateNotificationPreferences: () => ({
    mutate: (data: unknown, options?: { onSuccess?: () => void }) => {
      mockUpdateMutate(data);
      options?.onSuccess?.();
    },
    isPending: false,
  }),
}));

vi.mock('../../organizations/context/organizationContextDef', () => ({
  useCurrentOrganization: () => ({
    id: 'org-test',
    name: 'Test Org',
    slug: 'test-org',
  }),
}));

describe('NotificationPreferencesCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPreferences = {
      id: 'pref-1',
      organization: 'org-test',
      organization_name: 'Test Org',
      user: 'user-1',
      email_enabled: true,
      in_app_enabled: true,
    };
    mockIsLoading = false;
    mockError = null;
  });

  it('renders preference toggles and security override notice', () => {
    render(<NotificationPreferencesCard />);

    expect(screen.getByText('Notification Preferences')).toBeInTheDocument();
    expect(screen.getByText('Email Notifications')).toBeInTheDocument();
    expect(screen.getByText('In-App Notifications')).toBeInTheDocument();
    expect(screen.getByText(/Critical Security Overrides:/i)).toBeInTheDocument();

    const emailCheckbox = screen.getByLabelText(/toggle email notifications/i) as HTMLInputElement;
    const inAppCheckbox = screen.getByLabelText(/toggle in-app notifications/i) as HTMLInputElement;

    expect(emailCheckbox.checked).toBe(true);
    expect(inAppCheckbox.checked).toBe(true);
  });

  it('disables save button when no changes are made', () => {
    render(<NotificationPreferencesCard />);

    const saveButton = screen.getByRole('button', { name: /save preferences/i });
    expect(saveButton).toBeDisabled();
  });

  it('enables save button when a toggle is changed and saves successfully', () => {
    render(<NotificationPreferencesCard />);

    const emailCheckbox = screen.getByLabelText(/toggle email notifications/i);
    fireEvent.click(emailCheckbox);

    const saveButton = screen.getByRole('button', { name: /save preferences/i });
    expect(saveButton).not.toBeDisabled();

    fireEvent.click(saveButton);

    expect(mockUpdateMutate).toHaveBeenCalledWith({
      organization_id: 'org-test',
      email_enabled: false,
      in_app_enabled: true,
    });
    expect(screen.getByText('Saved')).toBeInTheDocument();
  });

  it('renders loading state when fetching preferences', () => {
    mockIsLoading = true;
    render(<NotificationPreferencesCard />);

    expect(screen.getByText(/loading preferences/i)).toBeInTheDocument();
  });

  it('renders error state with retry button', () => {
    mockError = new Error('Failed to load');
    render(<NotificationPreferencesCard />);

    expect(screen.getByText(/failed to load notification preferences/i)).toBeInTheDocument();
    const retryButton = screen.getByRole('button', { name: /retry/i });
    fireEvent.click(retryButton);
    expect(mockRefetch).toHaveBeenCalled();
  });
});
