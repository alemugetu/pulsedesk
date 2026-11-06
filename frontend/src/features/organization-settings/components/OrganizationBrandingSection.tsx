/**
 * OrganizationBrandingSection Component.
 *
 * Professional branding management section in Organization Settings:
 * - Displays current company logo with dynamic aspect-ratio adaptation
 * - Detects image dimensions and displays aspect ratio badge
 * - Live preview showing how the logo appears next to the company name in the app header
 * - Supports instant file preview before saving
 * - Enforces file type and 2MB size limit validation
 * - Supports removal with an accessible confirmation dialog
 * - RBAC permission gated (requires settings.manage)
 */

import { useState, useRef, type ChangeEvent } from 'react';
import {
  Upload,
  Trash2,
  Image as ImageIcon,
  CheckCircle,
  AlertCircle,
  Loader2,
  Maximize2,
  Eye,
} from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../../components/ui/Card';
import { useOrganizationBranding } from '../../organizations/hooks/useOrganizationBranding';
import { validateLogoFile, readFileAsDataUrl } from '../../organizations/services/brandingService';
import { ACCEPTED_LOGO_EXTENSIONS } from '../../organizations/types/branding.types';
import { OrganizationBrand } from '../../organizations/components/OrganizationBrand';

interface OrganizationBrandingSectionProps {
  organizationId?: string;
  organizationName?: string;
  canManage: boolean;
  className?: string;
}

interface ImageDimensions {
  width: number;
  height: number;
  aspectRatio: string;
}

export function OrganizationBrandingSection({
  organizationId,
  organizationName = 'Organization',
  canManage,
  className = '',
}: OrganizationBrandingSectionProps) {
  const {
    logoUrl: currentLogoUrl,
    saveLogoAsync,
    removeLogoAsync,
    isSaving,
  } = useOrganizationBranding(organizationId);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Staged logo for preview before saving
  const [stagedFile, setStagedFile] = useState<File | null>(null);
  const [stagedPreviewUrl, setStagedPreviewUrl] = useState<string | null>(null);
  const [stagedDimensions, setStagedDimensions] = useState<ImageDimensions | null>(null);
  const [currentDimensions, setCurrentDimensions] = useState<ImageDimensions | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Confirm delete dialog state
  const [isConfirmRemoveOpen, setIsConfirmRemoveOpen] = useState(false);

  const calculateDimensions = (img: HTMLImageElement): ImageDimensions => {
    const width = img.naturalWidth;
    const height = img.naturalHeight;
    const ratio = width / Math.max(1, height);
    let label = 'Custom';
    if (Math.abs(ratio - 1) < 0.15) {
      label = 'Square (1:1)';
    } else if (ratio >= 2.5) {
      label = `Ultra-wide (${ratio.toFixed(1)}:1)`;
    } else if (ratio >= 1.5) {
      label = `Landscape (${ratio.toFixed(1)}:1)`;
    } else if (ratio < 0.9) {
      label = `Portrait (${ratio.toFixed(1)}:1)`;
    } else {
      label = `${ratio.toFixed(1)}:1`;
    }

    return {
      width,
      height,
      aspectRatio: `${label} • ${width}×${height}px`,
    };
  };

  const getDynamicContainerClasses = (dims: ImageDimensions | null) => {
    if (!dims) return 'min-h-[170px] p-4';
    const ratio = dims.width / Math.max(1, dims.height);
    if (ratio >= 2.2) {
      return 'min-h-[140px] p-4'; // wide banner
    } else if (ratio < 0.9) {
      return 'min-h-[210px] p-4'; // portrait
    }
    return 'min-h-[180px] p-4';
  };

  const processSelectedFile = async (file: File) => {
    setValidationError(null);
    setFeedbackMessage(null);

    const error = validateLogoFile(file);
    if (error) {
      setValidationError(error);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      setStagedFile(file);
      setStagedPreviewUrl(dataUrl);

      // Measure image dimensions
      const img = new Image();
      img.onload = () => {
        setStagedDimensions(calculateDimensions(img));
      };
      img.src = dataUrl;
    } catch {
      setValidationError('Could not read image file preview.');
    }
  };

  const handleFileSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    await processSelectedFile(files[0]);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (canManage && !isSaving) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (!canManage || isSaving) return;

    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      await processSelectedFile(files[0]);
    }
  };

  const handleCancelStaged = () => {
    setStagedFile(null);
    setStagedPreviewUrl(null);
    setStagedDimensions(null);
    setValidationError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSaveStaged = async () => {
    if (!stagedFile || isSaving) return;
    setValidationError(null);
    setFeedbackMessage(null);

    try {
      await saveLogoAsync(stagedFile);
      setStagedFile(null);
      setStagedPreviewUrl(null);
      setStagedDimensions(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setFeedbackMessage({
        type: 'success',
        text: 'Company logo uploaded and saved successfully.',
      });
    } catch (err: unknown) {
      setFeedbackMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save logo.',
      });
    }
  };

  const handleConfirmRemove = async () => {
    setIsConfirmRemoveOpen(false);
    setFeedbackMessage(null);
    setCurrentDimensions(null);

    try {
      await removeLogoAsync();
      setFeedbackMessage({
        type: 'success',
        text: 'Company logo removed successfully.',
      });
    } catch (err: unknown) {
      setFeedbackMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to remove logo.',
      });
    }
  };

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="text-xl font-semibold text-foreground flex items-center gap-2">
          <ImageIcon className="h-5 w-5 text-primary" aria-hidden="true" />
          <span>Company Branding</span>
        </CardTitle>
        <CardDescription className="text-sm text-muted-foreground">
          Configure your company logo. The logo always displays to the left of {organizationName} across
          the sidebar, top navigation bar, organization switcher, and operational headers.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Permission Notice */}
        {!canManage && (
          <div className="rounded-md border border-amber-500/20 bg-amber-500/10 p-3 text-xs text-amber-600 dark:text-amber-400">
            You have read-only access. Only organization owners and administrators with settings management permission can modify branding.
          </div>
        )}

        {/* Feedback Alert */}
        {feedbackMessage && (
          <div
            role="status"
            aria-live="polite"
            className={`flex items-center gap-2 p-3 text-sm rounded-md border animate-in fade-in slide-in-from-top-1 ${
              feedbackMessage.type === 'success'
                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20'
                : 'bg-destructive/10 text-destructive border-destructive/20'
            }`}
          >
            {feedbackMessage.type === 'success' ? (
              <CheckCircle className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle className="h-4 w-4 text-destructive shrink-0" aria-hidden="true" />
            )}
            <span>{feedbackMessage.text}</span>
          </div>
        )}

        {/* Validation Error Alert */}
        {validationError && (
          <div
            role="alert"
            className="flex items-center gap-2 p-3 text-sm rounded-md border bg-destructive/10 text-destructive border-destructive/20"
          >
            <AlertCircle className="h-4 w-4 text-destructive shrink-0" aria-hidden="true" />
            <span>{validationError}</span>
          </div>
        )}

        {/* Main Logo Container Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
          {/* Current Logo Display */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-medium text-foreground">Current Company Logo</h4>
              {currentDimensions && (
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-muted text-muted-foreground border border-border/60">
                  {currentDimensions.aspectRatio}
                </span>
              )}
            </div>

            <div
              className={`rounded-lg border border-border bg-muted/20 flex flex-col items-center justify-center relative overflow-hidden transition-all shadow-inner ${getDynamicContainerClasses(currentDimensions)}`}
            >
              {currentLogoUrl ? (
                <div className="w-full flex flex-col items-center justify-center py-2">
                  <img
                    src={currentLogoUrl}
                    alt={`${organizationName} company logo`}
                    onLoad={(e) => setCurrentDimensions(calculateDimensions(e.currentTarget))}
                    className="max-h-44 max-w-full w-auto object-contain transition-all drop-shadow-xs"
                  />
                </div>
              ) : (
                <div className="text-center space-y-2 py-6">
                  <ImageIcon className="h-10 w-10 text-muted-foreground/50 mx-auto" aria-hidden="true" />
                  <p className="text-xs text-muted-foreground font-medium">
                    No custom logo configured. Default building icon is displayed across the app.
                  </p>
                </div>
              )}
            </div>

            {currentLogoUrl && canManage && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsConfirmRemoveOpen(true)}
                disabled={isSaving}
                className="gap-1.5 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive border-destructive/20"
                aria-label="Remove current company logo"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Remove Logo</span>
              </Button>
            )}
          </div>

          {/* Upload & Staged Preview */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-medium text-foreground">Upload New Logo</h4>
              {stagedDimensions && (
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-primary/10 text-primary border border-primary/20">
                  {stagedDimensions.aspectRatio}
                </span>
              )}
            </div>

            {stagedPreviewUrl ? (
              <div className="space-y-3">
                <div
                  className={`rounded-lg border-2 border-dashed border-primary/50 bg-primary/5 flex flex-col items-center justify-center transition-all shadow-inner ${getDynamicContainerClasses(stagedDimensions)}`}
                >
                  <img
                    src={stagedPreviewUrl}
                    alt="New company logo preview"
                    className="max-h-44 max-w-full w-auto object-contain transition-all drop-shadow-xs"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    onClick={handleSaveStaged}
                    disabled={isSaving}
                    className="gap-1.5 text-xs"
                    aria-label="Save staged company logo"
                  >
                    {isSaving ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        <span>Saving Logo...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Save Changes</span>
                      </>
                    )}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleCancelStaged}
                    disabled={isSaving}
                    className="text-xs"
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={ACCEPTED_LOGO_EXTENSIONS.join(',')}
                  onChange={handleFileSelect}
                  disabled={!canManage || isSaving}
                  className="sr-only"
                  id="organization-logo-file-input"
                  aria-label="Select company logo file"
                />

                <label
                  htmlFor="organization-logo-file-input"
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  className={`flex flex-col items-center justify-center gap-3 p-8 rounded-lg border-2 border-dashed transition-all cursor-pointer min-h-[170px] ${
                    isDragging
                      ? 'border-primary bg-primary/10 scale-[1.01]'
                      : canManage && !isSaving
                      ? 'border-border/80 bg-muted/10 hover:bg-muted/30 hover:border-primary/50 text-foreground'
                      : 'border-border/40 bg-muted/10 text-muted-foreground cursor-not-allowed opacity-60'
                  }`}
                >
                  <div className="p-3 rounded-full bg-primary/10 text-primary">
                    <Upload className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <div className="text-center space-y-1">
                    <span className="text-sm font-semibold text-primary hover:underline">
                      {isDragging ? 'Drop logo image here' : 'Choose New Logo'}
                    </span>
                    <p className="text-xs text-muted-foreground">
                      Click to browse or drag and drop an image file
                    </p>
                  </div>
                </label>

                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  Supported formats: <strong>PNG, JPG, SVG, WebP</strong>. Maximum file size: <strong>2 MB</strong>. The layout dynamically adapts to horizontal, square, or custom aspect ratio brand marks.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Live Brand Integration Preview */}
        <div className="mt-4 pt-4 border-t border-border/80">
          <div className="flex items-center gap-2 mb-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            <Eye className="w-3.5 h-3.5 text-primary" />
            <span>Live Brand Preview (Logo Positioned on Left)</span>
          </div>
          <div className="p-4 rounded-lg border border-border/80 bg-card/80 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-3 rounded-md bg-muted/30 border border-border/60">
                <span className="text-[11px] font-mono text-muted-foreground block mb-2">Navbar Header View:</span>
                <OrganizationBrand
                  organizationId={organizationId}
                  organizationName={organizationName}
                  logoUrl={stagedPreviewUrl !== null ? stagedPreviewUrl : currentLogoUrl}
                  size="sm"
                  nameClassName="text-sm font-semibold text-foreground"
                />
              </div>
              <div className="p-3 rounded-md bg-muted/30 border border-border/60">
                <span className="text-[11px] font-mono text-muted-foreground block mb-2">Sidebar / Card View:</span>
                <OrganizationBrand
                  organizationId={organizationId}
                  organizationName={organizationName}
                  logoUrl={stagedPreviewUrl !== null ? stagedPreviewUrl : currentLogoUrl}
                  size="md"
                  nameClassName="text-sm font-semibold text-foreground"
                />
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground pt-1">
              <Maximize2 className="w-3.5 h-3.5 text-primary shrink-0" />
              <span>Aspect ratio and proportions are dynamically preserved with logo positioned on the left</span>
            </div>
          </div>
        </div>

        {/* Accessible Remove Confirmation Dialog */}
        {isConfirmRemoveOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm p-4 animate-in fade-in duration-200"
            role="alertdialog"
            aria-labelledby="confirm-remove-title"
            aria-describedby="confirm-remove-desc"
          >
            <div className="w-full max-w-md rounded-lg border border-border bg-card p-6 shadow-xl space-y-4">
              <h3 id="confirm-remove-title" className="text-lg font-semibold text-foreground">
                Remove Company Logo
              </h3>
              <p id="confirm-remove-desc" className="text-sm text-muted-foreground">
                Are you sure you want to remove the company logo for {organizationName}? The default building icon will be displayed across the application instead.
              </p>
              <div className="flex justify-end gap-3 pt-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsConfirmRemoveOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={handleConfirmRemove}
                  className="gap-1.5"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Confirm Remove</span>
                </Button>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
