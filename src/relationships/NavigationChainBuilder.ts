/**
 * Navigation Chain Builder
 *
 * Discovers multi-level navigation chains through component hierarchies.
 * Traverses relationships to find indirect navigation paths like:
 * Page → uses Sidebar → contains NavItem → navigatesTo TargetPage
 */

import type { ComponentMetadata } from '../types/atomic.js';
import type {
  NavigationChain,
  NavigationStep,
  NavigationEnablerInfo,
  NavigationDiscoveryResult,
  NavigationChainDiscoveryOptions,
  NavigationLineStyle
} from '../types/navigation.js';
import { getLogger, Logger } from '../utils/logger.js';

/**
 * Default configuration for navigation chain discovery
 */
const DEFAULT_OPTIONS: Required<NavigationChainDiscoveryOptions> = {
  maxDepth: 3,
  includeCircular: false,
  enablerTypes: ['nav', 'sidebar', 'menu', 'button', 'link', 'item'],
  enableCaching: true,
  timeoutMs: 5000
};

/**
 * Builds navigation chains through component hierarchies to discover
 * indirect navigation paths that aren't captured by direct page-to-page links.
 */
export class NavigationChainBuilder {
  private readonly logger: Logger;
  private readonly chainCache = new Map<string, NavigationDiscoveryResult>();
  private readonly visited = new Set<string>();

  constructor(logger?: Logger) {
    this.logger = logger || getLogger();
  }

  /**
   * Discovers all navigation chains from a source component to target pages.
   * Uses recursive traversal to find multi-level navigation paths.
   */
  async discoverNavigationChains(
    sourceComponent: ComponentMetadata,
    componentMap: Map<string, ComponentMetadata>,
    options: NavigationChainDiscoveryOptions = {}
  ): Promise<NavigationDiscoveryResult> {
    const startTime = Date.now();
    const config = { ...DEFAULT_OPTIONS, ...options };

    this.logger.debug(`Starting navigation chain discovery for component '${sourceComponent.id}'`);

    // Check cache first if enabled
    const cacheKey = this.createCacheKey(sourceComponent.id, config);
    if (config.enableCaching && this.chainCache.has(cacheKey)) {
      const cached = this.chainCache.get(cacheKey)!;
      this.logger.debug(`Using cached navigation chains for '${sourceComponent.id}'`);
      return cached;
    }

    // Initialize discovery state
    this.visited.clear();
    const chains: NavigationChain[] = [];
    const enablers: NavigationEnablerInfo[] = [];
    const errors: string[] = [];

    try {
      // Discover chains with timeout protection
      const discoveryPromise = this.performDiscovery(
        sourceComponent,
        componentMap,
        chains,
        enablers,
        errors,
        config
      );

      await this.withTimeout(discoveryPromise, config.timeoutMs);

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown discovery error';
      errors.push(`Discovery failed for '${sourceComponent.id}': ${errorMessage}`);
      this.logger.warn(`Navigation chain discovery failed: ${errorMessage}`);
    }

    // Ensure enablers are properly populated from chains
    this.populateEnablersFromChains(chains, enablers);

    const result: NavigationDiscoveryResult = {
      componentId: sourceComponent.id,
      chains: Object.freeze(chains),
      enablers: Object.freeze(enablers),
      isComplete: errors.length === 0,
      errors: Object.freeze(errors),
      metrics: {
        discoveryTimeMs: Date.now() - startTime,
        componentsAnalyzed: this.visited.size,
        maxDepthReached: Math.max(...chains.map(c => c.depth), 0)
      }
    };

    // Cache result if enabled
    if (config.enableCaching) {
      this.chainCache.set(cacheKey, result);
    }

    this.logger.debug(
      `Completed navigation chain discovery for '${sourceComponent.id}': ` +
      `${chains.length} chains, ${enablers.length} enablers, ${errors.length} errors`
    );

    return result;
  }

  /**
   * Finds all navigation chains from source to a specific target component.
   */
  async findNavigationPaths(
    sourceComponent: ComponentMetadata,
    targetId: string,
    componentMap: Map<string, ComponentMetadata>,
    options: NavigationChainDiscoveryOptions = {}
  ): Promise<NavigationChain[]> {
    const result = await this.discoverNavigationChains(sourceComponent, componentMap, options);
    return result.chains.filter(chain => chain.target === targetId);
  }

  /**
   * Core discovery algorithm that recursively traverses component relationships
   */
  private async performDiscovery(
    sourceComponent: ComponentMetadata,
    componentMap: Map<string, ComponentMetadata>,
    chains: NavigationChain[],
    enablers: NavigationEnablerInfo[],
    errors: string[],
    config: Required<NavigationChainDiscoveryOptions>
  ): Promise<void> {
    // Start traversal from the source component
    await this.traverseComponent(
      sourceComponent.id,
      sourceComponent.id,
      [],
      componentMap,
      chains,
      enablers,
      errors,
      config,
      new Set<string>() // Path tracking for circular detection
    );
  }

  /**
   * Populates enablers from discovered chains
   */
  private populateEnablersFromChains(chains: NavigationChain[], enablers: NavigationEnablerInfo[]): void {
    for (const chain of chains) {
      // Find all components in the chain that enable navigation
      const navigationSteps = chain.path.filter(step => step.enablesNavigation);

      for (const step of navigationSteps) {
        if (step.component) {
          const enabler: NavigationEnablerInfo = {
            component: step.component,
            enablerType: chain.isIndirect ? 'indirect' : 'direct',
            chainDepth: step.depth,
            visualStyle: chain.isIndirect ? 'dashed' : 'solid',
            navigationChain: chain
          };
          enablers.push(enabler);
        }
      }
    }
  }

  /**
   * Recursively traverses a component and its relationships to find navigation chains
   */
  private async traverseComponent(
    currentId: string,
    sourceId: string,
    currentPath: NavigationStep[],
    componentMap: Map<string, ComponentMetadata>,
    chains: NavigationChain[],
    enablers: NavigationEnablerInfo[],
    errors: string[],
    config: Required<NavigationChainDiscoveryOptions>,
    pathSet: Set<string>
  ): Promise<void> {
    // Check depth limit
    if (currentPath.length >= config.maxDepth) {
      return;
    }

    // Check for circular references
    if (pathSet.has(currentId)) {
      if (config.includeCircular) {
        // Create circular chain
        const circularChain = this.createNavigationChain(
          sourceId,
          currentId,
          currentPath,
          true
        );
        chains.push(circularChain);
      }
      return;
    }

    // Mark as visited and add to path
    this.visited.add(currentId);
    const newPathSet = new Set(pathSet);
    newPathSet.add(currentId);

    const currentComponent = componentMap.get(currentId);
    if (!currentComponent) {
      errors.push(`Component '${currentId}' not found in component map`);
      return;
    }

    // Check for direct navigation from current component
    const navigationTargets = currentComponent.navigation?.linksTo || [];
    for (const targetId of navigationTargets) {
      // Create navigation step for this direct navigation
      const navStep: NavigationStep = {
        componentId: currentId,
        component: currentComponent,
        relationship: 'navigatesTo',
        enablesNavigation: true,
        depth: currentPath.length
      };

      const fullPath = [...currentPath, navStep];
      const chain = this.createNavigationChain(sourceId, targetId, fullPath, false);
      chains.push(chain);
    }

    // Traverse components used by current component
    const usedComponents = currentComponent.relationships?.uses || [];
    for (const usedId of usedComponents) {
      const usedComponent = componentMap.get(usedId);
      if (!usedComponent) {
        errors.push(`Used component '${usedId}' not found in component map`);
        continue;
      }

      // Determine if this component enables navigation
      const enablesNavigation = this.isNavigationEnabler(usedComponent, config.enablerTypes);

      // Create step for this relationship
      const step: NavigationStep = {
        componentId: currentId,
        component: currentComponent,
        relationship: 'uses',
        enablesNavigation,
        depth: currentPath.length
      };

      const newPath = [...currentPath, step];

      // Continue traversal
      await this.traverseComponent(
        usedId,
        sourceId,
        newPath,
        componentMap,
        chains,
        enablers,
        errors,
        config,
        newPathSet
      );
    }
  }

  /**
   * Creates a navigation chain object from a path
   */
  private createNavigationChain(
    sourceId: string,
    targetId: string,
    path: NavigationStep[],
    isCircular: boolean
  ): NavigationChain {
    return {
      source: sourceId,
      target: targetId,
      path: Object.freeze(path),
      isIndirect: path.length > 1,
      depth: path.length,
      isCircular,
      chainId: `${sourceId}->${targetId}:${path.map(p => p.componentId).join('->')}`
    };
  }

  /**
   * Creates navigation enabler information
   */
  private createNavigationEnablerInfo(
    component: ComponentMetadata,
    enablerType: 'direct' | 'indirect' | 'composition',
    chainDepth: number,
    navigationChain?: NavigationChain
  ): NavigationEnablerInfo {
    const visualStyle: NavigationLineStyle = enablerType === 'direct' ? 'solid' : 'dashed';

    return {
      component,
      enablerType,
      chainDepth,
      visualStyle,
      navigationChain
    };
  }

  /**
   * Determines if a component is likely a navigation enabler based on naming patterns
   */
  private isNavigationEnabler(
    component: ComponentMetadata,
    enablerTypes: readonly string[]
  ): boolean {
    const componentName = component.name.toLowerCase();
    const componentId = component.id.toLowerCase();

    return enablerTypes.some(type =>
      componentName.includes(type) || componentId.includes(type)
    );
  }

  /**
   * Creates a cache key for discovery results
   */
  private createCacheKey(componentId: string, config: Required<NavigationChainDiscoveryOptions>): string {
    return `${componentId}:${config.maxDepth}:${config.includeCircular}:${config.enablerTypes.join(',')}`;
  }

  /**
   * Executes a promise with a timeout
   */
  private async withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error(`Operation timed out after ${timeoutMs}ms`)), timeoutMs);
    });

    return Promise.race([promise, timeoutPromise]);
  }

  /**
   * Clears the navigation chain cache
   */
  clearCache(): void {
    this.chainCache.clear();
    this.logger.debug('Navigation chain cache cleared');
  }

  /**
   * Gets cache statistics
   */
  getCacheStats(): { size: number; keys: string[] } {
    return {
      size: this.chainCache.size,
      keys: Array.from(this.chainCache.keys())
    };
  }
}