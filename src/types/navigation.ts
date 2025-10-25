/**
 * Navigation chain discovery type definitions
 *
 * Types for representing multi-level navigation flows through component hierarchies.
 * Supports both direct navigation (page-to-page) and indirect navigation through
 * intermediate UI components like sidebars, navigation items, and other enablers.
 */

import type { ComponentMetadata } from './atomic.js';

/**
 * Visual style for navigation lines in Mermaid diagrams
 */
export type NavigationLineStyle = 'solid' | 'dashed' | 'dotted';

/**
 * Type of relationship between components in a navigation chain
 */
export type NavigationRelationType = 'uses' | 'contains' | 'navigatesTo' | 'enables';

/**
 * A single step in a navigation chain showing the relationship between components
 */
export interface NavigationStep {
  /** Component ID at this step */
  readonly componentId: string;

  /** Component metadata if available */
  readonly component?: ComponentMetadata;

  /** Type of relationship to the next component in the chain */
  readonly relationship: NavigationRelationType;

  /** Whether this component enables navigation (vs just composition) */
  readonly enablesNavigation: boolean;

  /** Depth in the navigation chain (0-based) */
  readonly depth: number;
}

/**
 * Complete navigation chain from source to target through intermediate components
 */
export interface NavigationChain {
  /** Source component/page ID */
  readonly source: string;

  /** Target component/page ID */
  readonly target: string;

  /** Ordered list of steps in the navigation chain */
  readonly path: readonly NavigationStep[];

  /** Whether this is indirect navigation through intermediate components */
  readonly isIndirect: boolean;

  /** Total depth of the navigation chain */
  readonly depth: number;

  /** Whether this chain contains circular references */
  readonly isCircular: boolean;

  /** Unique identifier for this chain */
  readonly chainId: string;
}

/**
 * Information about a component that enables navigation to a target
 */
export interface NavigationEnablerInfo {
  /** Component that enables the navigation */
  readonly component: ComponentMetadata;

  /** Type of enablement (direct link vs indirect through composition) */
  readonly enablerType: 'direct' | 'indirect' | 'composition';

  /** Depth of this enabler in the navigation chain */
  readonly chainDepth: number;

  /** Visual style to use for this navigation in diagrams */
  readonly visualStyle: NavigationLineStyle;

  /** Full navigation chain if this is indirect navigation */
  readonly navigationChain?: NavigationChain;
}

/**
 * Result of navigation chain discovery for a component
 */
export interface NavigationDiscoveryResult {
  /** Component ID that was analyzed */
  readonly componentId: string;

  /** All navigation chains discovered from this component */
  readonly chains: readonly NavigationChain[];

  /** Components that enable navigation from this component */
  readonly enablers: readonly NavigationEnablerInfo[];

  /** Whether discovery was completed successfully */
  readonly isComplete: boolean;

  /** Any errors encountered during discovery */
  readonly errors: readonly string[];

  /** Performance metrics for the discovery operation */
  readonly metrics: {
    readonly discoveryTimeMs: number;
    readonly componentsAnalyzed: number;
    readonly maxDepthReached: number;
  };
}

/**
 * Configuration options for navigation chain discovery
 */
export interface NavigationChainDiscoveryOptions {
  /** Maximum depth to traverse (default: 3) */
  readonly maxDepth?: number;

  /** Whether to include circular chains (default: false) */
  readonly includeCircular?: boolean;

  /** Component types to consider as navigation enablers */
  readonly enablerTypes?: readonly string[];

  /** Whether to cache discovery results (default: true) */
  readonly enableCaching?: boolean;

  /** Timeout for discovery operation in milliseconds (default: 5000) */
  readonly timeoutMs?: number;
}

/**
 * Type guard to check if a value is a valid NavigationChain
 */
export function isNavigationChain(value: unknown): value is NavigationChain {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const obj = value as Record<string, unknown>;

  return (
    typeof obj.source === 'string' &&
    typeof obj.target === 'string' &&
    Array.isArray(obj.path) &&
    typeof obj.isIndirect === 'boolean' &&
    typeof obj.depth === 'number' &&
    typeof obj.isCircular === 'boolean' &&
    typeof obj.chainId === 'string'
  );
}

/**
 * Type guard to check if a value is a valid NavigationStep
 */
export function isNavigationStep(value: unknown): value is NavigationStep {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const obj = value as Record<string, unknown>;

  return (
    typeof obj.componentId === 'string' &&
    typeof obj.relationship === 'string' &&
    typeof obj.enablesNavigation === 'boolean' &&
    typeof obj.depth === 'number'
  );
}