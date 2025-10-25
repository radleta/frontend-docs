/**
 * Type definitions for the frontend-docs tool
 *
 * This module exports all type definitions used throughout the application,
 * including both the legacy module types and the new Atomic Design types.
 */

// Legacy module types (backward compatibility)
export type { ModuleType, ModuleInfo, ImportInfo, RouteInfo, NavigationInfo } from '../discovery/moduleTypes';

// Atomic Design types (new system)
export type { AtomicModuleType, ComponentMetadata } from './atomic';
export { isAtomicModuleType, isComponentMetadata } from './atomic';

// Navigation chain discovery types
export type {
  NavigationLineStyle,
  NavigationRelationType,
  NavigationStep,
  NavigationChain,
  NavigationEnablerInfo,
  NavigationDiscoveryResult,
  NavigationChainDiscoveryOptions
} from './navigation';
export { isNavigationChain, isNavigationStep } from './navigation';