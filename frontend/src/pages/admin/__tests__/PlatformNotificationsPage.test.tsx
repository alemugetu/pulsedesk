/**
 * PlatformNotificationsPage.test.tsx
 *
 * Tests for the Platform Administration Communications & Delivery Hub:
 * - Delivery metrics overview cards
 * - Tab switcher (Deliveries, Templates, Broadcast)
 * - Delivery log listing, status badges, and search
 * - Manual delivery retries (single and bulk)
 * - Template catalog, live preview modal, and test send
 * - System broadcast announcement submission
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PlatformNotificationsPage } from '../PlatformNotificationsPage';
import type {
  NotificationDelivery,
  NotificationDeliveryMetrics,
  NotificationTemplate,
} from '../../../features/notifications/types/notification.types';

vi.mock('react-router-dom', () => ({
  Link: ({ children, to, className }: { children?: React.ReactNode; to: string; className?: string }) => (
    <a href={to} className={className}>{children}</a>
  ),
  useLocation: () => ({ pathname: '/app/platform/notifications' }),
}));

vi.mock('../../../features/auth/hooks/useAuth', () => ({
  useAuth: () => ({
    authState: {
      user: { email: 'admin@pulsedesk.test', is_staff: true, is_superuser: true },
    },
  }),
}));

const mockRetryMutate = vi.fn();
const mockPreviewMutateAsync = vi.fn();
const mockTestSendMutateAsync = vi.fn();
const mockBroadcastMutateAsync = vi.fn();

const sampleMetrics: NotificationDeliveryMetrics = {
  total_deliveries: 150,
  sent_count: 145,
  failed_count: 5,
  pending_count: 0,
  success_rate_percent: 96.67,
  email_total: 100,
  email_sent: 96,
  email_failed: 4,
  in_app_total: 50,
  in_app_sent: 49,
  in_app_failed: 1,
};

const sampleDeliveries: NotificationDelivery[] = [
  {
    id: 'del-1',
    notification_id: 'notif-1',
    notification_title: 'Subscription Activated: Pro Plan',
    notification_type: 'SUBSCRIPTION_ACTIVATED',
    recipient_email: 'user@tenant.test',
    organization_id: 'org-1',
    organization_name: 'Tenant Alpha',
    channel: 'EMAIL',
    status: 'SENT',
    error_message: '',
    delivered_at: new Date().toISOString(),
    retry_count: 0,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'del-2',
    notification_id: 'notif-2',
    notification_title: 'SLA Breach: API Gateway',
    notification_type: 'SLA_BREACH',
    recipient_email: 'oncall@tenant.test',
    organization_id: 'org-1',
    organization_name: 'Tenant Alpha',
    channel: 'EMAIL',
    status: 'FAILED',
    error_message: 'Connection timeout connecting to mail server',
    delivered_at: null,
    retry_count: 1,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

const sampleTemplates: NotificationTemplate[] = [
  {
    notification_type: 'WELCOME',
    name: 'Welcome Email',
    category: 'security',
    description: 'Sent to new users upon signup.',
    subject_template: 'Welcome to PulseDesk, {name}!',
    template_prefix: 'welcome',
    supported_channels: ['EMAIL', 'IN_APP'],
    sample_context: { name: 'Demo User' },
  },
  {
    notification_type: 'PAYMENT_RECEIVED',
    name: 'Payment Confirmed',
    category: 'billing',
    description: 'Sent upon receipt confirmation.',
    subject_template: '{title} - PulseDesk',
    template_prefix: 'payment_outcome',
    supported_channels: ['EMAIL', 'IN_APP'],
    sample_context: { title: 'Payment Confirmed' },
  },
];

vi.mock('../../../features/notifications/hooks/useNotifications', () => ({
  usePlatformDeliveryMetrics: () => ({
    data: sampleMetrics,
    isLoading: false,
    refetch: vi.fn(),
  }),
  usePlatformDeliveries: () => ({
    data: { count: 2, results: sampleDeliveries },
    isLoading: false,
    isFetching: false,
    refetch: vi.fn(),
  }),
  usePlatformTemplates: () => ({
    data: sampleTemplates,
    isLoading: false,
  }),
  useRetryDelivery: () => ({
    mutate: mockRetryMutate,
    isPending: false,
  }),
  usePreviewTemplate: () => ({
    mutateAsync: mockPreviewMutateAsync,
    isPending: false,
  }),
  useTestSendTemplate: () => ({
    mutateAsync: mockTestSendMutateAsync,
    isPending: false,
  }),
  useBroadcastNotification: () => ({
    mutateAsync: mockBroadcastMutateAsync,
    isPending: false,
  }),
}));

describe('PlatformNotificationsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders platform header and delivery metrics summary', () => {
    render(<PlatformNotificationsPage />);

    expect(screen.getByRole('heading', { name: /communications & delivery hub/i })).toBeInTheDocument();
    expect(screen.getByText('150')).toBeInTheDocument(); // total deliveries
    expect(screen.getByText('96.67%')).toBeInTheDocument(); // success rate
    expect(screen.getByText('5')).toBeInTheDocument(); // failed count
  });

  it('renders delivery records in monitoring table with retry action', () => {
    render(<PlatformNotificationsPage />);

    expect(screen.getByText('Subscription Activated: Pro Plan')).toBeInTheDocument();
    expect(screen.getByText('SLA Breach: API Gateway')).toBeInTheDocument();
    expect(screen.getByText('user@tenant.test')).toBeInTheDocument();
    expect(screen.getByText('oncall@tenant.test')).toBeInTheDocument();

    const retryButtons = screen.getAllByRole('button', { name: /retry/i });
    expect(retryButtons.length).toBeGreaterThan(0);

    // Click retry single
    fireEvent.click(retryButtons[1]); // retry single failed delivery
    expect(mockRetryMutate).toHaveBeenCalledWith('del-2');
  });

  it('triggers retry all failed deliveries button', () => {
    render(<PlatformNotificationsPage />);

    const retryAllButton = screen.getByRole('button', { name: /retry all failed/i });
    fireEvent.click(retryAllButton);

    expect(mockRetryMutate).toHaveBeenCalledWith(undefined);
  });

  it('switches to templates tab and opens template preview modal', async () => {
    mockPreviewMutateAsync.mockResolvedValueOnce({
      notification_type: 'WELCOME',
      subject: 'Welcome to PulseDesk, Demo User!',
      html_content: '<p>Welcome content</p>',
      text_content: 'Welcome content',
    });

    render(<PlatformNotificationsPage />);

    const templatesTab = screen.getByRole('button', { name: /templates & previews/i });
    fireEvent.click(templatesTab);

    expect(screen.getByText('Welcome Email')).toBeInTheDocument();
    expect(screen.getByText('Payment Confirmed')).toBeInTheDocument();

    const previewButtons = screen.getAllByRole('button', { name: /preview & test/i });
    fireEvent.click(previewButtons[0]);

    expect(mockPreviewMutateAsync).toHaveBeenCalledWith({
      notificationType: 'WELCOME',
      customContext: { name: 'Demo User' },
    });

    expect(await screen.findByText('Preview: Welcome Email')).toBeInTheDocument();
    expect(screen.getByText('Welcome to PulseDesk, Demo User!')).toBeInTheDocument();
  });

  it('switches to broadcast tab and dispatches announcement', async () => {
    mockBroadcastMutateAsync.mockResolvedValueOnce({
      message: 'Broadcast successfully dispatched to 2 user(s).',
      recipients_count: 2,
    });

    render(<PlatformNotificationsPage />);

    const broadcastTab = screen.getByRole('button', { name: /system broadcast/i });
    fireEvent.click(broadcastTab);

    expect(screen.getByText('Compose System Broadcast')).toBeInTheDocument();

    const titleInput = screen.getByLabelText(/announcement title/i);
    const messageInput = screen.getByLabelText(/message body/i);

    fireEvent.change(titleInput, { target: { value: 'Platform Upgrade Scheduled' } });
    fireEvent.change(messageInput, { target: { value: 'Maintenance on Sunday 02:00 UTC.' } });

    const submitButton = screen.getByRole('button', { name: /dispatch broadcast/i });
    fireEvent.click(submitButton);

    expect(mockBroadcastMutateAsync).toHaveBeenCalledWith({
      title: 'Platform Upgrade Scheduled',
      message: 'Maintenance on Sunday 02:00 UTC.',
      severity: 'INFO',
      send_email: false,
    });

    expect(await screen.findByText(/broadcast successfully dispatched/i)).toBeInTheDocument();
  });
});
