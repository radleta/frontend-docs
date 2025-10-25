import { describe, it, expect, beforeEach, vi } from 'vitest';
import { initCommand } from '@commands/init';
import { CommandContext } from '@cli/commands';
import { Logger } from '@utils/logger';
import { ComponentMetadata } from '@types/atomic';

// Mock all the dependencies
vi.mock('@metadata/MetadataManager');
vi.mock('@utils/fileSystem');
vi.mock('@utils/stringUtils');
vi.mock('path', () => ({
  default: {
    basename: vi.fn(),
    isAbsolute: vi.fn(),
    resolve: vi.fn(),
    relative: vi.fn(),
    join: vi.fn(),
  },
}));

describe('initCommand', () => {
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
        init: undefined,
        overwrite: false,
        verbosity: 'normal',
      },
      logger: mockLogger,
    } as CommandContext;
  });

  it('should throw error when init option is not provided', async () => {
    await expect(initCommand(mockContext)).rejects.toThrow('Init command requires --init <path> option');
  });

  it('should throw error when file does not exist', async () => {
    const { FileSystemUtils } = await import('@utils/fileSystem');
    const mockFileSystem = vi.mocked(FileSystemUtils);

    mockFileSystem.resolvePath = vi.fn().mockReturnValue('/test/NonExistent.tsx');
    mockFileSystem.exists = vi.fn().mockResolvedValue(false);

    mockContext.options.init = '/test/NonExistent.tsx';

    await expect(initCommand(mockContext)).rejects.toThrow('File does not exist: /test/NonExistent.tsx');
  });

  it('should throw error when file is not a TypeScript/JavaScript component', async () => {
    const { FileSystemUtils } = await import('@utils/fileSystem');
    const mockFileSystem = vi.mocked(FileSystemUtils);

    mockFileSystem.resolvePath = vi.fn().mockReturnValue('/test/styles.css');
    mockFileSystem.exists = vi.fn().mockResolvedValue(true);

    mockContext.options.init = '/test/styles.css';

    await expect(initCommand(mockContext)).rejects.toThrow('File must be a TypeScript/JavaScript component: /test/styles.css');
  });

  it('should throw error when file is not within source directory', async () => {
    const { FileSystemUtils } = await import('@utils/fileSystem');
    const { MetadataManager: _MetadataManager } = await import('@metadata/MetadataManager');
    const path = await import('path');

    const mockFileSystem = vi.mocked(FileSystemUtils);
    const mockPath = vi.mocked(path.default);

    mockFileSystem.resolvePath = vi.fn().mockReturnValue('/other/Component.tsx');
    mockFileSystem.exists = vi.fn().mockResolvedValue(true);

    mockPath.basename = vi.fn().mockReturnValue('Component.tsx');
    mockPath.isAbsolute = vi.fn().mockReturnValue(true);
    mockPath.resolve = vi.fn().mockReturnValue('/test/src');

    mockContext.options.init = '/other/Component.tsx';

    await expect(initCommand(mockContext)).rejects.toThrow('File must be within the source directory: /test/src');
  });

  it('should successfully create metadata template for new component', async () => {
    const { FileSystemUtils } = await import('@utils/fileSystem');
    const { MetadataManager } = await import('@metadata/MetadataManager');
    const { filenameToKebabCase } = await import('@utils/stringUtils');
    const path = await import('path');

    const mockFileSystem = vi.mocked(FileSystemUtils);
    const mockMetadataManager = vi.mocked(MetadataManager);
    const mockStringUtils = vi.mocked(filenameToKebabCase);
    const mockPath = vi.mocked(path.default);

    mockFileSystem.resolvePath = vi.fn().mockReturnValue('/test/src/Component.tsx');
    mockFileSystem.exists = vi.fn()
      .mockResolvedValueOnce(true) // File exists
      .mockResolvedValueOnce(false); // Metadata file doesn't exist

    mockPath.basename = vi.fn().mockReturnValue('Component.tsx');
    mockPath.isAbsolute = vi.fn().mockReturnValue(true);
    mockPath.resolve = vi.fn().mockReturnValue('/test/src');
    mockPath.relative = vi.fn().mockReturnValue('Component.tsx');
    mockPath.join = vi.fn().mockReturnValue('src/Component.tsx');

    mockStringUtils.mockReturnValue('component');

    const mockMetadataManagerInstance = {
      getMetadataPath: vi.fn().mockReturnValue('/test/metadata/current/Component.json'),
      saveMetadata: vi.fn().mockResolvedValue(undefined),
    };
    mockMetadataManager.mockReturnValue(mockMetadataManagerInstance);

    mockContext.options.init = '/test/src/Component.tsx';

    await initCommand(mockContext);

    expect(mockLogger.info).toHaveBeenCalledWith('Initializing metadata template for: /test/src/Component.tsx');
    expect(mockLogger.info).toHaveBeenCalledWith('Component: Component');
    expect(mockLogger.info).toHaveBeenCalledWith('Suggested ID: component');
    expect(mockLogger.info).toHaveBeenCalledWith('Creating metadata template...');
    expect(mockLogger.success).toHaveBeenCalledWith('Metadata template created: /test/metadata/current/Component.json');

    expect(mockMetadataManagerInstance.saveMetadata).toHaveBeenCalledWith(
      '/test/metadata/current/Component.json',
      expect.objectContaining({
        id: 'component',
        name: 'Component',
        moduleType: 'Atom',
        filePath: 'src/Component.tsx',
      })
    );
  });

  it('should warn when metadata already exists without overwrite', async () => {
    const { FileSystemUtils } = await import('@utils/fileSystem');
    const { MetadataManager } = await import('@metadata/MetadataManager');
    const { filenameToKebabCase } = await import('@utils/stringUtils');
    const path = await import('path');

    const mockFileSystem = vi.mocked(FileSystemUtils);
    const mockMetadataManager = vi.mocked(MetadataManager);
    const mockStringUtils = vi.mocked(filenameToKebabCase);
    const mockPath = vi.mocked(path.default);

    mockFileSystem.resolvePath = vi.fn().mockReturnValue('/test/src/Component.tsx');
    mockFileSystem.exists = vi.fn()
      .mockResolvedValueOnce(true) // File exists
      .mockResolvedValueOnce(true); // Metadata file exists

    mockPath.basename = vi.fn().mockReturnValue('Component.tsx');
    mockPath.isAbsolute = vi.fn().mockReturnValue(true);
    mockPath.resolve = vi.fn().mockReturnValue('/test/src');
    mockPath.relative = vi.fn().mockReturnValue('Component.tsx');
    mockPath.join = vi.fn().mockReturnValue('src/Component.tsx');

    mockStringUtils.mockReturnValue('component');

    const mockMetadataManagerInstance = {
      getMetadataPath: vi.fn().mockReturnValue('/test/metadata/current/Component.json'),
    };
    mockMetadataManager.mockReturnValue(mockMetadataManagerInstance);

    mockContext.options.init = '/test/src/Component.tsx';
    mockContext.options.overwrite = false;

    await initCommand(mockContext);

    expect(mockLogger.warn).toHaveBeenCalledWith('Metadata already exists at: /test/metadata/current/Component.json');
    expect(mockLogger.info).toHaveBeenCalledWith('Use --overwrite to replace existing metadata');
  });

  it('should overwrite existing metadata when overwrite option is true', async () => {
    const { FileSystemUtils } = await import('@utils/fileSystem');
    const { MetadataManager } = await import('@metadata/MetadataManager');
    const { filenameToKebabCase } = await import('@utils/stringUtils');
    const path = await import('path');

    const mockFileSystem = vi.mocked(FileSystemUtils);
    const mockMetadataManager = vi.mocked(MetadataManager);
    const mockStringUtils = vi.mocked(filenameToKebabCase);
    const mockPath = vi.mocked(path.default);

    mockFileSystem.resolvePath = vi.fn().mockReturnValue('/test/src/Component.tsx');
    mockFileSystem.exists = vi.fn()
      .mockResolvedValueOnce(true) // File exists
      .mockResolvedValueOnce(true); // Metadata file exists

    mockPath.basename = vi.fn().mockReturnValue('Component.tsx');
    mockPath.isAbsolute = vi.fn().mockReturnValue(true);
    mockPath.resolve = vi.fn().mockReturnValue('/test/src');
    mockPath.relative = vi.fn().mockReturnValue('Component.tsx');
    mockPath.join = vi.fn().mockReturnValue('src/Component.tsx');

    mockStringUtils.mockReturnValue('component');

    const mockMetadataManagerInstance = {
      getMetadataPath: vi.fn().mockReturnValue('/test/metadata/current/Component.json'),
      saveMetadata: vi.fn().mockResolvedValue(undefined),
    };
    mockMetadataManager.mockReturnValue(mockMetadataManagerInstance);

    mockContext.options.init = '/test/src/Component.tsx';
    mockContext.options.overwrite = true;

    await initCommand(mockContext);

    expect(mockLogger.success).toHaveBeenCalledWith('Metadata template created: /test/metadata/current/Component.json');
    expect(mockMetadataManagerInstance.saveMetadata).toHaveBeenCalled();
  });

  it('should provide helpful instructions after template creation', async () => {
    const { FileSystemUtils } = await import('@utils/fileSystem');
    const { MetadataManager } = await import('@metadata/MetadataManager');
    const { filenameToKebabCase } = await import('@utils/stringUtils');
    const path = await import('path');

    const mockFileSystem = vi.mocked(FileSystemUtils);
    const mockMetadataManager = vi.mocked(MetadataManager);
    const mockStringUtils = vi.mocked(filenameToKebabCase);
    const mockPath = vi.mocked(path.default);

    mockFileSystem.resolvePath = vi.fn().mockReturnValue('/test/src/Component.tsx');
    mockFileSystem.exists = vi.fn()
      .mockResolvedValueOnce(true) // File exists
      .mockResolvedValueOnce(false); // Metadata file doesn't exist

    mockPath.basename = vi.fn().mockReturnValue('Component.tsx');
    mockPath.isAbsolute = vi.fn().mockReturnValue(true);
    mockPath.resolve = vi.fn().mockReturnValue('/test/src');
    mockPath.relative = vi.fn().mockReturnValue('Component.tsx');
    mockPath.join = vi.fn().mockReturnValue('src/Component.tsx');

    mockStringUtils.mockReturnValue('component');

    const mockMetadataManagerInstance = {
      getMetadataPath: vi.fn().mockReturnValue('/test/metadata/current/Component.json'),
      saveMetadata: vi.fn().mockResolvedValue(undefined),
    };
    mockMetadataManager.mockReturnValue(mockMetadataManagerInstance);

    mockContext.options.init = '/test/src/Component.tsx';

    await initCommand(mockContext);

    expect(mockLogger.info).toHaveBeenCalledWith('🎯 REQUIRED: Please update the following fields:');
    expect(mockLogger.info).toHaveBeenCalledWith(expect.stringContaining('moduleType: Currently set to "Atom"'));
    expect(mockLogger.info).toHaveBeenCalledWith(expect.stringContaining('id: Verify "component" is correct'));
    expect(mockLogger.info).toHaveBeenCalledWith(expect.stringContaining('purpose: Replace placeholder'));
    expect(mockLogger.info).toHaveBeenCalledWith(expect.stringContaining('domain: Replace placeholder'));
    expect(mockLogger.info).toHaveBeenCalledWith('📝 OPTIONAL: Consider adding:');
    expect(mockLogger.info).toHaveBeenCalledWith('💡 TIP: Run validation to check for ID conflicts and missing references');
  });

  it('should generate valid ComponentMetadata structure', async () => {
    const { FileSystemUtils } = await import('@utils/fileSystem');
    const { MetadataManager } = await import('@metadata/MetadataManager');
    const { filenameToKebabCase } = await import('@utils/stringUtils');
    const path = await import('path');

    const mockFileSystem = vi.mocked(FileSystemUtils);
    const mockMetadataManager = vi.mocked(MetadataManager);
    const mockStringUtils = vi.mocked(filenameToKebabCase);
    const mockPath = vi.mocked(path.default);

    mockFileSystem.resolvePath = vi.fn().mockReturnValue('/test/src/SideBarItem.tsx');
    mockFileSystem.exists = vi.fn()
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);

    mockPath.basename = vi.fn().mockReturnValue('SideBarItem.tsx');
    mockPath.isAbsolute = vi.fn().mockReturnValue(true);
    mockPath.resolve = vi.fn().mockReturnValue('/test/src');
    mockPath.relative = vi.fn().mockReturnValue('SideBarItem.tsx');
    mockPath.join = vi.fn().mockReturnValue('src/SideBarItem.tsx');

    mockStringUtils.mockReturnValue('sidebar-item');

    let savedMetadata: ComponentMetadata | undefined;
    const mockMetadataManagerInstance = {
      getMetadataPath: vi.fn().mockReturnValue('/test/metadata/current/SideBarItem.json'),
      saveMetadata: vi.fn().mockImplementation((path, metadata) => {
        savedMetadata = metadata;
        return Promise.resolve();
      }),
    };
    mockMetadataManager.mockReturnValue(mockMetadataManagerInstance);

    mockContext.options.init = '/test/src/SideBarItem.tsx';

    await initCommand(mockContext);

    expect(savedMetadata).toBeDefined();
    expect(savedMetadata).toMatchObject({
      id: 'sidebar-item',
      name: 'SideBarItem',
      moduleType: 'Atom',
      filePath: 'src/SideBarItem.tsx',
      purpose: 'TODO: Describe the purpose of this component',
      domain: 'TODO: Specify the business domain',
      relationships: { uses: [] },
      navigation: { linksTo: [] },
      businessRules: [],
      metadata: { stability: 'experimental' },
    });
  });
});