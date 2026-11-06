/**
 * Human-readable formatters for identifiers, resources, and technical references.
 *
 * Replaces raw internal UUIDs in UI elements with human-friendly representations
 * (e.g. Ref #ABC12345, meaningful entity names) while preserving full technical
 * identifiers for backend calls, copy-to-clipboard, and hover inspection.
 */

/**
 * Checks if a string is a standard UUID.
 */
export function isUuid(value: string | null | undefined): boolean {
  if (!value || typeof value !== 'string') return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

/**
 * Format a technical identifier (UUID or database ID) into a clean, human-readable reference.
 * Example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' -> 'Ref #A1B2C3D4'
 */
export function formatHumanId(id: string | null | undefined, prefix = 'Ref'): string {
  if (!id) return '—';
  if (isUuid(id)) {
    return `${prefix} #${id.slice(0, 8).toUpperCase()}`;
  }
  if (id.length > 16) {
    return `${prefix} #${id.slice(0, 8).toUpperCase()}`;
  }
  return id;
}

/**
 * Formats a resource reference with meaningful name or human-readable identifier.
 */
export function formatResourceReference(
  resourceType: string,
  resourceId: string,
  metadata?: Record<string, unknown> | null
): { title: string; subtitle: string; fullId: string } {
  const fullId = resourceId || '';
  let title = '';

  if (metadata) {
    if (typeof metadata.incident_number === 'string') {
      title = metadata.incident_number;
    } else if (typeof metadata.title === 'string') {
      title = metadata.title;
    } else if (typeof metadata.name === 'string') {
      title = metadata.name;
    } else if (typeof metadata.email === 'string') {
      title = metadata.email;
    }
  }

  const cleanType = resourceType
    .split(/[_-]/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

  if (!title) {
    title = `${cleanType} ${formatHumanId(fullId)}`;
  }

  return {
    title,
    subtitle: cleanType,
    fullId,
  };
}

