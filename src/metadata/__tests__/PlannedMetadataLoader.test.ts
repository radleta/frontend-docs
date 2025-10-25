import { describe, it, expect, beforeEach, vi, type MockedFunction } from 'vitest';
import { PlannedMetadataLoader } from '../PlannedMetadataLoader.js';
import { MetadataReader } from '../reader.js';
import { ComponentMetadata } from '../../types/atomic.js';
import { PlannedAdditionMetadata, PlannedModificationMetadata } from '../schemas.js';
import { getLogger, type Logger } from '../../utils/logger.js';

// Mock the MetadataReader
vi.mock('../reader.js');
vi.mock('../../utils/logger.js');

describe('PlannedMetadataLoader', () => {
  let loader: PlannedMetadataLoader;
  let mockMetadataReader: MetadataReader;
  let mockReadAllMetadata: MockedFunction<MetadataReader['readAllMetadata']>;
  let mockLogger: Logger;

  beforeEach(() => {
    vi.clearAllMocks();

    mockLogger = {
      level: 'normal',
      startTime: Date.now(),
      setLevel: vi.fn(),
      shouldLog: vi.fn().mockReturnValue(true),
      formatMessage: vi.fn(),
      info: vi.fn(),
      debug: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      success: vi.fn(),
      verbose: vi.fn(),
      progress: vi.fn(),
      progressComplete: vi.fn(),
      progressFailed: vi.fn(),
    } as unknown as Logger;

    mockReadAllMetadata = vi.fn();

    mockMetadataReader = {
      readAllMetadata: mockReadAllMetadata,
      logger: mockLogger,
      readCurrentMetadata: vi.fn(),
      readPlannedAdditions: vi.fn(),
      readPlannedModifications: vi.fn(),
      validateSchema: vi.fn(),
    } as unknown as MetadataReader;

    (getLogger as MockedFunction<typeof getLogger>).mockReturnValue(mockLogger);

    loader = new PlannedMetadataLoader(mockMetadataReader, mockLogger);
  });

  describe('loadAndMerge', () => {
    it('should successfully merge current and planned metadata', async () => {
      // Arrange
      const currentMetadata = new Map([
        ['button', {
          id: 'button',
          name: 'Button',
          moduleType: 'Atom',
          filePath: 'src/common/Button.tsx',
          status: 'current',
        } as ComponentMetadata],
        ['modal', {
          id: 'modal',
          name: 'Modal',
          moduleType: 'Molecule',
          filePath: 'src/common/Modal.tsx',
          status: 'current',
        } as ComponentMetadata],
      ]);

      const plannedAdditions = new Map([
        ['confirm-modal', {
          id: 'confirm-modal',
          name: 'Confirmation Modal',
          moduleType: 'Molecule',
          filePath: 'src/common/ConfirmModal.tsx',
          targetMilestone: 'v2.0',
        } as PlannedAdditionMetadata],
      ]);

      const plannedModifications = new Map([
        ['button_v2', {
          targetModule: 'button',
          targetMilestone: 'v2.0',
          rationale: 'Add accessibility features',
          additions: {
            businessRules: ['Must have ARIA labels'],
          },
          modifications: {
            purpose: 'Enhanced accessible button component',
          },
        } as PlannedModificationMetadata],
      ]);

      mockReadAllMetadata.mockResolvedValue({
        metadata: {
          current: currentMetadata,
          plannedAdditions,
          plannedModifications,
        },
        errors: [],
        statistics: {
          currentFiles: 2,
          plannedAdditionFiles: 1,
          plannedModificationFiles: 1,
          totalFiles: 4,
          validFiles: 4,
          invalidFiles: 0,
        },
      });

      // Act
      const result = await loader.loadAndMerge({
        metadataDir: 'test-metadata',
        includeValidation: true,
      });

      // Assert
      expect(result.success).toBe(true);
      expect(result.conflicts).toHaveLength(0);
      expect(result.mergedComponents).toHaveLength(3);
      expect(result.statistics.currentComponents).toBe(2);
      expect(result.statistics.plannedAdditions).toBe(1);
      expect(result.statistics.plannedModifications).toBe(1);
      expect(result.statistics.totalMerged).toBe(3);

      // Check current components have correct status
      const currentComponents = result.mergedComponents.filter(c => c.status === 'current');
      expect(currentComponents).toHaveLength(2);

      // Check planned components have correct status
      const plannedComponents = result.mergedComponents.filter(c => c.status === 'planned');
      expect(plannedComponents).toHaveLength(1);
      expect(plannedComponents[0]!.id).toBe('confirm-modal');

      // Check that modification was applied to button
      const modifiedButton = result.mergedComponents.find(c => c.id === 'button');
      expect(modifiedButton).toBeDefined();
      if (modifiedButton) {
        expect(modifiedButton.purpose).toBe('Enhanced accessible button component');
        expect(modifiedButton.businessRules).toContain('Must have ARIA labels');
      }
    });

    it('should detect ID collision conflicts', async () => {
      // Arrange
      const currentMetadata = new Map([
        ['button', {
          id: 'button',
          name: 'Button',
          moduleType: 'Atom',
          filePath: 'src/common/Button.tsx',
        } as ComponentMetadata],
      ]);

      const plannedAdditions = new Map([
        ['button-conflict', {
          id: 'button', // Same ID as existing component
          name: 'New Button',
          moduleType: 'Atom',
          filePath: 'src/new/Button.tsx',
          targetMilestone: 'v2.0',
        } as PlannedAdditionMetadata],
      ]);

      mockReadAllMetadata.mockResolvedValue({
        metadata: {
          current: currentMetadata,
          plannedAdditions,
          plannedModifications: new Map(),
        },
        errors: [],
        statistics: {
          currentFiles: 1,
          plannedAdditionFiles: 1,
          plannedModificationFiles: 0,
          totalFiles: 2,
          validFiles: 2,
          invalidFiles: 0,
        },
      });

      // Act
      const result = await loader.loadAndMerge({
        metadataDir: 'test-metadata',
        includeValidation: true,
      });

      // Assert
      expect(result.success).toBe(false);
      expect(result.conflicts).toHaveLength(1);
      expect(result.conflicts[0]!.type).toBe('id_collision');
      expect(result.conflicts[0]!.affectedComponent).toBe('button');
      expect(result.mergedComponents).toHaveLength(1); // Only original button
    });

    it('should detect missing modification target conflicts', async () => {
      // Arrange
      const currentMetadata = new Map([
        ['button', {
          id: 'button',
          name: 'Button',
          moduleType: 'Atom',
          filePath: 'src/common/Button.tsx',
        } as ComponentMetadata],
      ]);

      const plannedModifications = new Map([
        ['nonexistent_mod', {
          targetModule: 'nonexistent-component',
          targetMilestone: 'v2.0',
          rationale: 'Update nonexistent component',
          modifications: {
            purpose: 'Updated purpose',
          },
        } as PlannedModificationMetadata],
      ]);

      mockReadAllMetadata.mockResolvedValue({
        metadata: {
          current: currentMetadata,
          plannedAdditions: new Map(),
          plannedModifications,
        },
        errors: [],
        statistics: {
          currentFiles: 1,
          plannedAdditionFiles: 0,
          plannedModificationFiles: 1,
          totalFiles: 2,
          validFiles: 2,
          invalidFiles: 0,
        },
      });

      // Act
      const result = await loader.loadAndMerge({
        metadataDir: 'test-metadata',
        includeValidation: true,
      });

      // Assert
      expect(result.success).toBe(false);
      expect(result.conflicts).toHaveLength(1);
      expect(result.conflicts[0]!.type).toBe('schema_mismatch');
      expect(result.conflicts[0]!.affectedComponent).toBe('nonexistent-component');
      expect(result.conflicts[0]!.message).toContain('target component');
    });

    it('should apply delta modifications correctly', async () => {
      // Arrange
      const currentMetadata = new Map([
        ['form', {
          id: 'form',
          name: 'Form',
          moduleType: 'Organism',
          filePath: 'src/common/Form.tsx',
          relationships: {
            uses: ['button', 'input'],
          },
          businessRules: ['Must validate inputs'],
        } as ComponentMetadata],
        ['button', {
          id: 'button',
          name: 'Button',
          moduleType: 'Atom',
          filePath: 'src/common/Button.tsx',
        } as ComponentMetadata],
        ['input', {
          id: 'input',
          name: 'Input',
          moduleType: 'Atom',
          filePath: 'src/common/Input.tsx',
        } as ComponentMetadata],
        ['validator', {
          id: 'validator',
          name: 'Validator',
          moduleType: 'Atom',
          filePath: 'src/utils/Validator.tsx',
        } as ComponentMetadata],
      ]);

      const plannedModifications = new Map([
        ['form_enhancement', {
          targetModule: 'form',
          targetMilestone: 'v2.0',
          rationale: 'Add new validation features',
          additions: {
            relationships: {
              uses: ['validator'],
            },
            businessRules: ['Must support async validation'],
          },
          modifications: {
            purpose: 'Enhanced form with async validation',
          },
          removals: {
            businessRules: ['Must validate inputs'],
          },
        } as PlannedModificationMetadata],
      ]);

      mockReadAllMetadata.mockResolvedValue({
        metadata: {
          current: currentMetadata,
          plannedAdditions: new Map(),
          plannedModifications,
        },
        errors: [],
        statistics: {
          currentFiles: 4,
          plannedAdditionFiles: 0,
          plannedModificationFiles: 1,
          totalFiles: 5,
          validFiles: 5,
          invalidFiles: 0,
        },
      });

      // Act
      const result = await loader.loadAndMerge({
        metadataDir: 'test-metadata',
        includeValidation: true,
      });

      // Assert
      expect(result.success).toBe(true);
      expect(result.conflicts).toHaveLength(0);

      const modifiedForm = result.mergedComponents.find(c => c.id === 'form');
      expect(modifiedForm).toBeDefined();
      if (modifiedForm) {
        expect(modifiedForm.purpose).toBe('Enhanced form with async validation');
        expect(modifiedForm.relationships?.uses).toEqual(['button', 'input', 'validator']);
        expect(modifiedForm.businessRules).toEqual(['Must support async validation']);
      }
    });

    it('should verify relationship integrity and detect circular dependencies', async () => {
      // Arrange
      const currentMetadata = new Map([
        ['comp-a', {
          id: 'comp-a',
          name: 'Component A',
          moduleType: 'Atom',
          filePath: 'src/CompA.tsx',
          relationships: {
            uses: ['comp-b'],
          },
        } as ComponentMetadata],
        ['comp-b', {
          id: 'comp-b',
          name: 'Component B',
          moduleType: 'Atom',
          filePath: 'src/CompB.tsx',
        } as ComponentMetadata],
      ]);

      const plannedModifications = new Map([
        ['circular_ref', {
          targetModule: 'comp-b',
          targetMilestone: 'v2.0',
          rationale: 'Create circular dependency',
          additions: {
            relationships: {
              uses: ['comp-a'], // This creates A -> B -> A cycle
            },
          },
        } as PlannedModificationMetadata],
      ]);

      mockReadAllMetadata.mockResolvedValue({
        metadata: {
          current: currentMetadata,
          plannedAdditions: new Map(),
          plannedModifications,
        },
        errors: [],
        statistics: {
          currentFiles: 2,
          plannedAdditionFiles: 0,
          plannedModificationFiles: 1,
          totalFiles: 3,
          validFiles: 3,
          invalidFiles: 0,
        },
      });

      // Act
      const result = await loader.loadAndMerge({
        metadataDir: 'test-metadata',
        includeValidation: true,
      });

      // Assert
      expect(result.success).toBe(false);
      expect(result.conflicts.some(c => c.message.includes('Circular dependency'))).toBe(true);
    });

    it('should handle empty planned directories gracefully', async () => {
      // Arrange
      const currentMetadata = new Map([
        ['button', {
          id: 'button',
          name: 'Button',
          moduleType: 'Atom',
          filePath: 'src/common/Button.tsx',
        } as ComponentMetadata],
      ]);

      mockReadAllMetadata.mockResolvedValue({
        metadata: {
          current: currentMetadata,
          plannedAdditions: new Map(),
          plannedModifications: new Map(),
        },
        errors: [],
        statistics: {
          currentFiles: 1,
          plannedAdditionFiles: 0,
          plannedModificationFiles: 0,
          totalFiles: 1,
          validFiles: 1,
          invalidFiles: 0,
        },
      });

      // Act
      const result = await loader.loadAndMerge({
        metadataDir: 'test-metadata',
        includeValidation: true,
      });

      // Assert
      expect(result.success).toBe(true);
      expect(result.conflicts).toHaveLength(0);
      expect(result.mergedComponents).toHaveLength(1);
      expect(result.statistics.plannedAdditions).toBe(0);
      expect(result.statistics.plannedModifications).toBe(0);
    });

    it('should handle metadata reading errors gracefully', async () => {
      // Arrange
      mockReadAllMetadata.mockRejectedValue(new Error('Failed to read metadata'));

      // Act
      const result = await loader.loadAndMerge({
        metadataDir: 'invalid-metadata',
        includeValidation: true,
      });

      // Assert
      expect(result.success).toBe(false);
      expect(result.conflicts).toHaveLength(1);
      expect(result.conflicts[0]!.type).toBe('schema_mismatch');
      expect(result.conflicts[0]!.message).toContain('Failed to read metadata');
      expect(result.mergedComponents).toHaveLength(0);
    });
  });
});