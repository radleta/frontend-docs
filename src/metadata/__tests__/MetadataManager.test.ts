import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MetadataManager } from '../MetadataManager.js';
import { ComponentMetadata } from '../../types/atomic.js';
import { FileSystemUtils } from '../../utils/fileSystem.js';

// Mock FileSystemUtils
vi.mock('../../utils/fileSystem.js');

const mockFileSystemUtils = vi.mocked(FileSystemUtils);

describe('MetadataManager', () => {
  let manager: MetadataManager;
  const testMetadata: ComponentMetadata = {
    id: 'test-button',
    name: 'Button',
    moduleType: 'Atom',
    filePath: 'src/common/Button.tsx',
    purpose: 'Primary action button',
    domain: 'common'
  };

  beforeEach(() => {
    manager = new MetadataManager();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe('constructor', () => {
    it('should use default metadata base directory', () => {
      const defaultManager = new MetadataManager();
      expect(defaultManager).toBeInstanceOf(MetadataManager);
    });

    it('should accept custom metadata base directory', () => {
      const customManager = new MetadataManager('custom-metadata');
      expect(customManager).toBeInstanceOf(MetadataManager);
    });
  });

  describe('getMetadataPath', () => {
    it('should transform src/ path to src-metadata/current/ path with .json extension', () => {
      const sourcePath = 'src/common/Button.tsx';
      const expected = 'src-metadata/current/common/Button.json';

      const result = manager.getMetadataPath(sourcePath);

      expect(result).toBe(expected);
    });

    it('should handle .ts files', () => {
      const sourcePath = 'src/utils/helper.ts';
      const expected = 'src-metadata/current/utils/helper.json';

      const result = manager.getMetadataPath(sourcePath);

      expect(result).toBe(expected);
    });

    it('should handle .jsx files', () => {
      const sourcePath = 'src/components/Widget.jsx';
      const expected = 'src-metadata/current/components/Widget.json';

      const result = manager.getMetadataPath(sourcePath);

      expect(result).toBe(expected);
    });

    it('should handle nested directory paths', () => {
      const sourcePath = 'src/features/auth/components/LoginForm.tsx';
      const expected = 'src-metadata/current/features/auth/components/LoginForm.json';

      const result = manager.getMetadataPath(sourcePath);

      expect(result).toBe(expected);
    });

    it('should use planned directory when planned option is true', () => {
      const sourcePath = 'src/common/Button.tsx';
      const expected = 'src-metadata/planned/common/Button.json';

      const result = manager.getMetadataPath(sourcePath, { planned: true });

      expect(result).toBe(expected);
    });

    it('should handle Windows-style paths', () => {
      const sourcePath = 'src\\common\\Button.tsx';
      const result = manager.getMetadataPath(sourcePath);

      // Result should contain the expected directory structure (may have backslashes on Windows)
      expect(result).toMatch(/src-metadata[\/\\]current[\/\\]common[\/\\]Button\.json/);
    });

    it('should throw error for paths not starting with src/', () => {
      const invalidPath = 'components/Button.tsx';

      expect(() => manager.getMetadataPath(invalidPath)).toThrow(
        "Source path must start with 'src/': components/Button.tsx"
      );
    });

    it('should throw error for empty paths', () => {
      expect(() => manager.getMetadataPath('')).toThrow(
        "Source path must start with 'src/':"
      );
    });
  });

  describe('loadMetadata', () => {
    const metadataPath = 'src-metadata/current/common/Button.json';

    it('should return null when file does not exist', async () => {
      mockFileSystemUtils.exists.mockResolvedValue(false);

      const result = await manager.loadMetadata(metadataPath);

      expect(result).toBeNull();
      expect(mockFileSystemUtils.exists).toHaveBeenCalledWith(metadataPath);
      expect(mockFileSystemUtils.readJsonFile).not.toHaveBeenCalled();
    });

    it('should load and return valid metadata when file exists', async () => {
      mockFileSystemUtils.exists.mockResolvedValue(true);
      mockFileSystemUtils.readJsonFile.mockResolvedValue(testMetadata);

      const result = await manager.loadMetadata(metadataPath);

      expect(result).toEqual(testMetadata);
      expect(mockFileSystemUtils.exists).toHaveBeenCalledWith(metadataPath);
      expect(mockFileSystemUtils.readJsonFile).toHaveBeenCalledWith(metadataPath);
    });

    it('should throw error when file contains invalid metadata structure', async () => {
      const invalidData = { invalid: 'data' };
      mockFileSystemUtils.exists.mockResolvedValue(true);
      mockFileSystemUtils.readJsonFile.mockResolvedValue(invalidData);

      await expect(manager.loadMetadata(metadataPath)).rejects.toThrow(
        `Failed to load metadata from ${metadataPath}: Invalid metadata structure in file: ${metadataPath}`
      );
    });

    it('should throw error when file read fails', async () => {
      mockFileSystemUtils.exists.mockResolvedValue(true);
      mockFileSystemUtils.readJsonFile.mockRejectedValue(new Error('File read error'));

      await expect(manager.loadMetadata(metadataPath)).rejects.toThrow(
        `Failed to load metadata from ${metadataPath}: File read error`
      );
    });

    it('should handle metadata with minimal required fields', async () => {
      const minimalMetadata: ComponentMetadata = {
        id: 'simple-component',
        name: 'SimpleComponent',
        moduleType: 'Atom',
        filePath: 'src/Simple.tsx'
      };

      mockFileSystemUtils.exists.mockResolvedValue(true);
      mockFileSystemUtils.readJsonFile.mockResolvedValue(minimalMetadata);

      const result = await manager.loadMetadata(metadataPath);

      expect(result).toEqual(minimalMetadata);
    });

    it('should handle metadata with all optional fields', async () => {
      const fullMetadata: ComponentMetadata = {
        id: 'complex-component',
        name: 'ComplexComponent',
        moduleType: 'Organism',
        filePath: 'src/Complex.tsx',
        purpose: 'Complex component for testing',
        domain: 'testing',
        relationships: {
          uses: ['simple-atom', 'another-molecule']
        },
        navigation: {
          linksTo: ['home-page', 'settings-page']
        },
        businessRules: [
          'Must validate props before rendering',
          'Must handle loading state gracefully',
          'Must emit analytics events on interactions'
        ],
        metadata: {
          stability: 'experimental'
        }
      };

      mockFileSystemUtils.exists.mockResolvedValue(true);
      mockFileSystemUtils.readJsonFile.mockResolvedValue(fullMetadata);

      const result = await manager.loadMetadata(metadataPath);

      expect(result).toEqual(fullMetadata);
    });
  });

  describe('saveMetadata', () => {
    const metadataPath = 'src-metadata/current/common/Button.json';

    it('should save valid metadata to file', async () => {
      mockFileSystemUtils.writeJsonFile.mockResolvedValue();

      await manager.saveMetadata(metadataPath, testMetadata);

      expect(mockFileSystemUtils.writeJsonFile).toHaveBeenCalledWith(metadataPath, testMetadata);
    });

    it('should throw error for invalid metadata object', async () => {
      const invalidMetadata = { invalid: 'data' } as unknown as ComponentMetadata;

      await expect(manager.saveMetadata(metadataPath, invalidMetadata)).rejects.toThrow(
        `Failed to save metadata to ${metadataPath}: Invalid metadata object provided`
      );

      expect(mockFileSystemUtils.writeJsonFile).not.toHaveBeenCalled();
    });

    it('should throw error when file write fails', async () => {
      mockFileSystemUtils.writeJsonFile.mockRejectedValue(new Error('Write error'));

      await expect(manager.saveMetadata(metadataPath, testMetadata)).rejects.toThrow(
        `Failed to save metadata to ${metadataPath}: Write error`
      );
    });

    it('should save metadata with all optional fields', async () => {
      const fullMetadata: ComponentMetadata = {
        id: 'full-component',
        name: 'FullComponent',
        moduleType: 'Template',
        filePath: 'src/Full.tsx',
        purpose: 'Full component with all fields',
        domain: 'testing',
        relationships: {
          uses: ['atom-1', 'molecule-2']
        },
        navigation: {
          linksTo: ['page-1', 'page-2']
        },
        businessRules: [
          'Must render children in designated slots',
          'Must apply responsive layout rules',
          'Must maintain consistent spacing'
        ],
        metadata: {
          stability: 'stable'
        }
      };

      mockFileSystemUtils.writeJsonFile.mockResolvedValue();

      await manager.saveMetadata(metadataPath, fullMetadata);

      expect(mockFileSystemUtils.writeJsonFile).toHaveBeenCalledWith(metadataPath, fullMetadata);
    });
  });

  describe('loadMetadataForSource', () => {
    it('should load metadata for source file using current directory', async () => {
      const sourcePath = 'src/common/Button.tsx';
      const expectedMetadataPath = 'src-metadata/current/common/Button.json';

      mockFileSystemUtils.exists.mockResolvedValue(true);
      mockFileSystemUtils.readJsonFile.mockResolvedValue(testMetadata);

      const result = await manager.loadMetadataForSource(sourcePath);

      expect(result).toEqual(testMetadata);
      expect(mockFileSystemUtils.exists).toHaveBeenCalledWith(expectedMetadataPath);
      expect(mockFileSystemUtils.readJsonFile).toHaveBeenCalledWith(expectedMetadataPath);
    });

    it('should load metadata for source file using planned directory', async () => {
      const sourcePath = 'src/common/Button.tsx';
      const expectedMetadataPath = 'src-metadata/planned/common/Button.json';

      mockFileSystemUtils.exists.mockResolvedValue(true);
      mockFileSystemUtils.readJsonFile.mockResolvedValue(testMetadata);

      const result = await manager.loadMetadataForSource(sourcePath, { planned: true });

      expect(result).toEqual(testMetadata);
      expect(mockFileSystemUtils.exists).toHaveBeenCalledWith(expectedMetadataPath);
      expect(mockFileSystemUtils.readJsonFile).toHaveBeenCalledWith(expectedMetadataPath);
    });

    it('should return null when metadata file does not exist for source', async () => {
      const sourcePath = 'src/common/Missing.tsx';

      mockFileSystemUtils.exists.mockResolvedValue(false);

      const result = await manager.loadMetadataForSource(sourcePath);

      expect(result).toBeNull();
    });
  });

  describe('saveMetadataForSource', () => {
    it('should save metadata for source file using current directory', async () => {
      const sourcePath = 'src/common/Button.tsx';
      const expectedMetadataPath = 'src-metadata/current/common/Button.json';

      mockFileSystemUtils.writeJsonFile.mockResolvedValue();

      await manager.saveMetadataForSource(sourcePath, testMetadata);

      expect(mockFileSystemUtils.writeJsonFile).toHaveBeenCalledWith(expectedMetadataPath, testMetadata);
    });

    it('should save metadata for source file using planned directory', async () => {
      const sourcePath = 'src/common/Button.tsx';
      const expectedMetadataPath = 'src-metadata/planned/common/Button.json';

      mockFileSystemUtils.writeJsonFile.mockResolvedValue();

      await manager.saveMetadataForSource(sourcePath, testMetadata, { planned: true });

      expect(mockFileSystemUtils.writeJsonFile).toHaveBeenCalledWith(expectedMetadataPath, testMetadata);
    });
  });

  describe('error handling edge cases', () => {
    it('should handle non-Error exceptions in loadMetadata', async () => {
      const metadataPath = 'src-metadata/current/test.json';
      mockFileSystemUtils.exists.mockResolvedValue(true);
      mockFileSystemUtils.readJsonFile.mockRejectedValue('string error');

      await expect(manager.loadMetadata(metadataPath)).rejects.toBe('string error');
    });

    it('should handle non-Error exceptions in saveMetadata', async () => {
      const metadataPath = 'src-metadata/current/test.json';
      mockFileSystemUtils.writeJsonFile.mockRejectedValue('string error');

      await expect(manager.saveMetadata(metadataPath, testMetadata)).rejects.toBe('string error');
    });
  });
});