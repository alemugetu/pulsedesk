/**
 * OrganizationBrand Component for PulseDesk.
 *
 * Displays the company logo to the left of the organization name.
 * Provides accessible fallback icon (Building2) if no logo is configured
 * or if the image fails to load.
 *
 * Supports flexible aspect-ratio logos without squeezing or microscopic rendering.
 */

import { useState } from 'react';
import { Building2 } from 'lucide-react';
import { useOrganizationBranding } from '../hooks/useOrganizationBranding';

export interface OrganizationBrandProps {
  organizationName?: string;
  organizationId?: string;
  logoUrl?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showName?: boolean;
  nameClassName?: string;
  className?: string;
}

export function OrganizationBrand({
  organizationName = 'Organization',
  organizationId,
  logoUrl: explicitLogoUrl,
  size = 'md',
  showName = true,
  nameClassName = '',
  className = '',
}: OrganizationBrandProps) {
  const { logoUrl: fetchedLogoUrl } = useOrganizationBranding(organizationId);
  const activeLogo = explicitLogoUrl !== undefined ? explicitLogoUrl : fetchedLogoUrl;

  const [failedLogoUrl, setFailedLogoUrl] = useState<string | null>(null);
  const hasImageError = Boolean(activeLogo && failedLogoUrl === activeLogo);

  // Generous container sizes so logos are clearly visible, crisp, and never microscopic
  const logoContainerClasses = {
    sm: 'h-8 min-w-8 max-w-[130px]',
    md: 'h-10 min-w-10 max-w-[170px]',
    lg: 'h-12 min-w-12 max-w-[220px]',
    xl: 'h-16 min-w-16 max-w-[280px]',
  };

  // Fixed square container sizes for fallback icon
  const fallbackSquareSizes = {
    sm: 'h-8 w-8',
    md: 'h-10 w-10',
    lg: 'h-12 w-12',
    xl: 'h-16 w-16',
  };

  const iconSizeClasses = {
    sm: 'h-4 w-4',
    md: 'h-5 w-5',
    lg: 'h-6 w-6',
    xl: 'h-8 w-8',
  };

  const renderLogo = () => {
    if (activeLogo && !hasImageError) {
      return (
        <div
          className={`shrink-0 overflow-hidden rounded-md border border-border/80 bg-background/95 flex items-center justify-center p-1 shadow-2xs transition-all ${logoContainerClasses[size]}`}
          data-testid="organization-logo-container"
        >
          <img
            src={activeLogo}
            alt={`${organizationName} logo`}
            onError={() => setFailedLogoUrl(activeLogo)}
            className="h-full w-auto max-w-full object-contain"
          />
        </div>
      );
    }

    return (
      <div
        className={`shrink-0 rounded-md bg-muted/60 flex items-center justify-center text-muted-foreground border border-border/50 shadow-2xs ${fallbackSquareSizes[size]}`}
        aria-hidden="true"
        data-testid="organization-fallback-icon"
      >
        <Building2 className={iconSizeClasses[size]} />
      </div>
    );
  };

  return (
    <div className={`flex items-center gap-2.5 min-w-0 ${className}`}>
      {renderLogo()}
      {showName && (
        <span
          className={`truncate font-medium text-foreground ${nameClassName}`}
          title={organizationName}
        >
          {organizationName}
        </span>
      )}
    </div>
  );
}
