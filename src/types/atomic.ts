/**
 * Atomic Design TypeScript type definitions
 *
 * Based on Brad Frost's Atomic Design methodology:
 * - Atom: Basic building blocks (buttons, inputs, labels)
 * - Molecule: Simple combinations of atoms (search form, navigation item)
 * - Organism: Complex UI components (header, footer, product grid)
 * - Template: Page-level layouts without real content
 * - Page: Template with real representative content
 */

/**
 * Atomic Design module type classification
 */
export type AtomicModuleType = 'Atom' | 'Molecule' | 'Organism' | 'Template' | 'Page';

/**
 * Component metadata interface for Atomic Design system
 *
 * This interface defines the structure for component metadata files
 * that track component relationships and atomic design classification.
 */
export interface ComponentMetadata {
  /** User-defined kebab-case identifier */
  id: string;

  /** Component name */
  name: string;

  /** Manually set atomic design classification */
  moduleType: AtomicModuleType;

  /** Current file location */
  filePath: string;

  /** Human-readable description of component purpose */
  purpose?: string;

  /** Business domain this component belongs to */
  domain?: string;

  /** Component relationship information */
  relationships?: {
    /** Component IDs this component uses (manually maintained) */
    uses?: string[];
    // Note: usedBy is derived at runtime, not stored
  };

  /** Navigation flow information for pages */
  navigation?: {
    /** Page IDs this page navigates to (manually maintained) */
    linksTo?: string[];
    // Note: linkedFrom is derived at runtime, not stored
  };

  /** Key behaviors and constraints for this component */
  businessRules?: string[];

  /** Additional metadata about the component */
  metadata?: {
    /** Component stability level */
    stability?: 'stable' | 'experimental' | 'deprecated';
  };

  /** Component status for distinguishing current vs planned components */
  status?: 'current' | 'planned';

  /** Delta tracking for planned modifications */
  deltaType?: 'addition' | 'modification';
}

/**
 * Type guard to check if a value is a valid AtomicModuleType
 */
export function isAtomicModuleType(value: unknown): value is AtomicModuleType {
  return typeof value === 'string' &&
         ['Atom', 'Molecule', 'Organism', 'Template', 'Page'].includes(value);
}

/**
 * Type guard to check if an object has the shape of ComponentMetadata
 */
export function isComponentMetadata(value: unknown): value is ComponentMetadata {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const obj = value as Record<string, unknown>;

  return (
    typeof obj.id === 'string' &&
    typeof obj.name === 'string' &&
    isAtomicModuleType(obj.moduleType) &&
    typeof obj.filePath === 'string'
  );
}