import { describe, it, expect, beforeEach, vi } from 'vitest';
import { generateCommand } from '@commands/generate';
import { CommandContext } from '@cli/commands';
import { Logger } from '@utils/logger';
import { DocumentationGenerator } from '@generation/DocumentationGenerator';

// Mock the DocumentationGenerator instead of individual components
vi.mock('@generation/DocumentationGenerator', () => ({
  DocumentationGenerator: vi.fn(),
}));

vi.mock('@utils/fileSystem', () => ({
  FileSystemUtils: {
    ensureDirectory: vi.fn(),
    writeFile: vi.fn(),
    exists: vi.fn(),
    readFile: vi.fn(),
  },
}));

describe('generateCommand', () => {
  let mockContext: CommandContext;
  let mockLogger: Logger;

  beforeEach(() => {
    mockLogger = {
      info: vi.fn(),
      success: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      debug: vi.fn(),
    } as Logger;

    mockContext = {
      options: {
        srcDir: '/test/src',
        metadataDir: '/test/metadata',
        outputDir: '/test/output',
        includePlanned: false,
        validate: false,
        verbosity: 'normal',
        parallel: false,
        fastMode: false,
      },
      logger: mockLogger,
    } as CommandContext;
  });

  it('should execute validation-only mode', async () => {
    const mockDocGeneratorInstance = {
      generate: vi.fn().mockResolvedValue({
        success: true,
        markdownContent: '# Test Documentation',
        statistics: {
          totalComponents: 0,
          countsByLevel: new Map(),
          mostReused: [],
          leastReused: [],
          unusedComponents: [],
          filePathCoverage: { totalFiles: 0, withMetadata: 0, percentage: 0 }
        },
      }),
    };

    vi.mocked(DocumentationGenerator).mockImplementation(() => mockDocGeneratorInstance);

    await generateCommand(mockContext);

    expect(mockDocGeneratorInstance.generate).toHaveBeenCalled();
    expect(mockLogger.success).toHaveBeenCalledWith('Atomic design documentation generated successfully');
  });

  it('should handle validation errors gracefully', async () => {
    const mockDocGeneratorInstance = {
      generate: vi.fn().mockResolvedValue({
        success: false,
        validationErrors: [
          {
            type: 'missing_metadata',
            filePath: 'src/TestComponent.tsx',
            moduleName: 'TestComponent',
            message: 'No metadata found',
            severity: 'error',
          },
        ],
      }),
    };

    vi.mocked(DocumentationGenerator).mockImplementation(() => mockDocGeneratorInstance);

    const { FileSystemUtils } = await import('@utils/fileSystem');
    vi.mocked(FileSystemUtils.writeFile).mockResolvedValue();

    await expect(generateCommand(mockContext)).rejects.toThrow('Documentation generation failed due to validation errors');

    expect(mockLogger.error).toHaveBeenCalledWith('Validation failed with 1 errors:');
    expect(mockLogger.error).toHaveBeenCalledWith('  src/TestComponent.tsx: No metadata found');
  });

  it('should skip diagram generation in fast mode', async () => {
    const mockDocGeneratorInstance = {
      generate: vi.fn().mockResolvedValue({
        success: true,
        markdownContent: '# Test Documentation',
        statistics: {
          totalComponents: 5,
          countsByLevel: new Map([['Atom', 2], ['Molecule', 3]]),
          mostReused: [],
          leastReused: [],
          unusedComponents: [],
          filePathCoverage: { totalFiles: 5, withMetadata: 5, percentage: 100 }
        },
      }),
    };

    vi.mocked(DocumentationGenerator).mockImplementation(() => mockDocGeneratorInstance);

    mockContext.options.fastMode = true;

    await generateCommand(mockContext);

    expect(mockDocGeneratorInstance.generate).toHaveBeenCalledWith({
      metadataDir: mockContext.options.metadataDir,
      outputPath: expect.stringContaining('atomic-design-documentation.md'),
      includeValidationSummary: true,
      includeStatistics: false, // Should be false in fast mode
      includeComponentInventory: true,
      includeDiagrams: false, // Should be false in fast mode
      includePlanned: false,
    });
  });

  it('should handle generation errors', async () => {
    const mockDocGeneratorInstance = {
      generate: vi.fn().mockRejectedValue(new Error('Generation failed')),
    };

    vi.mocked(DocumentationGenerator).mockImplementation(() => mockDocGeneratorInstance);

    await expect(generateCommand(mockContext)).rejects.toThrow('Generation failed');

    expect(mockLogger.error).toHaveBeenCalledWith('Atomic design documentation generation failed:', 'Generation failed');
  });

  it('should generate all diagrams when not in fast mode', async () => {
    const mockDocGeneratorInstance = {
      generate: vi.fn().mockResolvedValue({
        success: true,
        markdownContent: '# Test Documentation',
        statistics: {
          totalComponents: 3,
          countsByLevel: new Map([['Atom', 1], ['Molecule', 1], ['Page', 1]]),
          mostReused: [],
          leastReused: [],
          unusedComponents: [],
          filePathCoverage: { totalFiles: 3, withMetadata: 3, percentage: 100 }
        },
        outputPath: '/test/output/atomic-design-documentation.md',
      }),
    };

    vi.mocked(DocumentationGenerator).mockImplementation(() => mockDocGeneratorInstance);

    mockContext.options.fastMode = false;

    await generateCommand(mockContext);

    expect(mockDocGeneratorInstance.generate).toHaveBeenCalledWith({
      metadataDir: mockContext.options.metadataDir,
      outputPath: expect.stringContaining('atomic-design-documentation.md'),
      includeValidationSummary: true,
      includeStatistics: true, // Should be true when not in fast mode
      includeComponentInventory: true,
      includeDiagrams: true, // Should be true when not in fast mode
      includePlanned: false,
    });

    expect(mockLogger.success).toHaveBeenCalledWith('Atomic design documentation generated successfully');
    expect(mockLogger.info).toHaveBeenCalledWith('Generated documentation for 3 components');
  });
});