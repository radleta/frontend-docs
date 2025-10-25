import { describe, it, expect } from 'vitest';
import {
  CurrentModuleMetadataSchema,
  PlannedAdditionMetadataSchema,
  PlannedModificationMetadataSchema,
  validateCurrentMetadata,
  validatePlannedAddition,
  validatePlannedModification,
  createDefaultCurrentMetadata,
  createDefaultPlannedAddition,
  isCurrentMetadata,
  isPlannedAddition,
  isPlannedModification,
} from '@metadata/schemas';

describe('Metadata Schemas', () => {
  describe('CurrentModuleMetadataSchema', () => {
    it('should validate valid current metadata', () => {
      const validData = {
        id: 'account-home-page',
        name: 'AccountHomePage',
        moduleType: 'Page',
        filePath: 'src/pages/AccountHomePage.tsx',
        purpose: 'Main landing page for account management',
        domain: 'Account Management',
        relationships: {
          uses: ['use-account-user', 'button-ui'],
          renderedBy: [
            {
              type: 'Route',
              path: '/account/:id',
              isIndex: true,
              parentLayout: 'AccountLayout',
            },
          ],
        },
        navigation: {
          linksTo: ['account-admin-page'],
        },
        businessRules: [
          'Accessible only to users with Member role or higher',
        ],
      };

      expect(() => CurrentModuleMetadataSchema.parse(validData)).not.toThrow();
      const result = validateCurrentMetadata(validData);
      expect(result).toEqual(validData);
    });

    it('should reject invalid module types', () => {
      const invalidData = {
        id: 'test-module',
        name: 'TestModule',
        moduleType: 'InvalidType',
        filePath: 'src/TestModule.tsx',
        purpose: 'Test purpose',
        domain: 'Test Domain',
      };

      expect(() => CurrentModuleMetadataSchema.parse(invalidData)).toThrow();
    });

    it('should require minimal fields', () => {
      const minimalData = {
        id: 'test-module',
        name: 'TestModule',
        moduleType: 'Molecule',
        filePath: 'src/TestModule.tsx',
        purpose: 'Test purpose',
        domain: 'Test Domain',
      };

      expect(() => CurrentModuleMetadataSchema.parse(minimalData)).not.toThrow();
    });

    it('should validate navigation types', () => {
      const validNavigation = {
        id: 'test-module',
        name: 'TestModule',
        moduleType: 'Molecule',
        filePath: 'src/TestModule.tsx',
        purpose: 'Test purpose',
        domain: 'Test Domain',
        navigation: {
          linksTo: ['target-module'],
        },
      };

      expect(() => CurrentModuleMetadataSchema.parse(validNavigation)).not.toThrow();

      const invalidNavigation = {
        ...validNavigation,
        navigation: {
          linksTo: [123], // Invalid type - should be string array
        },
      };

      expect(() => CurrentModuleMetadataSchema.parse(invalidNavigation)).toThrow();
    });
  });

  describe('PlannedAdditionMetadataSchema', () => {
    it('should validate planned addition with all fields', () => {
      const plannedData = {
        id: 'new-component',
        name: 'NewComponent',
        moduleType: 'Molecule',
        filePath: 'src/components/NewComponent.tsx',
        purpose: 'A new component for testing',
        domain: 'Testing',
        targetMilestone: 'v2.0.0',
        props: [
          {
            name: 'title',
            type: 'string',
            required: true,
            description: 'Component title',
            defaultValue: 'Default Title',
          },
        ],
        dependencies: ['ExistingComponent', 'useExistingHook'],
      };

      expect(() => PlannedAdditionMetadataSchema.parse(plannedData)).not.toThrow();
      const result = validatePlannedAddition(plannedData);
      expect(result).toEqual(plannedData);
    });

    it('should validate hook with return type', () => {
      const hookData = {
        id: 'use-new-hook',
        name: 'useNewHook',
        moduleType: 'Organism',
        filePath: 'src/hooks/useNewHook.ts',
        purpose: 'A new hook for data fetching',
        domain: 'Data Management',
        targetMilestone: 'v1.5.0',
        returns: {
          type: '{ data: T[], loading: boolean, error: string | null }',
          description: 'Returns paginated data with loading and error states',
        },
      };

      expect(() => PlannedAdditionMetadataSchema.parse(hookData)).not.toThrow();
    });
  });

  describe('PlannedModificationMetadataSchema', () => {
    it('should validate planned modification', () => {
      const modificationData = {
        targetModule: 'ExistingComponent',
        targetMilestone: 'v1.2.0',
        rationale: 'Add new functionality for better user experience',
        additions: {
          navigation: {
            newAction: {
              type: 'Programmatic',
              targetModule: 'NewTargetModule',
              description: 'Navigate to new feature',
            },
          },
        },
        modifications: {
          purpose: 'Updated purpose with new functionality',
        },
        removals: {
          businessRules: ['Remove obsolete rule'],
        },
      };

      expect(() => PlannedModificationMetadataSchema.parse(modificationData)).not.toThrow();
      const result = validatePlannedModification(modificationData);
      expect(result).toEqual(modificationData);
    });
  });

  describe('Type guards', () => {
    it('should correctly identify current metadata', () => {
      const currentData = {
        id: 'test-module',
        name: 'TestModule',
        moduleType: 'Molecule',
        filePath: 'src/TestModule.tsx',
        purpose: 'Test purpose',
        domain: 'Test Domain',
      };

      expect(isCurrentMetadata(currentData)).toBe(true);
      expect(isPlannedAddition(currentData)).toBe(false);
      expect(isPlannedModification(currentData)).toBe(false);
    });

    it('should correctly identify planned addition', () => {
      const plannedData = {
        id: 'test-module',
        name: 'TestModule',
        moduleType: 'Molecule' as const,
        filePath: 'src/TestModule.tsx',
        purpose: 'Test purpose',
        domain: 'Test Domain',
        targetMilestone: 'v1.0.0',
      };

      expect(isCurrentMetadata(plannedData)).toBe(false);
      expect(isPlannedAddition(plannedData)).toBe(true);
      expect(isPlannedModification(plannedData)).toBe(false);
    });

    it('should correctly identify planned modification', () => {
      const modificationData = {
        targetModule: 'ExistingModule',
        targetMilestone: 'v1.0.0',
        rationale: 'Test modification',
      };

      expect(isCurrentMetadata(modificationData)).toBe(false);
      expect(isPlannedAddition(modificationData)).toBe(false);
      expect(isPlannedModification(modificationData)).toBe(true);
    });
  });

  describe('Default creators', () => {
    it('should create default current metadata', () => {
      const metadata = createDefaultCurrentMetadata(
        'test-component',
        'TestComponent',
        'Molecule',
        'src/TestComponent.tsx',
        'A test component',
        'Testing'
      );

      expect(metadata).toEqual({
        id: 'test-component',
        name: 'TestComponent',
        moduleType: 'Molecule',
        filePath: 'src/TestComponent.tsx',
        purpose: 'A test component',
        domain: 'Testing',
      });

      expect(isCurrentMetadata(metadata)).toBe(true);
    });

    it('should create default planned addition', () => {
      const metadata = createDefaultPlannedAddition(
        'new-component',
        'NewComponent',
        'Molecule',
        'src/NewComponent.tsx',
        'v2.0.0',
        'A new component',
        'Testing'
      );

      expect(metadata).toEqual({
        id: 'new-component',
        name: 'NewComponent',
        moduleType: 'Molecule',
        filePath: 'src/NewComponent.tsx',
        purpose: 'A new component',
        domain: 'Testing',
        targetMilestone: 'v2.0.0',
      });

      expect(isPlannedAddition(metadata)).toBe(true);
    });
  });

  describe('Error handling', () => {
    it('should throw clear error for missing required fields', () => {
      const invalidData = {
        name: 'TestModule',
        // missing id, moduleType, filePath
      };

      expect(() => validateCurrentMetadata(invalidData)).toThrow();
    });

    it('should throw clear error for invalid enum values', () => {
      const invalidData = {
        id: 'test-module',
        name: 'TestModule',
        moduleType: 'InvalidType',
        filePath: 'src/TestModule.tsx',
        purpose: 'Test purpose',
        domain: 'Test Domain',
      };

      expect(() => validateCurrentMetadata(invalidData)).toThrow(/Invalid enum value/);
    });
  });
});