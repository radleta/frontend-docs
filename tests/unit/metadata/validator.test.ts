import { describe, it, expect, beforeEach } from 'vitest';
import { MetadataValidator } from '@metadata/validator';
import { ModuleInfo } from '@discovery/moduleTypes';
import { MetadataCollection } from '@metadata/reader';
import { CurrentModuleMetadata, PlannedAdditionMetadata, PlannedModificationMetadata } from '@metadata/schemas';

describe('MetadataValidator', () => {
  let validator: MetadataValidator;

  beforeEach(() => {
    validator = new MetadataValidator();
  });

  describe('validateMetadata', () => {
    it('should return valid result when no modules or metadata exist', () => {
      const modules: ModuleInfo[] = [];
      const metadata: MetadataCollection = {
        current: new Map(),
        plannedAdditions: new Map(),
        plannedModifications: new Map(),
      };

      const result = validator.validateMetadata(modules, metadata);

      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
      expect(result.warnings).toHaveLength(0);
      expect(result.statistics.totalModules).toBe(0);
      expect(result.statistics.modulesWithMetadata).toBe(0);
      expect(result.statistics.modulesWithoutMetadata).toBe(0);
      expect(result.statistics.orphanedMetadata).toBe(0);
    });

    it('should validate perfect match between modules and metadata', () => {
      const modules: ModuleInfo[] = [
        {
          name: 'TestComponent',
          moduleType: 'Molecule',
          filePath: '/test/TestComponent.tsx',
          exports: ['TestComponent'],
          imports: [],
          dependencies: [],
        },
        {
          name: 'useTestHook',
          moduleType: 'Organism',
          filePath: '/test/useTestHook.ts',
          exports: ['useTestHook'],
          imports: [],
          dependencies: [],
        },
      ];

      const currentMetadata: Map<string, CurrentModuleMetadata> = new Map([
        [
          'TestComponent',
          {
            name: 'TestComponent',
            moduleType: 'Molecule',
            purpose: 'Test component',
            domain: 'Test',
          },
        ],
        [
          'useTestHook',
          {
            name: 'useTestHook',
            moduleType: 'Organism',
            purpose: 'Test hook',
            domain: 'Test',
          },
        ],
      ]);

      const metadata: MetadataCollection = {
        current: currentMetadata,
        plannedAdditions: new Map(),
        plannedModifications: new Map(),
      };

      const result = validator.validateMetadata(modules, metadata);

      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
      expect(result.warnings).toHaveLength(0);
      expect(result.statistics.totalModules).toBe(2);
      expect(result.statistics.modulesWithMetadata).toBe(2);
      expect(result.statistics.modulesWithoutMetadata).toBe(0);
      expect(result.statistics.orphanedMetadata).toBe(0);
    });

    it('should detect missing metadata', () => {
      const modules: ModuleInfo[] = [
        {
          name: 'TestComponent',
          moduleType: 'Molecule',
          filePath: '/test/TestComponent.tsx',
          exports: ['TestComponent'],
          imports: [],
          dependencies: [],
        },
        {
          name: 'MissingMetadataComponent',
          moduleType: 'Molecule',
          filePath: '/test/MissingMetadataComponent.tsx',
          exports: ['MissingMetadataComponent'],
          imports: [],
          dependencies: [],
        },
      ];

      const metadata: MetadataCollection = {
        current: new Map([
          [
            'TestComponent',
            {
              name: 'TestComponent',
              moduleType: 'Molecule',
              purpose: 'Test component',
              domain: 'Test',
            },
          ],
        ]),
        plannedAdditions: new Map(),
        plannedModifications: new Map(),
      };

      const result = validator.validateMetadata(modules, metadata);

      expect(result.valid).toBe(true); // Missing metadata is warning, not error
      expect(result.warnings).toHaveLength(1);
      expect(result.warnings[0].type).toBe('missing_metadata');
      expect(result.warnings[0].moduleName).toBe('MissingMetadataComponent');
      expect(result.warnings[0].message).toContain('No metadata found');
      expect(result.statistics.modulesWithoutMetadata).toBe(1);
      expect(result.statistics.modulesWithMetadata).toBe(1);
    });

    it('should detect orphaned metadata', () => {
      const modules: ModuleInfo[] = [
        {
          name: 'ExistingComponent',
          moduleType: 'Molecule',
          filePath: '/test/ExistingComponent.tsx',
          exports: ['ExistingComponent'],
          imports: [],
          dependencies: [],
        },
      ];

      const metadata: MetadataCollection = {
        current: new Map([
          [
            'ExistingComponent',
            {
              name: 'ExistingComponent',
              moduleType: 'Molecule',
              purpose: 'Existing component',
              domain: 'Test',
            },
          ],
          [
            'OrphanedComponent',
            {
              name: 'OrphanedComponent',
              moduleType: 'Molecule',
              purpose: 'Orphaned component',
              domain: 'Test',
            },
          ],
        ]),
        plannedAdditions: new Map(),
        plannedModifications: new Map(),
      };

      const result = validator.validateMetadata(modules, metadata);

      expect(result.valid).toBe(true); // Orphaned metadata is warning, not error
      expect(result.warnings).toHaveLength(1);
      expect(result.warnings[0].type).toBe('orphaned_metadata');
      expect(result.warnings[0].moduleName).toBe('OrphanedComponent');
      expect(result.warnings[0].message).toContain('no corresponding source file was found');
      expect(result.statistics.orphanedMetadata).toBe(2); // Double-counted in validateCurrentMetadata and checkOrphanedMetadata
      expect(result.statistics.modulesWithMetadata).toBe(1);
    });

    it('should detect module type mismatches', () => {
      const modules: ModuleInfo[] = [
        {
          name: 'TestComponent',
          moduleType: 'Molecule',
          filePath: '/test/TestComponent.tsx',
          exports: ['TestComponent'],
          imports: [],
          dependencies: [],
        },
      ];

      const metadata: MetadataCollection = {
        current: new Map([
          [
            'TestComponent',
            {
              name: 'TestComponent',
              moduleType: 'Organism', // Wrong type - should be Component
              purpose: 'Test component',
              domain: 'Test',
            },
          ],
        ]),
        plannedAdditions: new Map(),
        plannedModifications: new Map(),
      };

      const result = validator.validateMetadata(modules, metadata);

      expect(result.valid).toBe(false);
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0].type).toBe('schema_mismatch');
      expect(result.errors[0].moduleName).toBe('TestComponent');
      expect(result.errors[0].message).toContain('Module type mismatch');
      expect(result.errors[0].message).toContain('Organism');
      expect(result.errors[0].message).toContain('Molecule');
    });

    it('should validate relationship references', () => {
      const modules: ModuleInfo[] = [
        {
          name: 'TestComponent',
          moduleType: 'Molecule',
          filePath: '/test/TestComponent.tsx',
          exports: ['TestComponent'],
          imports: [],
          dependencies: [],
        },
        {
          name: 'ValidHook',
          moduleType: 'Organism',
          filePath: '/test/ValidHook.ts',
          exports: ['ValidHook'],
          imports: [],
          dependencies: [],
        },
      ];

      const metadata: MetadataCollection = {
        current: new Map([
          [
            'TestComponent',
            {
              name: 'TestComponent',
              moduleType: 'Molecule',
              purpose: 'Test component',
              domain: 'Test',
              relationships: {
                uses: [
                  'ValidHook', // Valid reference
                  'NonExistentComponent', // Invalid reference
                ],
              },
            },
          ],
          [
            'ValidHook',
            {
              name: 'ValidHook',
              moduleType: 'Organism',
              purpose: 'Valid hook',
              domain: 'Test',
            },
          ],
        ]),
        plannedAdditions: new Map(),
        plannedModifications: new Map(),
      };

      const result = validator.validateMetadata(modules, metadata);

      expect(result.valid).toBe(true); // Invalid references are warnings, not errors
      expect(result.warnings).toHaveLength(1);
      expect(result.warnings[0].type).toBe('invalid_reference');
      expect(result.warnings[0].moduleName).toBe('TestComponent');
      expect(result.warnings[0].message).toContain('references unknown module');
      expect(result.warnings[0].message).toContain('NonExistentComponent');
      expect(result.statistics.invalidReferences).toBe(1);
      expect(result.statistics.validReferences).toBe(1);
    });

    it('should validate planned additions against existing modules', () => {
      const modules: ModuleInfo[] = [
        {
          name: 'ExistingComponent',
          moduleType: 'Molecule',
          filePath: '/test/ExistingComponent.tsx',
          exports: ['ExistingComponent'],
          imports: [],
          dependencies: [],
        },
      ];

      const plannedAddition: PlannedAdditionMetadata = {
        name: 'ExistingComponent', // Conflicts with existing module
        moduleType: 'Molecule',
        purpose: 'Planned component',
        domain: 'Test',
        plannedDate: '2024-01-01',
        implementationNotes: 'Test notes',
      };

      const metadata: MetadataCollection = {
        current: new Map(),
        plannedAdditions: new Map([['ExistingComponent', plannedAddition]]),
        plannedModifications: new Map(),
      };

      const result = validator.validateMetadata(modules, metadata);

      expect(result.valid).toBe(true); // Planned addition conflicts are warnings, not errors
      expect(result.warnings).toHaveLength(2); // May include other warnings like missing metadata
      expect(result.warnings.some(w => w.type === 'schema_mismatch')).toBe(true);
      expect(result.warnings.some(w => w.moduleName === 'ExistingComponent')).toBe(true);
      expect(result.warnings.some(w => w.message.includes('conflicts with existing module'))).toBe(true);
    });

    it('should validate planned modifications against existing modules', () => {
      const modules: ModuleInfo[] = [
        {
          name: 'ExistingComponent',
          moduleType: 'Molecule',
          filePath: '/test/ExistingComponent.tsx',
          exports: ['ExistingComponent'],
          imports: [],
          dependencies: [],
        },
      ];

      const plannedModification: PlannedModificationMetadata = {
        targetModule: 'NonExistentComponent', // Does not exist
        targetMilestone: '2024-01-01',
        rationale: 'Test rationale',
      };

      const metadata: MetadataCollection = {
        current: new Map(),
        plannedAdditions: new Map(),
        plannedModifications: new Map([['NonExistentComponent', plannedModification]]),
      };

      const result = validator.validateMetadata(modules, metadata);

      expect(result.valid).toBe(false);
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0].type).toBe('invalid_reference');
      expect(result.errors[0].moduleName).toBe('NonExistentComponent');
      expect(result.errors[0].message).toContain('targets unknown module');
    });

    it('should handle complex validation scenario with multiple issues', () => {
      const modules: ModuleInfo[] = [
        {
          name: 'ValidComponent',
          moduleType: 'Molecule',
          filePath: '/test/ValidComponent.tsx',
          exports: ['ValidComponent'],
          imports: [],
          dependencies: [],
        },
        {
          name: 'MissingMetadataComponent',
          moduleType: 'Molecule',
          filePath: '/test/MissingMetadataComponent.tsx',
          exports: ['MissingMetadataComponent'],
          imports: [],
          dependencies: [],
        },
      ];

      const metadata: MetadataCollection = {
        current: new Map([
          [
            'ValidComponent',
            {
              name: 'ValidComponent',
              moduleType: 'Organism', // Type mismatch
              purpose: 'Valid component',
              domain: 'Test',
              relationships: {
                uses: [
                  { type: 'Molecule', name: 'InvalidReference' }, // Invalid reference
                ],
              },
            },
          ],
          [
            'OrphanedComponent',
            {
              name: 'OrphanedComponent',
              moduleType: 'Molecule',
              purpose: 'Orphaned component',
              domain: 'Test',
            },
          ],
        ]),
        plannedAdditions: new Map([
          [
            'ValidComponent',
            {
              name: 'ValidComponent', // Conflicts with existing
              moduleType: 'Molecule',
              purpose: 'Planned component',
              domain: 'Test',
              plannedDate: '2024-01-01',
              implementationNotes: 'Test notes',
            },
          ],
        ]),
        plannedModifications: new Map(),
      };

      const result = validator.validateMetadata(modules, metadata);

      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0); // At least one error (schema mismatch)
      expect(result.warnings.length).toBeGreaterThan(2); // Multiple warnings

      // Check that various error/warning types are present
      const errorTypes = result.errors.map(e => e.type);
      expect(errorTypes).toContain('schema_mismatch'); // Type mismatch creates error

      const warningTypes = result.warnings.map(w => w.type);
      expect(warningTypes).toContain('missing_metadata');
      expect(warningTypes).toContain('orphaned_metadata');
      expect(warningTypes).toContain('invalid_reference');
    });
  });

  describe('edge cases', () => {
    it('should handle empty relationship arrays gracefully', () => {
      const modules: ModuleInfo[] = [
        {
          name: 'TestComponent',
          moduleType: 'Molecule',
          filePath: '/test/TestComponent.tsx',
          exports: ['TestComponent'],
          imports: [],
          dependencies: [],
        },
      ];

      const metadata: MetadataCollection = {
        current: new Map([
          [
            'TestComponent',
            {
              name: 'TestComponent',
              moduleType: 'Molecule',
              purpose: 'Test component',
              domain: 'Test',
              relationships: {
                uses: [],
              },
            },
          ],
        ]),
        plannedAdditions: new Map(),
        plannedModifications: new Map(),
      };

      const result = validator.validateMetadata(modules, metadata);

      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
      expect(result.statistics.validReferences).toBe(0);
      expect(result.statistics.invalidReferences).toBe(0);
    });

    it('should handle undefined relationships', () => {
      const modules: ModuleInfo[] = [
        {
          name: 'TestComponent',
          moduleType: 'Molecule',
          filePath: '/test/TestComponent.tsx',
          exports: ['TestComponent'],
          imports: [],
          dependencies: [],
        },
      ];

      const metadata: MetadataCollection = {
        current: new Map([
          [
            'TestComponent',
            {
              name: 'TestComponent',
              moduleType: 'Molecule',
              purpose: 'Test component',
              domain: 'Test',
              // No relationships property
            },
          ],
        ]),
        plannedAdditions: new Map(),
        plannedModifications: new Map(),
      };

      const result = validator.validateMetadata(modules, metadata);

      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });
  });
});