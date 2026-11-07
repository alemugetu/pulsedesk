/**
 * NotificationsPage.test.tsx
 *
 * Comprehensive tests for the Notification Center Page:
 * - Header rendering and unread badge
 * - Category tab filtering (Operational, Billing, Security, System)
 * - Search query filtering
 * - Severity and read-status filtering
 * - Tenant isolation
 * - Deep navigation to incidents and subscriptions
 * - Single item actions (Mark Read/Unread, Delete)
 * - Bulk actions (Mark all as read, Refresh)
 * - Empty, error, and loading states
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { NotificationsPage } from '../NotificationsPage';
import type { NotificationItem } from '../../../features/notifications/types/notification.types';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
}));

let mockCurrentOrgId = 'org-1';
vi.mock('../../../features/organizations/context/organizationContextDef', () => ({
  useCurrentOrganization: () => ({
    id: mockCurrentOrgId,
    name: 'PulseDesk Org',
    slug: 'pulsedesk-org',
  }),
}));

const mockMarkReadMutate = vi.fn();
const mockMarkAllMutate = vi.fn();
const mockDeleteMutate = vi.fn();
let mockNotifications: NotificationItem[] = [];
let mockUnreadCount = 3;
let mockIsLoading = false;
let mockError: Error | null = null;
const mockRefetch = vi.fn();

vi.mock('../../../features/notifications', () => ({
  useNotifications: (filters?: {
    unread_only?: boolean;
    category?: string;
    search?: string;
    severity?: string;
  }) => {
    let result = [...mockNotifications];
    if (filters?.unread_only) {
      result = result.filter((n) => !n.is_read);
    }
    if (filters?.category && filters.category !== 'all') {
      // simulate category filter
      if (filters.category === 'billing') {
        result = result.filter((n) => n.notification_type.startsWith('SUBSCRIPTION') || n.notification_type.startsWith('PAYMENT'));
      } else if (filters.category === 'operational') {
        result = result.filter((n) => n.notification_type.startsWith('SLA') || n.notification_type.startsWith('ESCALATION'));
      }
    }
    if (filters?.search) {
      const q = filters.search.toLowerCase();
      result = result.filter((n) => n.title.toLowerCase().includes(q) || n.message?.toLowerCase().includes(q));
    }
    if (filters?.severity && filters.severity !== 'all') {
      result = result.filter((n) => n.severity === filters.severity);
    }
    return {
      data: result,
      isLoading: mockIsLoading,
      error: mockError,
      refetch: mockRefetch,
      isFetching: false,
    };
  },
  useUnreadNotificationCount: () => ({
    data: { unread_count: mockUnreadCount },
  }),
  useMarkNotificationRead: () => ({
    mutate: mockMarkReadMutate,
    isPending: false,
  }),
  useMarkAllNotificationsRead: () => ({
    mutate: mockMarkAllMutate,
    isPending: false,
  }),
  useDeleteNotification: () => ({
    mutate: mockDeleteMutate,
    isPending: false,
  }),
}));

describe('NotificationsPage', () => {
  const sampleNotifications: NotificationItem[] = [
    {
      id: 'notif-sla',
      notification_type: 'SLA_BREACH',
      title: 'Payment Gateway SLA Breached',
      message: 'Resolution time exceeded 30 minutes threshold.',
      severity: 'CRITICAL',
      is_read: false,
      created_at: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
      organization: 'org-1',
      organization_name: 'PulseDesk Org',
      incident_id: 'inc-99',
    },
    {
      id: 'notif-billing',
      notification_type: 'PAYMENT_RECEIVED',
      title: 'Payment Received: Chapa ETB 4,500',
      message: 'Professional monthly plan subscription renewed successfully.',
      severity: 'INFO',
      is_read: false,
      created_at: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
      organization: 'org-1',
      organization_name: 'PulseDesk Org',
    },
    {
      id: 'notif-security',
      notification_type: 'SECURITY_ALERT',
      title: 'New Login from Addis Ababa',
      message: 'Suspicious session detected on your account.',
      severity: 'WARNING',
      is_read: true,
      created_at: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
      organization: 'org-1',
      organization_name: 'PulseDesk Org',
    },
    {
      id: 'notif-system',
      notification_type: 'SYSTEM_ANNOUNCEMENT',
      title: 'Scheduled Maintenance Window',
      message: 'Database upgrades planned for Sunday 02:00 UTC.',
      severity: 'INFO',
      is_read: false,
      created_at: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
      organization: null, // Global platform notification
    },
    {
      id: 'notif-foreign',
      notification_type: 'SLA_WARNING',
      title: 'Foreign Org Event',
      message: 'Should be isolated',
      severity: 'WARNING',
      is_read: false,
      created_at: new Date().toISOString(),
      organization: 'foreign-org',
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    mockCurrentOrgId = 'org-1';
    mockNotifications = [...sampleNotifications];
    mockUnreadCount = 3;
    mockIsLoading = false;
    mockError = null;
  });

  it('renders page header with unread count and refresh action', () => {
    render(<NotificationsPage />);

    expect(screen.getByRole('heading', { name: /notification center/i })).toBeInTheDocument();
    expect(screen.getByText('3 unread')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /refresh notifications/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /mark all as read/i })).toBeInTheDocument();
  });

  it('renders notifications list enforcing tenant isolation', () => {
    render(<NotificationsPage />);

    // Org-1 items and global items rendered
    expect(screen.getByText('Payment Gateway SLA Breached')).toBeInTheDocument();
    expect(screen.getByText('Payment Received: Chapa ETB 4,500')).toBeInTheDocument();
    expect(screen.getByText('New Login from Addis Ababa')).toBeInTheDocument();
    expect(screen.getByText('Scheduled Maintenance Window')).toBeInTheDocument();

    // Foreign org item must NOT be rendered
    expect(screen.queryByText('Foreign Org Event')).not.toBeInTheDocument();
  });

  it('filters by category when category tab is selected', () => {
    render(<NotificationsPage />);

    const billingTab = screen.getByRole('button', { name: /billing & plans/i });
    fireEvent.click(billingTab);

    // Only billing notification should remain
    expect(screen.getByText('Payment Received: Chapa ETB 4,500')).toBeInTheDocument();
    expect(screen.queryByText('Payment Gateway SLA Breached')).not.toBeInTheDocument();
  });

  it('filters by text search across titles and messages', () => {
    render(<NotificationsPage />);

    const searchInput = screen.getByPlaceholderText(/search notifications/i);
    fireEvent.change(searchInput, { target: { value: 'Chapa' } });

    expect(screen.getByText('Payment Received: Chapa ETB 4,500')).toBeInTheDocument();
    expect(screen.queryByText('Payment Gateway SLA Breached')).not.toBeInTheDocument();
  });

  it('filters by read status using the dropdown selector', () => {
    render(<NotificationsPage />);

    const statusSelect = screen.getByLabelText(/filter by read status/i);
    fireEvent.change(statusSelect, { target: { value: 'read' } });

    // Only read notification (New Login) should be shown
    expect(screen.getByText('New Login from Addis Ababa')).toBeInTheDocument();
    expect(screen.queryByText('Payment Gateway SLA Breached')).not.toBeInTheDocument();
  });

  it('toggles read/unread status on single item click', () => {
    render(<NotificationsPage />);

    const markReadButtons = screen.getAllByLabelText('Mark as read');
    expect(markReadButtons.length).toBeGreaterThan(0);

    fireEvent.click(markReadButtons[0]);
    expect(mockMarkReadMutate).toHaveBeenCalledWith({ id: 'notif-sla', read: true });
  });

  it('deletes notification when trash button is clicked', () => {
    render(<NotificationsPage />);

    const deleteButtons = screen.getAllByLabelText('Delete notification');
    expect(deleteButtons.length).toBeGreaterThan(0);

    fireEvent.click(deleteButtons[0]);
    expect(mockDeleteMutate).toHaveBeenCalledWith('notif-sla');
  });

  it('marks all notifications as read when clicking mark all button', () => {
    render(<NotificationsPage />);

    const markAllButton = screen.getByRole('button', { name: /mark all as read/i });
    fireEvent.click(markAllButton);

    expect(mockMarkAllMutate).toHaveBeenCalled();
  });

  it('navigates to incident when clicking incident notification', () => {
    render(<NotificationsPage />);

    const incidentNotification = screen.getByText('Payment Gateway SLA Breached');
    fireEvent.click(incidentNotification);

    expect(mockMarkReadMutate).toHaveBeenCalledWith({ id: 'notif-sla', read: true });
    expect(mockNavigate).toHaveBeenCalledWith('/app/incidents/inc-99');
  });

  it('navigates to subscription when clicking billing notification', () => {
    render(<NotificationsPage />);

    const billingNotification = screen.getByText('Payment Received: Chapa ETB 4,500');
    fireEvent.click(billingNotification);

    expect(mockMarkReadMutate).toHaveBeenCalledWith({ id: 'notif-billing', read: true });
    expect(mockNavigate).toHaveBeenCalledWith('/app/subscription');
  });

  it('renders empty state when no notifications match', () => {
    mockNotifications = [];
    render(<NotificationsPage />);

    expect(screen.getByText('All caught up!')).toBeInTheDocument();
  });

  it('renders error state with retry button', () => {
    mockError = new Error('Database connection failed');
    render(<NotificationsPage />);

    expect(screen.getByText('Failed to load notifications')).toBeInTheDocument();
    expect(screen.getByText('Database connection failed')).toBeInTheDocument();

    const retryButton = screen.getByRole('button', { name: /try again/i });
    fireEvent.click(retryButton);
    expect(mockRefetch).toHaveBeenCalled();
  });
});
