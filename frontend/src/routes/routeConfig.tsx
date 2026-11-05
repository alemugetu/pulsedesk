/**
 * Route configuration for PulseDesk.
 * 
 * Defines the route structure supporting:
 * - Public routes (landing, about, features, etc.)
 * - Authentication routes (login, register, password management)
 * - Protected application routes (dashboard, incidents, reports, settings)
 * 
 * Phase 13.2: Public routes implemented with PublicLayout
 * Phase 13.3: Authentication routes implemented with route guards
 * Phase 13.4: Application shell with AppLayout and protected app routes implemented
 */

import { type RouteObject } from 'react-router-dom';
import { RootLayout } from '../layouts/RootLayout';
import { PublicLayout } from '../layouts/public/PublicLayout';
import { AuthPageLayout } from '../layouts/auth/AuthPageLayout';
import { AppLayout } from '../layouts/app/AppLayout';
import { ProtectedRoute } from './guards/ProtectedRoute';
import { PublicOnlyRoute } from './guards/PublicOnlyRoute';
import { PermissionRouteGuard } from './guards/PermissionRouteGuard';
import { PlatformAdminGuard } from './guards/PlatformAdminGuard';
import { Placeholder } from './Placeholder';
import { HomePage } from '../pages/public/HomePage';
import { AboutPage } from '../pages/public/AboutPage';
import { FeaturesPage } from '../pages/public/FeaturesPage';
import { ContactPage } from '../pages/public/ContactPage';
import { PrivacyPage } from '../pages/public/PrivacyPage';
import { TermsPage } from '../pages/public/TermsPage';
import { LoginPage } from '../pages/auth/LoginPage';
import { RegisterPage } from '../pages/auth/RegisterPage';
import { VerifyEmailPage } from '../pages/auth/VerifyEmailPage';
import { ForgotPasswordPage } from '../pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from '../pages/auth/ResetPasswordPage';
import { AppHomePage } from '../pages/app/AppHomePage';
import { OrganizationsPage } from '../pages/organizations/OrganizationsPage';
import { OrganizationPage } from '../pages/organizations/OrganizationPage';
import { IncidentsPage } from '../pages/app/IncidentsPage';
import { IncidentDetailPage } from '../pages/app/IncidentDetailPage';
import { CreateIncidentPage } from '../pages/app/CreateIncidentPage';
import { OperationsCommandCenterPage } from '../features/operations/pages/OperationsCommandCenterPage';
import { ReportsPage } from '../pages/app/ReportsPage';
import { OrganizationSettingsPage } from '../pages/app/OrganizationSettingsPage';
import { SubscriptionPage } from '../pages/app/SubscriptionPage';
import { PaymentCallbackPage } from '../pages/app/PaymentCallbackPage';
import { AuditLogsPage } from '../pages/app/AuditLogsPage';
import { SlaPoliciesPage } from '../features/sla/pages/SlaPoliciesPage';
import { EscalationPoliciesPage } from '../features/sla/pages/EscalationPoliciesPage';
import { IncidentCategoriesPage } from '../features/incidents/pages/IncidentCategoriesPage';
import { RolesPage } from '../features/organizations/pages/RolesPage';
import { MembersPage } from '../pages/app/MembersPage';
import { CreateMemberPage } from '../pages/app/CreateMemberPage';
import { ProfilePage } from '../pages/app/ProfilePage';
import { NotificationsPage } from '../pages/app/NotificationsPage';
import { PlatformOrganizationDetailPage } from '../pages/admin/PlatformOrganizationDetailPage';
import { PlatformOrganizationsPage } from '../pages/admin/PlatformOrganizationsPage';
import { PlatformAdministratorsPage } from '../pages/admin/PlatformAdministratorsPage';
import { PlatformHealthPage } from '../pages/admin/PlatformHealthPage';
import { PlatformStatusPage } from '../pages/admin/PlatformStatusPage';
import { PlatformPlansPage } from '../pages/admin/PlatformPlansPage';
import { PlatformPlanDetailPage } from '../pages/admin/PlatformPlanDetailPage';
import { PlatformBillingPage } from '../pages/admin/PlatformBillingPage';
import { PlatformNotificationsPage } from '../pages/admin/PlatformNotificationsPage';
import { AcceptInvitePage } from '../pages/auth/AcceptInvitePage';


/**
 * Public routes - accessible without authentication
 * Phase 13.2: Full public website implementation
 */
const publicRoutes: RouteObject[] = [
  {
    element: <PublicLayout />,
    children: [
      {
        path: '/',
        element: <HomePage />,
      },
      {
        path: '/about',
        element: <AboutPage />,
      },
      {
        path: '/features',
        element: <FeaturesPage />,
      },
      {
        path: '/contact',
        element: <ContactPage />,
      },
      {
        path: '/privacy',
        element: <PrivacyPage />,
      },
      {
        path: '/terms',
        element: <TermsPage />,
      },
    ],
  },
];

/**
 * Authentication routes - login, register, password management
 * Phase 13.3: Full authentication implementation with public-only route guards
 */
const authRoutes: RouteObject[] = [
  {
    element: <AuthPageLayout />,
    children: [
      {
        path: '/login',
        element: (
          <PublicOnlyRoute>
            <LoginPage />
          </PublicOnlyRoute>
        ),
      },
      {
        path: '/register',
        element: (
          <PublicOnlyRoute>
            <RegisterPage />
          </PublicOnlyRoute>
        ),
      },
      {
        path: '/verify-email',
        element: (
          <PublicOnlyRoute>
            <VerifyEmailPage />
          </PublicOnlyRoute>
        ),
      },
      {
        path: '/resend-verification',
        element: (
          <PublicOnlyRoute>
            <VerifyEmailPage />
          </PublicOnlyRoute>
        ),
      },
      {
        path: '/forgot-password',
        element: (
          <PublicOnlyRoute>
            <ForgotPasswordPage />
          </PublicOnlyRoute>
        ),
      },
      {
        path: '/reset-password',
        element: (
          <PublicOnlyRoute>
            <ResetPasswordPage />
          </PublicOnlyRoute>
        ),
      },
    ],
  },
];

/**
 * Protected application routes - require authentication
 * Phase 13.4: Application shell with AppLayout and AppHomePage implemented
 * Phase 13.5: Organization routes added
 * Phase 13.6: Incident routes added
 * Phase 13.9: Operations Command Center route added
 */
const protectedRoutes: RouteObject[] = [
  {
    path: '/app',
    element: (
      <ProtectedRoute>
        <AppLayout />
      </ProtectedRoute>
    ),
    children: [
      {
        index: true,
        element: <AppHomePage />,
      },
      {
        path: 'organizations',
        element: (
          <PermissionRouteGuard permission="organization.view">
            <OrganizationsPage />
          </PermissionRouteGuard>
        ),
      },
      {
        path: 'organizations/:organizationId',
        element: (
          <PermissionRouteGuard permission="organization.view">
            <OrganizationPage />
          </PermissionRouteGuard>
        ),
      },
      {
        path: 'members',
        element: (
          <PermissionRouteGuard permission="member.view">
            <MembersPage />
          </PermissionRouteGuard>
        ),
      },
      {
        path: 'members/new',
        element: (
          <PermissionRouteGuard permission="member.invite">
            <CreateMemberPage />
          </PermissionRouteGuard>
        ),
      },
      {
        path: 'incidents',
        element: (
          <PermissionRouteGuard permission="incident.view">
            <IncidentsPage />
          </PermissionRouteGuard>
        ),
      },
      {
        path: 'incidents/new',
        element: (
          <PermissionRouteGuard permission="incident.create">
            <CreateIncidentPage />
          </PermissionRouteGuard>
        ),
      },
      {
        path: 'incidents/:incidentId',
        element: (
          <PermissionRouteGuard permission="incident.view">
            <IncidentDetailPage />
          </PermissionRouteGuard>
        ),
      },
      {
        path: 'operations',
        element: (
          <PermissionRouteGuard permission="incident.view">
            <OperationsCommandCenterPage />
          </PermissionRouteGuard>
        ),
      },
      {
        path: 'reports',
        element: (
          <PermissionRouteGuard permission="report.view">
            <ReportsPage />
          </PermissionRouteGuard>
        ),
      },
      {
        path: 'audit',
        element: (
          <PermissionRouteGuard permission="audit_log.view">
            <AuditLogsPage />
          </PermissionRouteGuard>
        ),
      },
      {
        path: 'subscription',
        element: (
          <PermissionRouteGuard permission="settings.view">
            <SubscriptionPage />
          </PermissionRouteGuard>
        ),
      },
      {
        path: 'settings',
        element: (
          <PermissionRouteGuard permission="settings.view">
            <OrganizationSettingsPage />
          </PermissionRouteGuard>
        ),
      },
      {
        path: 'billing/payment-callback',
        element: <PaymentCallbackPage />,
      },
      {
        path: 'sla',
        element: (
          <PermissionRouteGuard permission="sla.view">
            <SlaPoliciesPage />
          </PermissionRouteGuard>
        ),
      },
      {
        path: 'escalation',
        element: (
          <PermissionRouteGuard permission="escalation.view">
            <EscalationPoliciesPage />
          </PermissionRouteGuard>
        ),
      },
      {
        path: 'categories',
        element: (
          <PermissionRouteGuard permission="incident.view">
            <IncidentCategoriesPage />
          </PermissionRouteGuard>
        ),
      },
      {
        path: 'roles',
        element: (
          <PermissionRouteGuard permission="role.view">
            <RolesPage />
          </PermissionRouteGuard>
        ),
      },
      {
        path: 'profile',
        element: <ProfilePage />,
      },
      {
        path: 'notifications',
        element: <NotificationsPage />,
      },
      {
        path: 'accept-invite',
        element: <AcceptInvitePage />,
      },
      {
        path: 'platform',
        element: (
          <PlatformAdminGuard>
            <PlatformOrganizationsPage />
          </PlatformAdminGuard>
        ),
      },
      {
        path: 'platform/organizations/:organizationId',
        element: (
          <PlatformAdminGuard>
            <PlatformOrganizationDetailPage />
          </PlatformAdminGuard>
        ),
      },
      {
        path: 'platform/plans',
        element: (
          <PlatformAdminGuard>
            <PlatformPlansPage />
          </PlatformAdminGuard>
        ),
      },
      {
        path: 'platform/plans/:planId',
        element: (
          <PlatformAdminGuard>
            <PlatformPlanDetailPage />
          </PlatformAdminGuard>
        ),
      },
      {
        path: 'platform/billing',
        element: (
          <PlatformAdminGuard>
            <PlatformBillingPage />
          </PlatformAdminGuard>
        ),
      },
      {
        path: 'platform/notifications',
        element: (
          <PlatformAdminGuard>
            <PlatformNotificationsPage />
          </PlatformAdminGuard>
        ),
      },
      {
        path: 'platform/administrators',
        element: (
          <PlatformAdminGuard requireSuperuser={true}>
            <PlatformAdministratorsPage />
          </PlatformAdminGuard>
        ),
      },
      {
        path: 'platform/health',
        element: (
          <PlatformAdminGuard>
            <PlatformHealthPage />
          </PlatformAdminGuard>
        ),
      },
      {
        path: 'platform/status',
        element: (
          <PlatformAdminGuard>
            <PlatformStatusPage />
          </PlatformAdminGuard>
        ),
      },
    ],
  },
];

/**
 * Complete route configuration
 * Phase 13.3: Public routes fully implemented, authentication routes with guards implemented
 * Phase 13.4: Application shell with AppLayout and protected app routes implemented
 * Phase 13.5: Organization routes added
 * Phase 13.6: Incident routes added
 */
export const routeConfig: RouteObject[] = [
  {
    element: <RootLayout />,
    children: [
      {
        path: '/accept-invite',
        element: <AcceptInvitePage />,
      },
      ...publicRoutes,
      ...authRoutes,
      ...protectedRoutes,
      {
        path: '*',
        element: <Placeholder message="404 - Page Not Found" />,
      },
    ],
  },
];
