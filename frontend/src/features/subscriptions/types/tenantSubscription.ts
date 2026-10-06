/**
 * Tenant Subscription & Entitlements Type Definitions.
 * Startup Capability 03 — Phase 03C: Tenant Entitlement Enforcement.
 */

export interface TenantSubscriptionInfo {
  id: string;
  status: 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'CANCELED' | 'EXPIRED';
  is_active: boolean;
  is_trial_active: boolean;
  days_remaining_in_trial: number | null;
  billing_cycle: 'MONTHLY' | 'YEARLY';
  trial_start: string | null;
  trial_end: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  canceled_at: string | null;
}

export interface TenantPlanInfo {
  id: string;
  code: string;
  name: string;
  description: string;
  price_monthly: string;
  price_yearly: string;
  currency: string;
  trial_days: number;
  max_agents: number;
  max_teams: number;
  features_list: string[];
}

export interface SeatEntitlementInfo {
  current: number;
  limit: number;
  remaining: number | null;
  is_unlimited: boolean;
  is_limit_reached: boolean;
}

export interface TeamEntitlementInfo {
  limit: number;
  is_unlimited: boolean;
}

export interface TenantFeatureFlags {
  custom_sla: boolean;
  export_reports: boolean;
  api_access: boolean;
  priority_support: boolean;
  [key: string]: boolean;
}

export interface TenantEntitlements {
  organization_id: string;
  organization_name: string;
  is_active: boolean;
  subscription: TenantSubscriptionInfo | null;
  plan: TenantPlanInfo | null;
  seats: SeatEntitlementInfo;
  teams: TeamEntitlementInfo;
  features: TenantFeatureFlags;
  evaluated_at: string;
}
