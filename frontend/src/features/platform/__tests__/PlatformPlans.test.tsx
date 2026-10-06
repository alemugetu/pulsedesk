/**
 * Unit and integration tests for Startup Capability 03 — Phase 03B: Platform Plan Management UI.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { PlanFormModal } from '../components/PlanFormModal';
import { PlanStatusModal } from '../components/PlanStatusModal';
import { AssignPlanModal } from '../components/AssignPlanModal';
import PlatformPlansPage from '../../../pages/admin/PlatformPlansPage';
import type { Plan } from '../types/subscriptions';
import * as planService from '../services/platformPlanService';

// Mock the planService module
vi.mock('../services/platformPlanService');

vi.mock('../../auth/hooks/useAuth', () => ({
  useAuth: () => ({
    authState: {
      user: {
        id: 'admin-1',
        email: 'admin@pulsedesk.test',
        is_platform_staff: true,
        is_platform_superuser: true,
      },
      isAuthenticated: true,
    },
  }),
}));

const mockPlans: Plan[] = [
  {
    id: 'plan-1',
    code: 'starter',
    name: 'Starter Plan',
    description: 'Essential incident management for small support teams.',
    status: 'ACTIVE',
    price_monthly: '0.00',
    price_yearly: '0.00',
    currency: 'ETB',
    trial_days: 14,
    is_default: true,
    max_agents: 3,
    max_teams: 1,
    feature_flags: {
      custom_sla: false,
      export_reports: false,
      api_access: false,
      priority_support: false,
    },
    features_list: ['Up to 3 Agent Seats', '1 Department Team'],
    active_subscriptions_count: 5,
    created_at: '2026-10-06T00:00:00Z',
    updated_at: '2026-10-06T00:00:00Z',
  },
  {
    id: 'plan-2',
    code: 'professional',
    name: 'Professional Plan',
    description: 'Advanced tooling for growing organizations.',
    status: 'ACTIVE',
    price_monthly: '1500.00',
    price_yearly: '15000.00',
    currency: 'ETB',
    trial_days: 14,
    is_default: false,
    max_agents: 15,
    max_teams: 5,
    feature_flags: {
      custom_sla: true,
      export_reports: true,
      api_access: true,
      priority_support: false,
    },
    features_list: ['Up to 15 Agent Seats', 'Custom SLA Policies'],
    active_subscriptions_count: 12,
    created_at: '2026-10-06T00:00:00Z',
    updated_at: '2026-10-06T00:00:00Z',
  },
  {
    id: 'plan-3',
    code: 'enterprise',
    name: 'Enterprise Plan',
    description: 'Unlimited capacity for high-volume support desks.',
    status: 'INACTIVE',
    price_monthly: '5000.00',
    price_yearly: '50000.00',
    currency: 'ETB',
    trial_days: 30,
    is_default: false,
    max_agents: 0,
    max_teams: 0,
    feature_flags: {
      custom_sla: true,
      export_reports: true,
      api_access: true,
      priority_support: true,
    },
    features_list: ['Unlimited Agent Seats', '24/7 Priority Support'],
    active_subscriptions_count: 2,
    created_at: '2026-10-06T00:00:00Z',
    updated_at: '2026-10-06T00:00:00Z',
  },
];

function renderWithProviders(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe('Startup Capability 03 — Phase 03B: Platform Plan Management UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('PlanFormModal', () => {
    it('renders create mode with empty fields and default bullet points', () => {
      render(
        <PlanFormModal
          isOpen={true}
          onClose={vi.fn()}
          onSubmit={vi.fn()}
        />
      );

      expect(screen.getByText('Provision New Subscription Plan')).toBeInTheDocument();
      expect(screen.getByPlaceholderText('e.g. Professional Plan')).toBeInTheDocument();
      expect(screen.getByPlaceholderText('e.g. professional')).toBeInTheDocument();
      expect(screen.getByText('Create Plan Tier')).toBeInTheDocument();
    });

    it('auto-slugifies code when typing name in create mode', () => {
      render(
        <PlanFormModal
          isOpen={true}
          onClose={vi.fn()}
          onSubmit={vi.fn()}
        />
      );

      const nameInput = screen.getByPlaceholderText('e.g. Professional Plan');
      const codeInput = screen.getByPlaceholderText('e.g. professional');

      fireEvent.change(nameInput, { target: { value: 'Growth Enterprise Plus' } });
      expect((codeInput as HTMLInputElement).value).toBe('growth-enterprise-plus');
    });

    it('populates fields in edit mode and disables code input', () => {
      render(
        <PlanFormModal
          isOpen={true}
          plan={mockPlans[1]}
          onClose={vi.fn()}
          onSubmit={vi.fn()}
        />
      );

      expect(screen.getByText(/Edit Plan — Professional Plan/i)).toBeInTheDocument();
      const codeInput = screen.getByDisplayValue('professional');
      expect(codeInput).toBeDisabled();
      expect(screen.getByDisplayValue('1500.00')).toBeInTheDocument();
      expect(screen.getByDisplayValue('15000.00')).toBeInTheDocument();
    });

    it('submits updated payload when form is submitted', async () => {
      const onSubmit = vi.fn().mockResolvedValue(undefined);
      const onClose = vi.fn();

      render(
        <PlanFormModal
          isOpen={true}
          plan={mockPlans[1]}
          onClose={onClose}
          onSubmit={onSubmit}
        />
      );

      const nameInput = screen.getByDisplayValue('Professional Plan');
      fireEvent.change(nameInput, { target: { value: 'Professional Plus' } });

      const saveButton = screen.getByText('Save Changes');
      fireEvent.click(saveButton);

      await waitFor(() => {
        expect(onSubmit).toHaveBeenCalledWith(
          expect.objectContaining({
            name: 'Professional Plus',
            price_monthly: 1500,
            price_yearly: 15000,
            currency: 'ETB',
          })
        );
        expect(onClose).toHaveBeenCalled();
      });
    });
  });

  describe('PlanStatusModal', () => {
    it('renders plan status confirmation details', () => {
      render(
        <PlanStatusModal
          isOpen={true}
          plan={mockPlans[0]}
          targetStatus="INACTIVE"
          onClose={vi.fn()}
          onConfirm={vi.fn()}
        />
      );

      expect(screen.getByText('Deactivate Plan Tier')).toBeInTheDocument();
      expect(
        screen.getByText(/Deactivating "Starter Plan" hides it from self-serve/i)
      ).toBeInTheDocument();
      expect(screen.getByText('Deactivate Plan')).toBeInTheDocument();
    });

    it('submits status confirmation on click', async () => {
      const onConfirm = vi.fn().mockResolvedValue(undefined);
      const onClose = vi.fn();

      render(
        <PlanStatusModal
          isOpen={true}
          plan={mockPlans[0]}
          targetStatus="INACTIVE"
          onClose={onClose}
          onConfirm={onConfirm}
        />
      );

      const confirmButton = screen.getByText('Deactivate Plan');
      fireEvent.click(confirmButton);

      await waitFor(() => {
        expect(onConfirm).toHaveBeenCalledWith('INACTIVE');
        expect(onClose).toHaveBeenCalled();
      });
    });
  });

  describe('AssignPlanModal', () => {
    it('renders plan selection and warns if seat capacity is exceeded', async () => {
      vi.mocked(planService.getPlatformPlans).mockResolvedValue(mockPlans);

      renderWithProviders(
        <AssignPlanModal
          isOpen={true}
          organizationId="org-1"
          organizationName="Acme Corp"
          currentSubscription={{
            id: 'sub-1',
            organization_id: 'org-1',
            organization_name: 'Acme Corp',
            organization_slug: 'acme',
            plan: mockPlans[1],
            status: 'ACTIVE',
            billing_cycle: 'MONTHLY',
            seat_usage: {
              active_members_count: 10,
              max_agents: 15,
              seats_available: 5,
              is_unlimited: false,
            },
            created_at: '2026-10-06T00:00:00Z',
            updated_at: '2026-10-06T00:00:00Z',
          }}
          onClose={vi.fn()}
          onConfirm={vi.fn()}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('Starter Plan')).toBeInTheDocument();
      });

      expect(screen.getByText('Assign Subscription Plan')).toBeInTheDocument();
      expect(screen.getByText('10 seats')).toBeInTheDocument();

      // Click on Starter Plan which only allows 3 seats
      const starterPlanCard = screen.getByText('Starter Plan');
      fireEvent.click(starterPlanCard);

      // Warning should be displayed
      expect(screen.getByText('Capacity Limit Exceeded')).toBeInTheDocument();
      expect(
        screen.getByText(/The organization has 10 active members, but Starter Plan allows a maximum of 3 agents/i)
      ).toBeInTheDocument();
    });

    it('submits valid plan assignment', async () => {
      vi.mocked(planService.getPlatformPlans).mockResolvedValue(mockPlans);
      const onConfirm = vi.fn().mockResolvedValue(undefined);
      const onClose = vi.fn();

      renderWithProviders(
        <AssignPlanModal
          isOpen={true}
          organizationId="org-1"
          organizationName="Acme Corp"
          currentSubscription={{
            id: 'sub-1',
            organization_id: 'org-1',
            organization_name: 'Acme Corp',
            organization_slug: 'acme',
            plan: mockPlans[0],
            status: 'ACTIVE',
            billing_cycle: 'MONTHLY',
            seat_usage: {
              active_members_count: 2,
              max_agents: 3,
              seats_available: 1,
              is_unlimited: false,
            },
            created_at: '2026-10-06T00:00:00Z',
            updated_at: '2026-10-06T00:00:00Z',
          }}
          onClose={onClose}
          onConfirm={onConfirm}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('Professional Plan')).toBeInTheDocument();
      });

      // Select Professional Plan
      const proPlanCard = screen.getByText('Professional Plan');
      fireEvent.click(proPlanCard);

      const confirmButton = screen.getByText('Assign Plan');
      fireEvent.click(confirmButton);

      await waitFor(() => {
        expect(onConfirm).toHaveBeenCalledWith(
          expect.objectContaining({
            plan_id: 'plan-2',
            billing_cycle: 'MONTHLY',
          })
        );
        expect(onClose).toHaveBeenCalled();
      });
    });
  });

  describe('PlatformPlansPage', () => {
    it('renders plans catalog, metrics cards, and cards list', async () => {
      vi.mocked(planService.getPlatformPlans).mockResolvedValue(mockPlans);

      renderWithProviders(<PlatformPlansPage />);

      // Await data loaded
      await waitFor(() => {
        expect(screen.getByRole('heading', { name: 'Starter Plan' })).toBeInTheDocument();
      });

      expect(screen.getByText('Subscription & Plan Tiers')).toBeInTheDocument();

      // Metrics cards
      expect(screen.getByText('Total Tiers')).toBeInTheDocument();
      expect(screen.getByText('Active Plans')).toBeInTheDocument();
      expect(screen.getByText('Inactive / Hidden')).toBeInTheDocument();
      expect(screen.getAllByText('Default Signup').length).toBeGreaterThanOrEqual(1);

      // Verify Plan names rendered
      expect(screen.getByRole('heading', { name: 'Professional Plan' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Enterprise Plan' })).toBeInTheDocument();

      // Pricing rendered
      expect(screen.getByText(/\b1,500 ETB/i)).toBeInTheDocument();
      expect(screen.getByText(/\b5,000 ETB/i)).toBeInTheDocument();

      // Feature tags rendered
      expect(screen.getAllByText('Custom SLA').length).toBeGreaterThan(0);
      expect(screen.getAllByText('REST API').length).toBeGreaterThan(0);
    });

    it('filters plans by search query', async () => {
      vi.mocked(planService.getPlatformPlans).mockImplementation(async (params) => {
        if (params?.search) {
          const q = params.search.toLowerCase();
          return mockPlans.filter(
            (p) => p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q)
          );
        }
        return mockPlans;
      });

      renderWithProviders(<PlatformPlansPage />);

      await waitFor(() => {
        expect(screen.getByRole('heading', { name: 'Starter Plan' })).toBeInTheDocument();
      });

      const searchInput = screen.getByPlaceholderText(/Search plans by name or slug/i);
      fireEvent.change(searchInput, { target: { value: 'Enterprise' } });

      await waitFor(() => {
        expect(screen.getByRole('heading', { name: 'Enterprise Plan' })).toBeInTheDocument();
      });

      expect(screen.queryByRole('heading', { name: 'Starter Plan' })).not.toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Professional Plan' })).not.toBeInTheDocument();
    });

    it('opens provision modal when provision button is clicked', async () => {
      vi.mocked(planService.getPlatformPlans).mockResolvedValue(mockPlans);

      renderWithProviders(<PlatformPlansPage />);

      await waitFor(() => {
        expect(screen.getByText('Provision New Plan')).toBeInTheDocument();
      });

      const provisionButton = screen.getByText('Provision New Plan');
      fireEvent.click(provisionButton);

      expect(screen.getByText('Provision New Subscription Plan')).toBeInTheDocument();
    });
  });
});
