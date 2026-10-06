/**
 * Type definitions for Platform Subscription & Plan Tier Management.
 * Startup Capability 03 — Phase 03B.
 */

export type PlanStatus = 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';

export type SubscriptionStatus =
  | 'TRIALING'
  | 'ACTIVE'
  | 'PAST_DUE'
  | 'CANCELED'
  | 'EXPIRED';

export type BillingCycle = 'MONTHLY' | 'YEARLY';

export interface Plan {
  id: string;
  code: string;
  name: string;
  description: string;
  status: PlanStatus;
  price_monthly: string | number;
  price_yearly: string | number;
  currency: string;
  trial_days: number;
  is_default: boolean;
  max_agents: number;
  max_teams: number;
  feature_flags: Record<string, boolean>;
  features_list: string[];
  active_subscriptions_count: number;
  created_at: string;
  updated_at: string;
}

export interface PlanCreatePayload {
  code: string;
  name: string;
  description?: string;
  status?: PlanStatus;
  price_monthly: number;
  price_yearly: number;
  currency?: string;
  trial_days?: number;
  is_default?: boolean;
  max_agents?: number;
  max_teams?: number;
  feature_flags?: Record<string, boolean>;
  features_list?: string[];
}

export interface PlanUpdatePayload {
  name?: string;
  description?: string;
  status?: PlanStatus;
  price_monthly?: number;
  price_yearly?: number;
  currency?: string;
  trial_days?: number;
  is_default?: boolean;
  max_agents?: number;
  max_teams?: number;
  feature_flags?: Record<string, boolean>;
  features_list?: string[];
}

export interface SeatUsage {
  active_members_count: number;
  max_agents: number;
  seats_available: number | null;
  is_unlimited: boolean;
}

export interface OrganizationSubscription {
  id: string | null;
  organization_id: string;
  organization_name: string;
  organization_slug: string;
  plan: Plan | null;
  status: SubscriptionStatus | null;
  billing_cycle: BillingCycle | null;
  trial_start: string | null;
  trial_end: string | null;
  is_trial_active: boolean;
  days_remaining_in_trial: number;
  current_period_start: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  canceled_at: string | null;
  seat_usage: SeatUsage;
  created_at: string | null;
  updated_at: string | null;
}

export interface AssignPlanPayload {
  plan_id?: string;
  plan_code?: string;
  billing_cycle?: BillingCycle;
  trial_days?: number;
  reason?: string;
}
