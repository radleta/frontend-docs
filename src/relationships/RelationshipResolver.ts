import { ComponentMetadata } from '../types/atomic.js';
import { MetadataManager } from '../metadata/MetadataManager.js';
import { FileSystemUtils } from '../utils/fileSystem.js';
import { getLogger, Logger } from '../utils/logger.js';
import { CircularDependency } from '../discovery/dependencies.js';
import { NavigationChainBuilder } from './NavigationChainBuilder.js';
import type {
  NavigationEnablerInfo,
  NavigationDiscoveryResult,
  NavigationChainDiscoveryOptions
} from '../types/navigation.js';
import path from 'path';

/**
 * Resolves component relationships and derives reverse relationships at runtime.
 * Builds component lookup maps from metadata and provides relationship resolution methods.
 */
export class RelationshipResolver {
  private readonly metadataManager: MetadataManager;
  private readonly metadataBaseDir: string;
  private readonly logger: Logger;
  private readonly navigationChainBuilder: NavigationChainBuilder;
  private componentMap: Map<string, ComponentMetadata> | null = null;

  constructor(metadataBaseDir: string = 'src-metadata', logger?: Logger) {
    this.metadataBaseDir = metadataBaseDir;
    this.metadataManager = new MetadataManager(metadataBaseDir);
    this.logger = logger || getLogger();
    this.navigationChainBuilder = new NavigationChainBuilder(this.logger);
  }

  /**
   * Builds component lookup map from metadata files.
   * Loads from current directory only for performance.
   * Results are cached for subsequent calls.
   */
  async buildComponentMap(): Promise<Map<string, ComponentMetadata>> {
    if (this.componentMap) {
      return this.componentMap;
    }

    this.componentMap = new Map<string, ComponentMetadata>();

    // Load from current directory
    await this.loadMetadataFromDirectory('current', this.componentMap);

    this.logger.debug(`Loaded ${this.componentMap.size} components into relationship map`);
    return this.componentMap;
  }

  /**
   * Resolves which components use the specified component.
   * Derives reverse relationships from 'uses' declarations.
   */
  async resolveUsedBy(componentId: string): Promise<string[]> {
    const componentMap = await this.buildComponentMap();
    const usedBy: string[] = [];

    for (const [, metadata] of componentMap) {
      const uses = metadata.relationships?.uses || [];
      if (uses.includes(componentId)) {
        usedBy.push(metadata.id);
      }
    }

    this.logger.debug(`Component '${componentId}' is used by ${usedBy.length} components: [${usedBy.join(', ')}]`);
    return usedBy;
  }

  /**
   * Resolves which components link from the specified component.
   * Derives reverse relationships from 'linksTo' declarations.
   */
  async resolveLinkedFrom(componentId: string): Promise<string[]> {
    const componentMap = await this.buildComponentMap();
    const linkedFrom: string[] = [];

    for (const [, metadata] of componentMap) {
      const linksTo = metadata.navigation?.linksTo || [];
      if (linksTo.includes(componentId)) {
        linkedFrom.push(metadata.id);
      }
    }

    this.logger.debug(`Component '${componentId}' is linked from ${linkedFrom.length} components: [${linkedFrom.join(', ')}]`);
    return linkedFrom;
  }

  /**
   * Detects circular dependencies in both 'uses' and 'linksTo' relationships.
   * Returns array of circular dependency cycles found.
   */
  async detectCircularDependencies(): Promise<CircularDependency[]> {
    const componentMap = await this.buildComponentMap();
    const cycles: CircularDependency[] = [];

    // Check for circular dependencies in 'uses' relationships
    const usesCycles = this.detectCircularDependenciesInRelation(componentMap, 'uses');
    cycles.push(...usesCycles);

    // Check for circular dependencies in 'linksTo' relationships
    const linksCycles = this.detectCircularDependenciesInRelation(componentMap, 'linksTo');
    cycles.push(...linksCycles);

    this.logger.debug(`Found ${cycles.length} circular dependencies across both relationship types`);
    return cycles;
  }

  /**
   * Detects circular dependencies for a specific relationship type.
   */
  private detectCircularDependenciesInRelation(
    componentMap: Map<string, ComponentMetadata>,
    relationType: 'uses' | 'linksTo'
  ): CircularDependency[] {
    const visited = new Set<string>();
    const recursionStack = new Set<string>();
    const cycles: CircularDependency[] = [];

    const dfs = (componentId: string, path: string[]): void => {
      if (recursionStack.has(componentId)) {
        // Found a cycle
        const cycleStart = path.indexOf(componentId);
        const cycle = [...path.slice(cycleStart), componentId];
        cycles.push({
          cycle,
          severity: 'warning', // Component relationships are typically warnings, not errors
        });
        return;
      }

      if (visited.has(componentId)) {
        return;
      }

      visited.add(componentId);
      recursionStack.add(componentId);

      // Get dependencies based on relationship type
      const dependencies = this.getDependenciesForRelationType(componentMap, componentId, relationType);

      for (const dep of dependencies) {
        // Only traverse if the referenced component exists (graceful handling)
        if (componentMap.has(dep)) {
          dfs(dep, [...path, componentId]);
        } else {
          this.logger.warn(`Component '${componentId}' references missing component '${dep}' in ${relationType}`);
        }
      }

      recursionStack.delete(componentId);
    };

    // Check all components
    for (const [componentId] of componentMap) {
      if (!visited.has(componentId)) {
        dfs(componentId, []);
      }
    }

    return cycles;
  }

  /**
   * Gets dependencies for a component based on relationship type.
   */
  private getDependenciesForRelationType(
    componentMap: Map<string, ComponentMetadata>,
    componentId: string,
    relationType: 'uses' | 'linksTo'
  ): string[] {
    const componentData = componentMap.get(componentId);
    if (!componentData) {
      return [];
    }

    if (relationType === 'uses') {
      return componentData.relationships?.uses || [];
    } else {
      return componentData.navigation?.linksTo || [];
    }
  }

  /**
   * Loads metadata from a specific subdirectory (current or planned).
   * Follows patterns from IdValidator.loadMetadataFromDirectory().
   */
  private async loadMetadataFromDirectory(
    subdirectory: 'current' | 'planned',
    componentMap: Map<string, ComponentMetadata>
  ): Promise<void> {
    const dirPath = path.join(this.metadataBaseDir, subdirectory);

    // Check if directory exists
    if (!(await FileSystemUtils.exists(dirPath))) {
      this.logger.debug(`Metadata directory does not exist: ${dirPath}`);
      return;
    }

    // Get all JSON files recursively
    const files = await FileSystemUtils.listFiles(dirPath, {
      recursive: true,
      extensions: ['.json'],
    });

    this.logger.debug(`Found ${files.length} metadata files in ${subdirectory} directory`);

    // Load each metadata file
    for (const file of files) {
      try {
        const metadata = await this.metadataManager.loadMetadata(file.path);
        if (metadata) {
          // Use component ID as key for fast lookup
          componentMap.set(metadata.id, metadata);
        }
      } catch (error) {
        // Log error but continue processing other files (graceful handling)
        this.logger.warn(`Failed to load metadata from ${file.path}: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    }
  }

  /**
   * Discovers indirect navigation chains from the specified component.
   * Finds multi-level navigation paths through intermediate components.
   */
  async resolveIndirectNavigation(
    componentId: string,
    options?: NavigationChainDiscoveryOptions
  ): Promise<NavigationDiscoveryResult> {
    const componentMap = await this.buildComponentMap();
    const component = componentMap.get(componentId);

    if (!component) {
      throw new Error(`Component '${componentId}' not found in component map`);
    }

    this.logger.debug(`Resolving indirect navigation for component '${componentId}'`);

    return await this.navigationChainBuilder.discoverNavigationChains(
      component,
      componentMap,
      options
    );
  }

  /**
   * Builds complete navigation chains for all components.
   * Returns a map of component ID to their navigation discovery results.
   */
  async buildNavigationChains(
    options?: NavigationChainDiscoveryOptions
  ): Promise<Map<string, NavigationDiscoveryResult>> {
    const componentMap = await this.buildComponentMap();
    const results = new Map<string, NavigationDiscoveryResult>();

    this.logger.debug(`Building navigation chains for ${componentMap.size} components`);

    for (const [componentId, component] of componentMap) {
      try {
        const result = await this.navigationChainBuilder.discoverNavigationChains(
          component,
          componentMap,
          options
        );
        results.set(componentId, result);
      } catch (error) {
        this.logger.warn(`Failed to build navigation chains for '${componentId}': ${error instanceof Error ? error.message : 'Unknown error'}`);
        // Continue with other components
      }
    }

    this.logger.debug(`Completed navigation chain building for ${results.size}/${componentMap.size} components`);
    return results;
  }

  /**
   * Finds components that enable navigation from source to target.
   * Returns both direct and indirect navigation enablers.
   */
  async findNavigationEnablers(
    sourceComponentId: string,
    targetComponentId: string,
    options?: NavigationChainDiscoveryOptions
  ): Promise<NavigationEnablerInfo[]> {
    const componentMap = await this.buildComponentMap();
    const sourceComponent = componentMap.get(sourceComponentId);

    if (!sourceComponent) {
      throw new Error(`Source component '${sourceComponentId}' not found in component map`);
    }

    if (!componentMap.has(targetComponentId)) {
      throw new Error(`Target component '${targetComponentId}' not found in component map`);
    }

    this.logger.debug(`Finding navigation enablers from '${sourceComponentId}' to '${targetComponentId}'`);

    const chains = await this.navigationChainBuilder.findNavigationPaths(
      sourceComponent,
      targetComponentId,
      componentMap,
      options
    );

    // Extract enablers from all discovered chains
    const enablers: NavigationEnablerInfo[] = [];
    for (const chain of chains) {
      // Find components in the chain that enable navigation to the target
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

    this.logger.debug(`Found ${enablers.length} navigation enablers from '${sourceComponentId}' to '${targetComponentId}'`);
    return enablers;
  }

  /**
   * Clears the cached component map and navigation chain cache.
   * Useful for testing or when metadata files have changed.
   */
  clearCache(): void {
    this.componentMap = null;
    this.navigationChainBuilder.clearCache();
    this.logger.debug('Relationship resolver and navigation chain caches cleared');
  }
}