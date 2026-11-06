/**
 * CTASection component - Call-to-action section for landing page.
 * 
 * Provides a strong final call-to-action.
 */

import { PublicCTA } from '../components/PublicCTA';
import { CTA_CONTENT } from '../content';
import { useAuth } from '../../auth/hooks/useAuth';

/**
 * CTASection component for landing page
 */
export function CTASection() {
  const { authState } = useAuth();
  const primaryCta = authState.isAuthenticated
    ? { label: 'Go to Dashboard', path: '/app' }
    : CTA_CONTENT.primaryCta;

  return (
    <PublicCTA
      title={CTA_CONTENT.title}
      subtitle={CTA_CONTENT.subtitle}
      primaryCta={primaryCta}
      secondaryCta={CTA_CONTENT.secondaryCta}
    />
  );
}
