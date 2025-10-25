import { describe, it, expect } from 'vitest';
import {
  AtomicModuleType,
  ComponentMetadata,
  isAtomicModuleType,
  isComponentMetadata
} from '../../../src/types/atomic';

describe('Atomic Design Types', () => {
  describe('AtomicModuleType', () => {
    it('should export AtomicModuleType as a type', () => {
      // Test that the type is available at runtime through the type guard
      const validTypes: AtomicModuleType[] = ['Atom', 'Molecule', 'Organism', 'Template', 'Page'];
      validTypes.forEach(type => {
        expect(isAtomicModuleType(type)).toBe(true);
      });
    });

    it('should include all expected atomic design levels', () => {
      expect(isAtomicModuleType('Atom')).toBe(true);
      expect(isAtomicModuleType('Molecule')).toBe(true);
      expect(isAtomicModuleType('Organism')).toBe(true);
      expect(isAtomicModuleType('Template')).toBe(true);
      expect(isAtomicModuleType('Page')).toBe(true);
    });

    it('should reject invalid types', () => {
      expect(isAtomicModuleType('Component')).toBe(false);
      expect(isAtomicModuleType('Service')).toBe(false);
      expect(isAtomicModuleType('Hook')).toBe(false);
      expect(isAtomicModuleType('Layout')).toBe(false);
      expect(isAtomicModuleType('')).toBe(false);
      expect(isAtomicModuleType(null)).toBe(false);
      expect(isAtomicModuleType(undefined)).toBe(false);
      expect(isAtomicModuleType(123)).toBe(false);
    });
  });

  describe('ComponentMetadata', () => {
    const validMetadata: ComponentMetadata = {
      id: 'button-primary',
      name: 'PrimaryButton',
      moduleType: 'Atom',
      filePath: '/src/components/atoms/PrimaryButton.tsx'
    };

    it('should validate a complete ComponentMetadata object', () => {
      const fullMetadata: ComponentMetadata = {
        ...validMetadata,
        purpose: 'Primary action button for forms',
        domain: 'Common',
        relationships: {
          uses: ['icon-check']
        },
        navigation: {
          linksTo: ['confirmation-page']
        },
        businessRules: [
          'Must be disabled while form is submitting',
          'Must show loading state when action is in progress'
        ],
        metadata: {
          stability: 'stable'
        }
      };

      expect(isComponentMetadata(fullMetadata)).toBe(true);
    });

    it('should validate ComponentMetadata with businessRules', () => {
      const metadataWithRules: ComponentMetadata = {
        ...validMetadata,
        businessRules: [
          'Must highlight when active',
          'Badge count cannot exceed 999',
          'Icon is required in collapsed state'
        ]
      };

      expect(isComponentMetadata(metadataWithRules)).toBe(true);
    });

    it('should validate ComponentMetadata without businessRules (optional field)', () => {
      const metadataWithoutRules: ComponentMetadata = {
        ...validMetadata,
        purpose: 'Simple component without business rules'
      };

      expect(isComponentMetadata(metadataWithoutRules)).toBe(true);
    });

    it('should validate minimal ComponentMetadata object', () => {
      expect(isComponentMetadata(validMetadata)).toBe(true);
    });

    it('should reject invalid ComponentMetadata objects', () => {
      // Missing required fields
      expect(isComponentMetadata({})).toBe(false);
      expect(isComponentMetadata({ id: 'test' })).toBe(false);
      expect(isComponentMetadata({ id: 'test', name: 'Test' })).toBe(false);
      expect(isComponentMetadata({
        id: 'test',
        name: 'Test',
        moduleType: 'InvalidType'
      })).toBe(false);

      // Wrong types
      expect(isComponentMetadata({
        id: 123,
        name: 'Test',
        moduleType: 'Atom',
        filePath: '/test'
      })).toBe(false);

      expect(isComponentMetadata({
        id: 'test',
        name: 123,
        moduleType: 'Atom',
        filePath: '/test'
      })).toBe(false);

      expect(isComponentMetadata({
        id: 'test',
        name: 'Test',
        moduleType: 'Atom',
        filePath: 123
      })).toBe(false);

      // Non-objects
      expect(isComponentMetadata(null)).toBe(false);
      expect(isComponentMetadata(undefined)).toBe(false);
      expect(isComponentMetadata('string')).toBe(false);
      expect(isComponentMetadata(123)).toBe(false);
    });
  });

  describe('Type exports from index', () => {
    it('should export types from the main types index', async () => {
      // Test that we can import from the main types index
      const typesModule = await import('../../../src/types/index');

      // Check that type guards are available
      expect(typeof typesModule.isAtomicModuleType).toBe('function');
      expect(typeof typesModule.isComponentMetadata).toBe('function');

      // Test the imported functions work correctly
      expect(typesModule.isAtomicModuleType('Atom')).toBe(true);
      expect(typesModule.isAtomicModuleType('Invalid')).toBe(false);

      const validMetadata = {
        id: 'test',
        name: 'Test',
        moduleType: 'Atom' as const,
        filePath: '/test'
      };
      expect(typesModule.isComponentMetadata(validMetadata)).toBe(true);
    });
  });

  describe('Type compatibility', () => {
    it('should work with different atomic module types', () => {
      const atomMetadata: ComponentMetadata = {
        id: 'input-text',
        name: 'TextInput',
        moduleType: 'Atom',
        filePath: '/atoms/TextInput.tsx'
      };

      const moleculeMetadata: ComponentMetadata = {
        id: 'search-form',
        name: 'SearchForm',
        moduleType: 'Molecule',
        filePath: '/molecules/SearchForm.tsx'
      };

      const organismMetadata: ComponentMetadata = {
        id: 'header-main',
        name: 'MainHeader',
        moduleType: 'Organism',
        filePath: '/organisms/MainHeader.tsx'
      };

      const templateMetadata: ComponentMetadata = {
        id: 'layout-main',
        name: 'MainLayout',
        moduleType: 'Template',
        filePath: '/templates/MainLayout.tsx'
      };

      const pageMetadata: ComponentMetadata = {
        id: 'home-page',
        name: 'HomePage',
        moduleType: 'Page',
        filePath: '/pages/HomePage.tsx'
      };

      expect(isComponentMetadata(atomMetadata)).toBe(true);
      expect(isComponentMetadata(moleculeMetadata)).toBe(true);
      expect(isComponentMetadata(organismMetadata)).toBe(true);
      expect(isComponentMetadata(templateMetadata)).toBe(true);
      expect(isComponentMetadata(pageMetadata)).toBe(true);
    });
  });
});