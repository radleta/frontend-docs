import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
} from 'vitest';
import { NavigationChainBuilder } from '../NavigationChainBuilder.js';
import { ComponentMetadata } from '../../types/atomic.js';
import type {
  NavigationChainDiscoveryOptions
} from '../../types/navigation.js';
import { Logger } from '../../utils/logger.js';

describe('NavigationChainBuilder', () => {
  let builder: NavigationChainBuilder;
  let mockLogger: Logger;

  beforeEach(() => {
    // Use a real Logger in quiet mode to avoid console output during tests
    mockLogger = new Logger('quiet');
    builder = new NavigationChainBuilder(mockLogger);
  });

  afterEach(() => {
    builder.clearCache();
  });

  // Test data - Complex navigation scenarios
  const createTestComponent = (
    id: string,
    moduleType: 'Atom' | 'Molecule' | 'Organism' | 'Template' | 'Page',
    uses: string[] = [],
    linksTo: string[] = []
  ): ComponentMetadata => ({
    id,
    name: id.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
    moduleType,
    filePath: `src/${moduleType.toLowerCase()}s/${id}.tsx`,
    relationships: { uses },
    navigation: linksTo.length > 0 ? { linksTo } : undefined,
  });

  const createTestComponentMap = (): Map<string, ComponentMetadata> => {
    const components = [
      // Pages
      createTestComponent('home-page', 'Page', ['app-sidebar', 'header-nav'], ['profile-page']),
      createTestComponent('profile-page', 'Page', ['user-sidebar'], []),
      createTestComponent('settings-page', 'Page', [], []),

      // Organisms
      createTestComponent('app-sidebar', 'Organism', ['sidebar-nav-item'], []),
      createTestComponent('user-sidebar', 'Organism', ['user-nav-item'], []),
      createTestComponent('header-nav', 'Organism', ['nav-menu'], []),

      // Molecules
      createTestComponent('sidebar-nav-item', 'Molecule', ['nav-link'], ['profile-page', 'settings-page']),
      createTestComponent('user-nav-item', 'Molecule', [], ['settings-page']),
      createTestComponent('nav-menu', 'Molecule', [], ['profile-page']),

      // Atoms
      createTestComponent('nav-link', 'Atom', [], []),
    ];

    const componentMap = new Map<string, ComponentMetadata>();
    components.forEach(c => componentMap.set(c.id, c));
    return componentMap;
  };

  describe('discoverNavigationChains', () => {
    it('should discover direct navigation chains', async () => {
      const componentMap = createTestComponentMap();
      const homePage = componentMap.get('home-page')!;

      const result = await builder.discoverNavigationChains(homePage, componentMap);

      expect(result.isComplete).toBe(true);
      expect(result.chains.length).toBeGreaterThan(0);
      expect(result.errors.length).toBe(0);

      // Should find direct navigation from home-page to profile-page
      const directChain = result.chains.find(c =>
        c.source === 'home-page' && c.target === 'profile-page' && !c.isIndirect
      );
      expect(directChain).toBeDefined();
      expect(directChain?.depth).toBe(1);
    });

    it('should discover indirect navigation chains through intermediate components', async () => {
      const componentMap = createTestComponentMap();
      const homePage = componentMap.get('home-page')!;

      const result = await builder.discoverNavigationChains(homePage, componentMap);

      // Should find indirect navigation: home-page -> app-sidebar -> sidebar-nav-item -> profile-page
      const indirectChains = result.chains.filter(c => c.isIndirect && c.target === 'profile-page');
      expect(indirectChains.length).toBeGreaterThan(0);

      // Verify chain structure
      const chain = indirectChains[0];
      expect(chain).toBeDefined();
      expect(chain!.source).toBe('home-page');
      expect(chain!.target).toBe('profile-page');
      expect(chain!.depth).toBeGreaterThan(1);
      expect(chain!.path.length).toBeGreaterThan(1);

      // Verify chain contains expected components
      const componentIds = chain!.path.map(step => step.componentId);
      expect(componentIds).toContain('home-page');
      expect(componentIds.some(id => ['app-sidebar', 'sidebar-nav-item'].includes(id))).toBe(true);
    });

    it('should respect maximum depth configuration', async () => {
      const componentMap = createTestComponentMap();
      const homePage = componentMap.get('home-page')!;

      const options: NavigationChainDiscoveryOptions = { maxDepth: 2 };
      const result = await builder.discoverNavigationChains(homePage, componentMap, options);

      // All chains should respect the depth limit
      result.chains.forEach(chain => {
        expect(chain.depth).toBeLessThanOrEqual(2);
      });

      expect(result.metrics.maxDepthReached).toBeLessThanOrEqual(2);
    });

    it('should detect and handle circular dependencies', async () => {
      // Create a circular dependency scenario
      const componentMap = createTestComponentMap();

      // Add circular dependency: circular-a uses circular-b, circular-b uses circular-a
      const circularA = createTestComponent('circular-a', 'Molecule', ['circular-b']);
      const circularB = createTestComponent('circular-b', 'Molecule', ['circular-a']);
      componentMap.set('circular-a', circularA);
      componentMap.set('circular-b', circularB);

      // Add a page that uses circular-a
      const testPage = createTestComponent('test-page', 'Page', ['circular-a']);
      componentMap.set('test-page', testPage);

      const options: NavigationChainDiscoveryOptions = { includeCircular: true };
      const result = await builder.discoverNavigationChains(testPage, componentMap, options);

      // Should complete without infinite loops
      expect(result.isComplete).toBe(true);
      expect(result.errors.length).toBe(0);

      // May contain circular chains if configured to include them
      if (result.chains.some(c => c.isCircular)) {
        const circularChain = result.chains.find(c => c.isCircular);
        expect(circularChain).toBeDefined();
      }
    });

    it('should handle missing component references gracefully', async () => {
      const componentMap = createTestComponentMap();

      // Create a component that references a missing component
      const brokenComponent = createTestComponent('broken-component', 'Page', ['missing-component']);
      componentMap.set('broken-component', brokenComponent);

      const result = await builder.discoverNavigationChains(brokenComponent, componentMap);

      // Should complete with errors reported
      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.errors.some(error => error.includes('missing-component'))).toBe(true);

      // Should still provide any valid chains found
      expect(result.chains).toBeDefined();
    });

    it('should cache results when caching is enabled', async () => {
      const componentMap = createTestComponentMap();
      const homePage = componentMap.get('home-page')!;

      // First call
      const result1 = await builder.discoverNavigationChains(homePage, componentMap);
      const stats1 = builder.getCacheStats();
      expect(stats1.size).toBe(1);

      // Second call with same parameters should use cache
      const startTime = Date.now();
      const result2 = await builder.discoverNavigationChains(homePage, componentMap);
      const duration = Date.now() - startTime;

      // Second call should be much faster (cached)
      expect(duration).toBeLessThan(10); // Should be nearly instantaneous
      expect(result2.chains.length).toBe(result1.chains.length);
    });

    it('should respect timeout configuration', async () => {
      const componentMap = createTestComponentMap();
      const homePage = componentMap.get('home-page')!;

      // Set a very short timeout
      const options: NavigationChainDiscoveryOptions = { timeoutMs: 1 };

      const result = await builder.discoverNavigationChains(homePage, componentMap, options);

      // Should either complete quickly or timeout with error
      if (!result.isComplete) {
        expect(result.errors.some(error => error.includes('timeout'))).toBe(true);
      }
    });

    it('should identify navigation enabler components correctly', async () => {
      const componentMap = createTestComponentMap();
      const homePage = componentMap.get('home-page')!;

      const result = await builder.discoverNavigationChains(homePage, componentMap);

      // Should identify navigation-related components as enablers
      expect(result.enablers.length).toBeGreaterThan(0);

      const enablerIds = result.enablers.map(e => e.component.id);

      // Should include components with navigation-related names
      expect(enablerIds.some(id => id.includes('nav'))).toBe(true);
      expect(enablerIds.some(id => id.includes('sidebar'))).toBe(true);
    });

    it('should categorize enablers by type correctly', async () => {
      const componentMap = createTestComponentMap();
      const homePage = componentMap.get('home-page')!;

      const result = await builder.discoverNavigationChains(homePage, componentMap);

      // At minimum should have enablers if chains are found
      if (result.chains.length > 0) {
        expect(result.enablers.length).toBeGreaterThan(0);

        const directEnablers = result.enablers.filter(e => e.enablerType === 'direct');
        const indirectEnablers = result.enablers.filter(e => e.enablerType === 'indirect');

        // Should have at least some enablers (direct or indirect)
        expect(directEnablers.length + indirectEnablers.length).toBeGreaterThan(0);

        // Direct enablers should have appropriate depth and visual style
        directEnablers.forEach(enabler => {
          expect(enabler.chainDepth).toBeGreaterThanOrEqual(0);
          expect(enabler.visualStyle).toBe('solid');
        });

        // Indirect enablers should have appropriate depth and visual style
        indirectEnablers.forEach(enabler => {
          expect(enabler.chainDepth).toBeGreaterThanOrEqual(0);
          expect(enabler.visualStyle).toBe('dashed');
        });
      }
    });

    it('should provide comprehensive metrics', async () => {
      const componentMap = createTestComponentMap();
      const homePage = componentMap.get('home-page')!;

      const result = await builder.discoverNavigationChains(homePage, componentMap);

      expect(result.metrics.discoveryTimeMs).toBeGreaterThanOrEqual(0);
      expect(result.metrics.componentsAnalyzed).toBeGreaterThanOrEqual(0);
      expect(result.metrics.maxDepthReached).toBeGreaterThanOrEqual(0);
    });
  });

  describe('findNavigationPaths', () => {
    it('should find specific navigation paths between components', async () => {
      const componentMap = createTestComponentMap();
      const homePage = componentMap.get('home-page')!;

      const paths = await builder.findNavigationPaths(homePage, 'profile-page', componentMap);

      expect(paths.length).toBeGreaterThan(0);

      // All paths should lead to the target
      paths.forEach(path => {
        expect(path.source).toBe('home-page');
        expect(path.target).toBe('profile-page');
      });

      // Should include both direct and indirect paths
      const directPaths = paths.filter(p => !p.isIndirect);
      const indirectPaths = paths.filter(p => p.isIndirect);

      expect(directPaths.length).toBeGreaterThan(0);
      expect(indirectPaths.length).toBeGreaterThan(0);
    });

    it('should return empty array for non-existent target', async () => {
      const componentMap = createTestComponentMap();
      const homePage = componentMap.get('home-page')!;

      const paths = await builder.findNavigationPaths(homePage, 'non-existent-page', componentMap);

      expect(paths).toEqual([]);
    });
  });

  describe('performance and edge cases', () => {
    it('should handle large component graphs efficiently', async () => {
      // Create a larger component map
      const componentMap = new Map<string, ComponentMetadata>();

      // Create 50 components with complex relationships
      for (let i = 0; i < 50; i++) {
        const component = createTestComponent(
          `component-${i}`,
          i < 10 ? 'Page' : i < 30 ? 'Organism' : 'Molecule',
          i > 0 ? [`component-${i - 1}`] : [],
          i % 5 === 0 ? [`component-${(i + 10) % 50}`] : []
        );
        componentMap.set(component.id, component);
      }

      const startComponent = componentMap.get('component-0')!;
      const startTime = Date.now();

      const result = await builder.discoverNavigationChains(startComponent, componentMap);

      const duration = Date.now() - startTime;

      // Should complete within reasonable time (5 seconds)
      expect(duration).toBeLessThan(5000);
      expect(result.isComplete).toBe(true);
      expect(result.metrics.componentsAnalyzed).toBeGreaterThan(0);
    });

    it('should clear cache correctly', () => {
      builder.clearCache();
      const stats = builder.getCacheStats();
      expect(stats.size).toBe(0);
      expect(stats.keys.length).toBe(0);
    });

    it('should handle empty component map', async () => {
      const emptyMap = new Map<string, ComponentMetadata>();
      const testComponent = createTestComponent('test-component', 'Page');
      emptyMap.set('test-component', testComponent); // Component must exist in map

      const result = await builder.discoverNavigationChains(testComponent, emptyMap);

      expect(result.chains.length).toBe(0);
      expect(result.enablers.length).toBe(0);
      expect(result.isComplete).toBe(true);
    });
  });
});