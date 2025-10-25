import { describe, it, expect, beforeEach, vi } from 'vitest';
import { NavigationGenerator } from '../NavigationGenerator.js';
import { ComponentMetadata } from '../../types/atomic.js';
import { Logger } from '../../utils/logger.js';

// Mock the RelationshipResolver
const mockResolveLinkedFrom = vi.fn();
const mockFindNavigationEnablers = vi.fn();

vi.mock('../../relationships/RelationshipResolver.js', () => ({
  RelationshipResolver: vi.fn().mockImplementation(() => ({
    buildComponentMap: vi.fn().mockResolvedValue(new Map()),
    resolveLinkedFrom: mockResolveLinkedFrom,
    findNavigationEnablers: mockFindNavigationEnablers,
  })),
}));

describe('NavigationGenerator', () => {
  let generator: NavigationGenerator;
  let mockLogger: Logger;

  beforeEach(() => {
    // Use a real Logger in quiet mode to avoid console output during tests
    mockLogger = new Logger('quiet');
    generator = new NavigationGenerator('test-metadata', mockLogger);

    // Reset mocks
    mockResolveLinkedFrom.mockClear();
    mockResolveLinkedFrom.mockResolvedValue([]);
    mockFindNavigationEnablers.mockClear();
    mockFindNavigationEnablers.mockResolvedValue([]);
  });

  describe('generateNavigationFlow', () => {
    it('should generate valid Mermaid syntax with empty components', async () => {
      const components: ComponentMetadata[] = [];

      const result = await generator.generateNavigationFlow(components);

      expect(result).toEqual({
        title: 'Page Navigation Flow',
        content: expect.stringContaining('```mermaid'),
        type: 'flowchart',
      });

      expect(result.content).toContain('flowchart TB');
      expect(result.content).toContain('```');
      expect(result.content).toContain('classDef page');
    });

    it('should filter to only Page components', async () => {
      const components: ComponentMetadata[] = [
        {
          id: 'button-primary',
          name: 'PrimaryButton',
          moduleType: 'Atom',
          filePath: '/components/atoms/PrimaryButton.tsx',
        },
        {
          id: 'search-form',
          name: 'SearchForm',
          moduleType: 'Molecule',
          filePath: '/components/molecules/SearchForm.tsx',
        },
        {
          id: 'home-page',
          name: 'HomePage',
          moduleType: 'Page',
          filePath: '/pages/HomePage.tsx',
        },
        {
          id: 'about-page',
          name: 'AboutPage',
          moduleType: 'Page',
          filePath: '/pages/AboutPage.tsx',
        },
      ];

      const result = await generator.generateNavigationFlow(components);

      // Should only contain Page components
      expect(result.content).toContain('home_page["home-page<br/>HomePage<br/><i>Page</i>"]:::page');
      expect(result.content).toContain('about_page["about-page<br/>AboutPage<br/><i>Page</i>"]:::page');

      // Should not contain non-Page components
      expect(result.content).not.toContain('button_primary');
      expect(result.content).not.toContain('search_form');
    });

    it('should generate nodes with correct page format: id<br/>name<br/><i>Page</i>', async () => {
      const components: ComponentMetadata[] = [
        {
          id: 'home-page',
          name: 'HomePage',
          moduleType: 'Page',
          filePath: '/pages/HomePage.tsx',
        },
        {
          id: 'about-page',
          name: 'AboutPage',
          moduleType: 'Page',
          filePath: '/pages/AboutPage.tsx',
        },
      ];

      const result = await generator.generateNavigationFlow(components);

      expect(result.content).toContain('home_page["home-page<br/>HomePage<br/><i>Page</i>"]:::page');
      expect(result.content).toContain('about_page["about-page<br/>AboutPage<br/><i>Page</i>"]:::page');
    });

    it('should show navigation relationships from linksTo field', async () => {
      const components: ComponentMetadata[] = [
        {
          id: 'home-page',
          name: 'HomePage',
          moduleType: 'Page',
          filePath: '/pages/HomePage.tsx',
          navigation: {
            linksTo: ['about-page', 'contact-page'],
          },
        },
        {
          id: 'about-page',
          name: 'AboutPage',
          moduleType: 'Page',
          filePath: '/pages/AboutPage.tsx',
        },
        {
          id: 'contact-page',
          name: 'ContactPage',
          moduleType: 'Page',
          filePath: '/pages/ContactPage.tsx',
        },
      ];

      const result = await generator.generateNavigationFlow(components);

      expect(result.content).toContain('home_page --> about_page');
      expect(result.content).toContain('home_page --> contact_page');
    });

    it('should annotate transitions with enabling components', async () => {
      const components: ComponentMetadata[] = [
        {
          id: 'home-page',
          name: 'HomePage',
          moduleType: 'Page',
          filePath: '/pages/HomePage.tsx',
          navigation: {
            linksTo: ['about-page'],
          },
        },
        {
          id: 'about-page',
          name: 'AboutPage',
          moduleType: 'Page',
          filePath: '/pages/AboutPage.tsx',
        },
      ];

      // Mock enabling components with NavigationEnablerInfo format
      const mockEnablers = [
        {
          component: { id: 'nav-link', name: 'NavLink', moduleType: 'Atom', filePath: '/atoms/NavLink.tsx' },
          enablerType: 'direct',
          chainDepth: 1,
          visualStyle: 'solid'
        },
        {
          component: { id: 'header-menu', name: 'HeaderMenu', moduleType: 'Molecule', filePath: '/molecules/HeaderMenu.tsx' },
          enablerType: 'direct',
          chainDepth: 1,
          visualStyle: 'solid'
        }
      ];
      mockFindNavigationEnablers.mockResolvedValueOnce(mockEnablers);

      const result = await generator.generateNavigationFlow(components);

      expect(result.content).toContain('home_page -->|nav-link, header-menu| about_page');
      expect(mockFindNavigationEnablers).toHaveBeenCalledWith('home-page', 'about-page', undefined);
    });

    it('should handle multiple navigation paths from single page', async () => {
      const components: ComponentMetadata[] = [
        {
          id: 'home-page',
          name: 'HomePage',
          moduleType: 'Page',
          filePath: '/pages/HomePage.tsx',
          navigation: {
            linksTo: ['about-page', 'contact-page', 'products-page'],
          },
        },
        {
          id: 'about-page',
          name: 'AboutPage',
          moduleType: 'Page',
          filePath: '/pages/AboutPage.tsx',
        },
        {
          id: 'contact-page',
          name: 'ContactPage',
          moduleType: 'Page',
          filePath: '/pages/ContactPage.tsx',
        },
        {
          id: 'products-page',
          name: 'ProductsPage',
          moduleType: 'Page',
          filePath: '/pages/ProductsPage.tsx',
        },
      ];

      // Mock different enabling components for each target
      mockFindNavigationEnablers
        .mockResolvedValueOnce([{
          component: { id: 'nav-about', name: 'NavAbout', moduleType: 'Atom', filePath: '/atoms/NavAbout.tsx' },
          enablerType: 'direct', chainDepth: 1, visualStyle: 'solid'
        }])
        .mockResolvedValueOnce([{
          component: { id: 'nav-contact', name: 'NavContact', moduleType: 'Atom', filePath: '/atoms/NavContact.tsx' },
          enablerType: 'direct', chainDepth: 1, visualStyle: 'solid'
        }])
        .mockResolvedValueOnce([{
          component: { id: 'nav-products', name: 'NavProducts', moduleType: 'Atom', filePath: '/atoms/NavProducts.tsx' },
          enablerType: 'direct', chainDepth: 1, visualStyle: 'solid'
        }]);

      const result = await generator.generateNavigationFlow(components);

      expect(result.content).toContain('home_page -->|nav-about| about_page');
      expect(result.content).toContain('home_page -->|nav-contact| contact_page');
      expect(result.content).toContain('home_page -->|nav-products| products_page');
    });

    it('should handle missing navigation targets gracefully', async () => {
      const components: ComponentMetadata[] = [
        {
          id: 'home-page',
          name: 'HomePage',
          moduleType: 'Page',
          filePath: '/pages/HomePage.tsx',
          navigation: {
            linksTo: ['missing-page', 'about-page'],
          },
        },
        {
          id: 'about-page',
          name: 'AboutPage',
          moduleType: 'Page',
          filePath: '/pages/AboutPage.tsx',
        },
      ];

      const result = await generator.generateNavigationFlow(components);

      // Should not contain navigation to missing page
      expect(result.content).not.toContain('missing_page');

      // Should contain valid navigation
      expect(result.content).toContain('home_page --> about_page');

      // Should still contain the source page
      expect(result.content).toContain('home_page');
    });

    it('should sanitize IDs properly for node identifiers while preserving original in labels', async () => {
      const components: ComponentMetadata[] = [
        {
          id: 'page-with-special@chars#and spaces',
          name: 'PageWithSpecialChars',
          moduleType: 'Page',
          filePath: '/pages/special.tsx',
        },
      ];

      const result = await generator.generateNavigationFlow(components);

      // Node identifier should be sanitized
      expect(result.content).toContain('page_with_special_chars_and_spaces[');

      // Label should preserve original ID
      expect(result.content).toContain('page-with-special@chars#and spaces<br/>');
    });

    it('should avoid duplicate navigation relationships', async () => {
      const components: ComponentMetadata[] = [
        {
          id: 'page-a',
          name: 'PageA',
          moduleType: 'Page',
          filePath: '/a.tsx',
          navigation: {
            linksTo: ['page-b', 'page-b'], // Duplicate linksTo
          },
        },
        {
          id: 'page-b',
          name: 'PageB',
          moduleType: 'Page',
          filePath: '/b.tsx',
        },
      ];

      const result = await generator.generateNavigationFlow(components);

      // Should only contain one navigation line
      const matches = result.content.match(/page_a --> page_b/g);
      expect(matches).toHaveLength(1);
    });

    it('should limit annotation length for many enabling components', async () => {
      const components: ComponentMetadata[] = [
        {
          id: 'home-page',
          name: 'HomePage',
          moduleType: 'Page',
          filePath: '/pages/HomePage.tsx',
          navigation: {
            linksTo: ['about-page'],
          },
        },
        {
          id: 'about-page',
          name: 'AboutPage',
          moduleType: 'Page',
          filePath: '/pages/AboutPage.tsx',
        },
      ];

      // Mock many enabling components
      const mockManyEnablers = [
        { component: { id: 'nav-link', name: 'NavLink', moduleType: 'Atom', filePath: '/atoms/NavLink.tsx' }, enablerType: 'direct', chainDepth: 1, visualStyle: 'solid' },
        { component: { id: 'header-menu', name: 'HeaderMenu', moduleType: 'Molecule', filePath: '/molecules/HeaderMenu.tsx' }, enablerType: 'direct', chainDepth: 1, visualStyle: 'solid' },
        { component: { id: 'footer-link', name: 'FooterLink', moduleType: 'Atom', filePath: '/atoms/FooterLink.tsx' }, enablerType: 'direct', chainDepth: 1, visualStyle: 'solid' },
        { component: { id: 'breadcrumb', name: 'Breadcrumb', moduleType: 'Molecule', filePath: '/molecules/Breadcrumb.tsx' }, enablerType: 'direct', chainDepth: 1, visualStyle: 'solid' },
        { component: { id: 'sidebar-nav', name: 'SidebarNav', moduleType: 'Molecule', filePath: '/molecules/SidebarNav.tsx' }, enablerType: 'direct', chainDepth: 1, visualStyle: 'solid' }
      ];
      mockFindNavigationEnablers.mockResolvedValueOnce(mockManyEnablers);

      const result = await generator.generateNavigationFlow(components);

      // Should limit to first 2 components and show count
      expect(result.content).toContain('home_page -->|nav-link, header-menu, +3 more| about_page');
    });

    it('should handle pages with no navigation gracefully', async () => {
      const components: ComponentMetadata[] = [
        {
          id: 'isolated-page',
          name: 'IsolatedPage',
          moduleType: 'Page',
          filePath: '/pages/isolated.tsx',
          // No navigation field
        },
        {
          id: 'empty-nav-page',
          name: 'EmptyNavPage',
          moduleType: 'Page',
          filePath: '/pages/empty.tsx',
          navigation: {
            // Empty linksTo array
            linksTo: [],
          },
        },
      ];

      const result = await generator.generateNavigationFlow(components);

      // Should contain the page nodes
      expect(result.content).toContain('isolated_page');
      expect(result.content).toContain('empty_nav_page');

      // Should not contain any navigation arrows
      expect(result.content).not.toContain('isolated_page -->');
      expect(result.content).not.toContain('empty_nav_page -->');
    });

    it('should handle relationship resolver errors gracefully', async () => {
      const components: ComponentMetadata[] = [
        {
          id: 'home-page',
          name: 'HomePage',
          moduleType: 'Page',
          filePath: '/pages/HomePage.tsx',
          navigation: {
            linksTo: ['about-page'],
          },
        },
        {
          id: 'about-page',
          name: 'AboutPage',
          moduleType: 'Page',
          filePath: '/pages/AboutPage.tsx',
        },
      ];

      // Mock resolver error
      mockResolveLinkedFrom.mockRejectedValueOnce(new Error('Resolver error'));

      const result = await generator.generateNavigationFlow(components);

      // Should still generate navigation without annotation
      expect(result.content).toContain('home_page --> about_page');
      // Should not have annotation due to error
      expect(result.content).not.toContain('home_page -->|');
    });
  });

  describe('CSS styling', () => {
    it('should include page CSS class definition', async () => {
      const result = await generator.generateNavigationFlow([]);

      expect(result.content).toContain('classDef page fill:#fce4ec,stroke:#880e4f,stroke-width:2px');
    });
  });

  describe('integration test with complex navigation scenario', () => {
    it('should render a complete navigation flow diagram', async () => {
      const components: ComponentMetadata[] = [
        {
          id: 'home-page',
          name: 'HomePage',
          moduleType: 'Page',
          filePath: '/pages/HomePage.tsx',
          navigation: {
            linksTo: ['about-page', 'products-page'],
          },
        },
        {
          id: 'about-page',
          name: 'AboutPage',
          moduleType: 'Page',
          filePath: '/pages/AboutPage.tsx',
          navigation: {
            linksTo: ['contact-page'],
          },
        },
        {
          id: 'products-page',
          name: 'ProductsPage',
          moduleType: 'Page',
          filePath: '/pages/ProductsPage.tsx',
          navigation: {
            linksTo: ['product-detail-page'],
          },
        },
        {
          id: 'product-detail-page',
          name: 'ProductDetailPage',
          moduleType: 'Page',
          filePath: '/pages/ProductDetailPage.tsx',
          navigation: {
            linksTo: ['home-page'], // Back to home
          },
        },
        {
          id: 'contact-page',
          name: 'ContactPage',
          moduleType: 'Page',
          filePath: '/pages/ContactPage.tsx',
        },
        // Non-page components should be filtered out
        {
          id: 'nav-component',
          name: 'Navigation',
          moduleType: 'Organism',
          filePath: '/components/Navigation.tsx',
        },
      ];

      // Mock enabling components for different navigations
      mockFindNavigationEnablers
        .mockResolvedValueOnce([{
          component: { id: 'nav-menu', name: 'NavMenu', moduleType: 'Molecule', filePath: '/molecules/NavMenu.tsx' },
          enablerType: 'direct', chainDepth: 1, visualStyle: 'solid'
        }])  // about-page
        .mockResolvedValueOnce([{
          component: { id: 'product-grid', name: 'ProductGrid', moduleType: 'Organism', filePath: '/organisms/ProductGrid.tsx' },
          enablerType: 'direct', chainDepth: 1, visualStyle: 'solid'
        }])  // products-page
        .mockResolvedValueOnce([{
          component: { id: 'contact-form', name: 'ContactForm', moduleType: 'Molecule', filePath: '/molecules/ContactForm.tsx' },
          enablerType: 'direct', chainDepth: 1, visualStyle: 'solid'
        }])  // contact-page
        .mockResolvedValueOnce([{
          component: { id: 'product-card', name: 'ProductCard', moduleType: 'Molecule', filePath: '/molecules/ProductCard.tsx' },
          enablerType: 'direct', chainDepth: 1, visualStyle: 'solid'
        }])  // product-detail-page
        .mockResolvedValueOnce([
          {
            component: { id: 'breadcrumb', name: 'Breadcrumb', moduleType: 'Molecule', filePath: '/molecules/Breadcrumb.tsx' },
            enablerType: 'direct', chainDepth: 1, visualStyle: 'solid'
          },
          {
            component: { id: 'logo', name: 'Logo', moduleType: 'Atom', filePath: '/atoms/Logo.tsx' },
            enablerType: 'direct', chainDepth: 1, visualStyle: 'solid'
          }
        ]); // home-page

      const result = await generator.generateNavigationFlow(components);

      // Should be valid Mermaid syntax
      expect(result.content).toMatch(/^```mermaid\n/);
      expect(result.content).toMatch(/\n```$/);
      expect(result.content).toContain('flowchart TB');

      // Should contain only Page components
      expect(result.content).toContain('home_page');
      expect(result.content).toContain('about_page');
      expect(result.content).toContain('products_page');
      expect(result.content).toContain('product_detail_page');
      expect(result.content).toContain('contact_page');

      // Should not contain non-Page components
      expect(result.content).not.toContain('nav_component');

      // Should contain navigation relationships with annotations
      expect(result.content).toContain('home_page -->|nav-menu| about_page');
      expect(result.content).toContain('home_page -->|product-grid| products_page');
      expect(result.content).toContain('about_page -->|contact-form| contact_page');
      expect(result.content).toContain('products_page -->|product-card| product_detail_page');
      expect(result.content).toContain('product_detail_page -->|breadcrumb, logo| home_page');

      // Should have correct return type
      expect(result.title).toBe('Page Navigation Flow');
      expect(result.type).toBe('flowchart');

      // Should include page styling
      expect(result.content).toContain('classDef page');
    });
  });
});