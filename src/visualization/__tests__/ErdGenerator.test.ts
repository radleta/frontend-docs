import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ErdGenerator } from '../ErdGenerator.js';
import { ComponentMetadata } from '../../types/atomic.js';
import { Logger } from '../../utils/logger.js';

// Mock the RelationshipResolver
vi.mock('../../relationships/RelationshipResolver.js', () => ({
  RelationshipResolver: vi.fn().mockImplementation(() => ({
    buildComponentMap: vi.fn().mockResolvedValue(new Map()),
  })),
}));

describe('ErdGenerator', () => {
  let generator: ErdGenerator;
  let mockLogger: Logger;

  beforeEach(() => {
    // Use a real Logger in quiet mode to avoid console output during tests
    mockLogger = new Logger('quiet');
    generator = new ErdGenerator('test-metadata', mockLogger);
  });

  describe('generateComponentERD', () => {
    it('should generate valid Mermaid syntax with empty components', async () => {
      const components: ComponentMetadata[] = [];

      const result = await generator.generateComponentERD(components);

      expect(result).toEqual({
        title: 'Component Relationship ERD',
        content: expect.stringContaining('```mermaid'),
        type: 'graph',
      });

      expect(result.content).toContain('graph TB');
      expect(result.content).toContain('```');
      expect(result.content).toContain('classDef atom');
      expect(result.content).toContain('classDef molecule');
      expect(result.content).toContain('classDef organism');
      expect(result.content).toContain('classDef template');
      expect(result.content).toContain('classDef page');
    });

    it('should generate nodes with correct format: id<br/>name<br/><i>atomicLevel</i>', async () => {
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
      ];

      const result = await generator.generateComponentERD(components);

      expect(result.content).toContain('button_primary["button-primary<br/>PrimaryButton<br/><i>Atom</i>"]:::atom');
      expect(result.content).toContain('search_form["search-form<br/>SearchForm<br/><i>Molecule</i>"]:::molecule');
    });

    it('should apply correct atomic level CSS classes', async () => {
      const components: ComponentMetadata[] = [
        { id: 'atom-comp', name: 'AtomComp', moduleType: 'Atom', filePath: '/atom.tsx' },
        { id: 'molecule-comp', name: 'MoleculeComp', moduleType: 'Molecule', filePath: '/molecule.tsx' },
        { id: 'organism-comp', name: 'OrganismComp', moduleType: 'Organism', filePath: '/organism.tsx' },
        { id: 'template-comp', name: 'TemplateComp', moduleType: 'Template', filePath: '/template.tsx' },
        { id: 'page-comp', name: 'PageComp', moduleType: 'Page', filePath: '/page.tsx' },
      ];

      const result = await generator.generateComponentERD(components);

      expect(result.content).toContain(':::atom');
      expect(result.content).toContain(':::molecule');
      expect(result.content).toContain(':::organism');
      expect(result.content).toContain(':::template');
      expect(result.content).toContain(':::page');
    });

    it('should add solid lines for composition relationships (uses)', async () => {
      const components: ComponentMetadata[] = [
        {
          id: 'form-component',
          name: 'FormComponent',
          moduleType: 'Molecule',
          filePath: '/form.tsx',
          relationships: {
            uses: ['button-primary', 'input-field'],
          },
        },
        {
          id: 'button-primary',
          name: 'PrimaryButton',
          moduleType: 'Atom',
          filePath: '/button.tsx',
        },
        {
          id: 'input-field',
          name: 'InputField',
          moduleType: 'Atom',
          filePath: '/input.tsx',
        },
      ];

      const result = await generator.generateComponentERD(components);

      expect(result.content).toContain('form_component --> button_primary');
      expect(result.content).toContain('form_component --> input_field');
    });

    it('should add dashed lines for navigation relationships (linksTo)', async () => {
      const components: ComponentMetadata[] = [
        {
          id: 'home-page',
          name: 'HomePage',
          moduleType: 'Page',
          filePath: '/pages/home.tsx',
          navigation: {
            linksTo: ['about-page', 'contact-page'],
          },
        },
        {
          id: 'about-page',
          name: 'AboutPage',
          moduleType: 'Page',
          filePath: '/pages/about.tsx',
        },
        {
          id: 'contact-page',
          name: 'ContactPage',
          moduleType: 'Page',
          filePath: '/pages/contact.tsx',
        },
      ];

      const result = await generator.generateComponentERD(components);

      expect(result.content).toContain('home_page -.-> about_page');
      expect(result.content).toContain('home_page -.-> contact_page');
    });

    it('should handle missing relationship targets gracefully', async () => {
      const components: ComponentMetadata[] = [
        {
          id: 'component-with-missing-deps',
          name: 'ComponentWithMissingDeps',
          moduleType: 'Molecule',
          filePath: '/component.tsx',
          relationships: {
            uses: ['missing-component'],
          },
          navigation: {
            linksTo: ['missing-page'],
          },
        },
      ];

      const result = await generator.generateComponentERD(components);

      // Should not contain relationships to missing components
      expect(result.content).not.toContain('missing_component');
      expect(result.content).not.toContain('missing_page');

      // Should still contain the component itself
      expect(result.content).toContain('component_with_missing_deps');
    });

    it('should sanitize IDs properly for node identifiers while preserving original in labels', async () => {
      const components: ComponentMetadata[] = [
        {
          id: 'component-with-special@chars#and spaces',
          name: 'ComponentWithSpecialChars',
          moduleType: 'Atom',
          filePath: '/component.tsx',
        },
      ];

      const result = await generator.generateComponentERD(components);

      // Node identifier should be sanitized
      expect(result.content).toContain('component_with_special_chars_and_spaces[');

      // Label should preserve original ID
      expect(result.content).toContain('component-with-special@chars#and spaces<br/>');

      // Should not have special chars in node identifier part (before the bracket)
      const nodeIdentifierMatch = result.content.match(/component_with_special_chars_and_spaces\[/);
      expect(nodeIdentifierMatch).toBeTruthy();
    });

    it('should avoid duplicate relationships', async () => {
      const components: ComponentMetadata[] = [
        {
          id: 'comp-a',
          name: 'ComponentA',
          moduleType: 'Molecule',
          filePath: '/a.tsx',
          relationships: {
            uses: ['comp-b', 'comp-b'], // Duplicate uses
          },
        },
        {
          id: 'comp-b',
          name: 'ComponentB',
          moduleType: 'Atom',
          filePath: '/b.tsx',
        },
      ];

      const result = await generator.generateComponentERD(components);

      // Should only contain one relationship line
      const matches = result.content.match(/comp_a --> comp_b/g);
      expect(matches).toHaveLength(1);
    });
  });

  describe('CSS styling', () => {
    it('should include all atomic level CSS class definitions', async () => {
      const result = await generator.generateComponentERD([]);

      expect(result.content).toContain('classDef atom fill:#e1f5fe,stroke:#01579b,stroke-width:2px');
      expect(result.content).toContain('classDef molecule fill:#e8f5e9,stroke:#1b5e20,stroke-width:2px');
      expect(result.content).toContain('classDef organism fill:#fff3e0,stroke:#e65100,stroke-width:2px');
      expect(result.content).toContain('classDef template fill:#f3e5f5,stroke:#4a148c,stroke-width:2px');
      expect(result.content).toContain('classDef page fill:#fce4ec,stroke:#880e4f,stroke-width:2px');
    });
  });

  describe('integration test with sample components', () => {
    it('should render a complete sample diagram', async () => {
      const components: ComponentMetadata[] = [
        {
          id: 'primary-button',
          name: 'PrimaryButton',
          moduleType: 'Atom',
          filePath: '/atoms/PrimaryButton.tsx',
        },
        {
          id: 'search-form',
          name: 'SearchForm',
          moduleType: 'Molecule',
          filePath: '/molecules/SearchForm.tsx',
          relationships: {
            uses: ['primary-button'],
          },
        },
        {
          id: 'header',
          name: 'Header',
          moduleType: 'Organism',
          filePath: '/organisms/Header.tsx',
          relationships: {
            uses: ['search-form'],
          },
        },
        {
          id: 'main-layout',
          name: 'MainLayout',
          moduleType: 'Template',
          filePath: '/templates/MainLayout.tsx',
          relationships: {
            uses: ['header'],
          },
        },
        {
          id: 'home-page',
          name: 'HomePage',
          moduleType: 'Page',
          filePath: '/pages/HomePage.tsx',
          relationships: {
            uses: ['main-layout'],
          },
          navigation: {
            linksTo: ['about-page'],
          },
        },
        {
          id: 'about-page',
          name: 'AboutPage',
          moduleType: 'Page',
          filePath: '/pages/AboutPage.tsx',
          relationships: {
            uses: ['main-layout'],
          },
        },
      ];

      const result = await generator.generateComponentERD(components);

      // Should be valid Mermaid syntax
      expect(result.content).toMatch(/^```mermaid\n/);
      expect(result.content).toMatch(/\n```$/);
      expect(result.content).toContain('graph TB');

      // Should contain all components
      expect(result.content).toContain('primary_button');
      expect(result.content).toContain('search_form');
      expect(result.content).toContain('header');
      expect(result.content).toContain('main_layout');
      expect(result.content).toContain('home_page');
      expect(result.content).toContain('about_page');

      // Should contain composition relationships (solid lines)
      expect(result.content).toContain('search_form --> primary_button');
      expect(result.content).toContain('header --> search_form');
      expect(result.content).toContain('main_layout --> header');
      expect(result.content).toContain('home_page --> main_layout');
      expect(result.content).toContain('about_page --> main_layout');

      // Should contain navigation relationships (dashed lines)
      expect(result.content).toContain('home_page -.-> about_page');

      // Should have correct return type
      expect(result.title).toBe('Component Relationship ERD');
      expect(result.type).toBe('graph');
    });
  });
});