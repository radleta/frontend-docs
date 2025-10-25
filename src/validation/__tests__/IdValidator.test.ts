import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { IdValidator } from '../IdValidator.js';
import { ComponentMetadata } from '../../types/atomic.js';
import { FileSystemUtils } from '../../utils/fileSystem.js';
import { MetadataManager } from '../../metadata/MetadataManager.js';

// Mock dependencies
vi.mock('../../utils/fileSystem.js');
vi.mock('../../metadata/MetadataManager.js');

const mockFileSystemUtils = vi.mocked(FileSystemUtils);

// Create a mock instance for MetadataManager
const mockLoadMetadata = vi.fn();
const MockMetadataManager = vi.mocked(MetadataManager);

MockMetadataManager.mockImplementation(() => ({
  metadataBaseDir: 'test-metadata',
  loadMetadata: mockLoadMetadata,
  getMetadataPath: vi.fn(),
  saveMetadata: vi.fn(),
  loadMetadataForSource: vi.fn(),
  saveMetadataForSource: vi.fn(),
}) as unknown as MetadataManager);

describe('IdValidator', () => {
  let validator: IdValidator;

  const createTestMetadata = (overrides: Partial<ComponentMetadata> = {}): ComponentMetadata => ({
    id: 'test-component',
    name: 'TestComponent',
    moduleType: 'Atom',
    filePath: 'src/components/TestComponent.tsx',
    ...overrides,
  });

  beforeEach(() => {
    vi.clearAllMocks();

    // Setup default mocks
    mockFileSystemUtils.exists.mockResolvedValue(true);
    mockFileSystemUtils.listFiles.mockResolvedValue([]);
    mockLoadMetadata.mockResolvedValue(null);

    // Create validator after mocks are set up
    validator = new IdValidator();
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe('constructor', () => {
    it('should create validator with default metadata directory', () => {
      const defaultValidator = new IdValidator();
      expect(defaultValidator).toBeInstanceOf(IdValidator);
    });

    it('should create validator with custom metadata directory', () => {
      const customValidator = new IdValidator('custom-metadata');
      expect(customValidator).toBeInstanceOf(IdValidator);
    });
  });

  describe('validateUniqueness', () => {
    it('should pass validation when all IDs are unique', () => {
      const metadata1 = createTestMetadata({ id: 'button', name: 'Button' });
      const metadata2 = createTestMetadata({ id: 'input', name: 'Input' });
      const metadataMap = new Map([
        ['file1', metadata1],
        ['file2', metadata2],
      ]);

      const errors = validator.validateUniqueness(metadataMap);

      expect(errors).toHaveLength(0);
    });

    it('should detect duplicate IDs and return errors for all duplicates', () => {
      const metadata1 = createTestMetadata({
        id: 'button',
        name: 'Button1',
        filePath: 'src/components/Button1.tsx'
      });
      const metadata2 = createTestMetadata({
        id: 'button',
        name: 'Button2',
        filePath: 'src/components/Button2.tsx'
      });
      const metadataMap = new Map([
        ['file1', metadata1],
        ['file2', metadata2],
      ]);

      const errors = validator.validateUniqueness(metadataMap);

      expect(errors).toHaveLength(2);
      expect(errors[0]!).toMatchObject({
        type: 'invalid_reference',
        moduleName: 'Button1',
        severity: 'error',
      });
      expect(errors[0]!.message).toContain("Duplicate ID 'button'");
      expect(errors[0]!.message).toContain('src/components/Button1.tsx, src/components/Button2.tsx');
      expect(errors[1]!).toMatchObject({
        type: 'invalid_reference',
        moduleName: 'Button2',
        severity: 'error',
      });
    });

    it('should handle multiple sets of duplicate IDs', () => {
      const metadata1 = createTestMetadata({ id: 'button', name: 'Button1' });
      const metadata2 = createTestMetadata({ id: 'button', name: 'Button2' });
      const metadata3 = createTestMetadata({ id: 'input', name: 'Input1' });
      const metadata4 = createTestMetadata({ id: 'input', name: 'Input2' });
      const metadataMap = new Map([
        ['file1', metadata1],
        ['file2', metadata2],
        ['file3', metadata3],
        ['file4', metadata4],
      ]);

      const errors = validator.validateUniqueness(metadataMap);

      expect(errors).toHaveLength(4);
      // Should have errors for both button and input duplicates
      const buttonErrors = errors.filter(e => e.message.includes("'button'"));
      const inputErrors = errors.filter(e => e.message.includes("'input'"));
      expect(buttonErrors).toHaveLength(2);
      expect(inputErrors).toHaveLength(2);
    });
  });

  describe('validateKebabCase', () => {
    it('should pass validation for valid kebab-case IDs', () => {
      const validIds = [
        'button',
        'nav-item',
        'sidebar-component',
        'user-profile-card',
        'button2',
        'nav-item-2',
        'a',
        'z9',
      ];

      const metadataMap = new Map(
        validIds.map((id, index) => [
          `file${index}`,
          createTestMetadata({ id, name: `Component${index}` }),
        ])
      );

      const errors = validator.validateKebabCase(metadataMap);

      expect(errors).toHaveLength(0);
    });

    it('should detect invalid kebab-case formats and return warnings', () => {
      const invalidCases = [
        { id: 'Button', name: 'uppercase start' },
        { id: 'nav_item', name: 'underscore' },
        { id: 'nav item', name: 'space' },
        { id: 'nav-Item', name: 'uppercase after hyphen' },
        { id: 'nav--item', name: 'double hyphen' },
        { id: '-nav-item', name: 'leading hyphen' },
        { id: 'nav-item-', name: 'trailing hyphen' },
        { id: '9button', name: 'number start' },
        { id: 'nav.item', name: 'dot separator' },
        { id: '', name: 'empty string' },
      ];

      const metadataMap = new Map(
        invalidCases.map((testCase, index) => [
          `file${index}`,
          createTestMetadata({ id: testCase.id, name: `Component${index}` }),
        ])
      );

      const errors = validator.validateKebabCase(metadataMap);

      expect(errors).toHaveLength(invalidCases.length);
      errors.forEach((error, index) => {
        expect(error).toMatchObject({
          type: 'schema_mismatch',
          moduleName: `Component${index}`,
          severity: 'warning',
        });
        expect(error.message).toContain(invalidCases[index]!.id);
        expect(error.message).toContain('kebab-case');
      });
    });
  });

  describe('validateReferences', () => {
    it('should pass validation when all references exist', () => {
      const metadata1 = createTestMetadata({
        id: 'button',
        name: 'Button',
        relationships: { uses: ['icon', 'text'] }
      });
      const metadata2 = createTestMetadata({
        id: 'icon',
        name: 'Icon'
      });
      const metadata3 = createTestMetadata({
        id: 'text',
        name: 'Text'
      });
      const metadata4 = createTestMetadata({
        id: 'page',
        name: 'Page',
        navigation: { linksTo: ['home-page', 'settings-page'] }
      });
      const metadata5 = createTestMetadata({
        id: 'home-page',
        name: 'HomePage'
      });
      const metadata6 = createTestMetadata({
        id: 'settings-page',
        name: 'SettingsPage'
      });

      const metadataMap = new Map([
        ['file1', metadata1],
        ['file2', metadata2],
        ['file3', metadata3],
        ['file4', metadata4],
        ['file5', metadata5],
        ['file6', metadata6],
      ]);

      const errors = validator.validateReferences(metadataMap);

      expect(errors).toHaveLength(0);
    });

    it('should detect missing references in relationships.uses', () => {
      const metadata = createTestMetadata({
        id: 'button',
        name: 'Button',
        filePath: 'src/Button.tsx',
        relationships: { uses: ['missing-icon', 'existing-text'] }
      });
      const existingMetadata = createTestMetadata({
        id: 'existing-text',
        name: 'ExistingText'
      });

      const metadataMap = new Map([
        ['file1', metadata],
        ['file2', existingMetadata],
      ]);

      const errors = validator.validateReferences(metadataMap);

      expect(errors).toHaveLength(1);
      expect(errors[0]!).toMatchObject({
        type: 'invalid_reference',
        filePath: 'src/Button.tsx',
        moduleName: 'Button',
        severity: 'error',
      });
      expect(errors[0]!.message).toContain("references unknown component ID 'missing-icon'");
      expect(errors[0]!.message).toContain('relationships.uses');
    });

    it('should detect missing references in navigation.linksTo', () => {
      const metadata = createTestMetadata({
        id: 'nav',
        name: 'Navigation',
        filePath: 'src/Navigation.tsx',
        navigation: { linksTo: ['missing-page', 'existing-page'] }
      });
      const existingMetadata = createTestMetadata({
        id: 'existing-page',
        name: 'ExistingPage'
      });

      const metadataMap = new Map([
        ['file1', metadata],
        ['file2', existingMetadata],
      ]);

      const errors = validator.validateReferences(metadataMap);

      expect(errors).toHaveLength(1);
      expect(errors[0]!).toMatchObject({
        type: 'invalid_reference',
        filePath: 'src/Navigation.tsx',
        moduleName: 'Navigation',
        severity: 'error',
      });
      expect(errors[0]!.message).toContain("references unknown component ID 'missing-page'");
      expect(errors[0]!.message).toContain('navigation.linksTo');
    });

    it('should detect multiple missing references across components', () => {
      const metadata1 = createTestMetadata({
        id: 'button',
        name: 'Button',
        relationships: { uses: ['missing1', 'missing2'] }
      });
      const metadata2 = createTestMetadata({
        id: 'nav',
        name: 'Navigation',
        navigation: { linksTo: ['missing3'] }
      });

      const metadataMap = new Map([
        ['file1', metadata1],
        ['file2', metadata2],
      ]);

      const errors = validator.validateReferences(metadataMap);

      expect(errors).toHaveLength(3);
      expect(errors.some(e => e.message.includes('missing1'))).toBe(true);
      expect(errors.some(e => e.message.includes('missing2'))).toBe(true);
      expect(errors.some(e => e.message.includes('missing3'))).toBe(true);
    });

    it('should handle components with no relationships or navigation', () => {
      const metadata = createTestMetadata({ id: 'simple', name: 'Simple' });
      const metadataMap = new Map([['file1', metadata]]);

      const errors = validator.validateReferences(metadataMap);

      expect(errors).toHaveLength(0);
    });

    it('should handle empty relationships and navigation arrays', () => {
      const metadata = createTestMetadata({
        id: 'empty',
        name: 'Empty',
        relationships: { uses: [] },
        navigation: { linksTo: [] }
      });
      const metadataMap = new Map([['file1', metadata]]);

      const errors = validator.validateReferences(metadataMap);

      expect(errors).toHaveLength(0);
    });
  });

  describe('validateAllIds integration', () => {
    it('should return valid result when no metadata files exist', async () => {
      mockFileSystemUtils.exists.mockResolvedValue(false);

      const result = await validator.validateAllIds();

      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
      expect(result.warnings).toHaveLength(0);
      expect(result.statistics.totalModules).toBe(0);
    });

    it('should handle file system errors gracefully', async () => {
      mockFileSystemUtils.exists.mockRejectedValue(new Error('File system error'));

      const result = await validator.validateAllIds();

      expect(result.valid).toBe(false);
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0]!.message).toContain('Failed to validate IDs');
      expect(result.errors[0]!.message).toContain('File system error');
    });

    it('should process comprehensive validation scenarios correctly', () => {
      // Test the complete validation pipeline with comprehensive test data
      const metadataMap = new Map([
        ['valid1', createTestMetadata({ id: 'valid-button', name: 'Button' })],
        ['valid2', createTestMetadata({ id: 'valid-input', name: 'Input' })],
        ['invalid-format', createTestMetadata({ id: 'INVALID-FORMAT', name: 'InvalidComponent' })],
        ['missing-ref', createTestMetadata({
          id: 'component-with-missing-ref',
          name: 'ComponentWithMissingRef',
          relationships: { uses: ['non-existent-component'] }
        })],
        ['duplicate1', createTestMetadata({ id: 'duplicate-id', name: 'Duplicate1' })],
        ['duplicate2', createTestMetadata({ id: 'duplicate-id', name: 'Duplicate2' })],
      ]);

      // Test all validation methods work together
      const uniquenessErrors = validator.validateUniqueness(metadataMap);
      const formatErrors = validator.validateKebabCase(metadataMap);
      const referenceErrors = validator.validateReferences(metadataMap);

      // Verify uniqueness validation
      expect(uniquenessErrors.length).toBe(2); // Both duplicates should have errors
      expect(uniquenessErrors.every(e => e.severity === 'error')).toBe(true);

      // Verify format validation
      expect(formatErrors.length).toBe(1); // One invalid format
      expect(formatErrors[0]!.severity).toBe('warning');
      expect(formatErrors[0]!.message).toContain('INVALID-FORMAT');

      // Verify reference validation
      expect(referenceErrors.length).toBe(1); // One missing reference
      expect(referenceErrors[0]!.severity).toBe('error');
      expect(referenceErrors[0]!.message).toContain('non-existent-component');

      // Verify error categorization
      const allErrors = [...uniquenessErrors, ...formatErrors, ...referenceErrors];
      const errors = allErrors.filter(e => e.severity === 'error');
      const warnings = allErrors.filter(e => e.severity === 'warning');

      expect(errors.length).toBe(3); // 2 duplicate + 1 missing ref
      expect(warnings.length).toBe(1); // 1 format warning
    });
  });
});