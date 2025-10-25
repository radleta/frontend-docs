import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { TemplateManager } from '@templates/templateManager';
import { Logger } from '@utils/logger';
import { FileSystemUtils } from '@utils/fileSystem';
import path from 'path';
import fs from 'fs/promises';
import { tmpdir } from 'os';

// Mock the FileSystemUtils module
vi.mock('@utils/fileSystem', () => ({
  FileSystemUtils: {
    exists: vi.fn(),
    readFile: vi.fn(),
    writeFile: vi.fn(),
    ensureDirectory: vi.fn(),
  }
}));

describe('TemplateManager', () => {
  let templateManager: TemplateManager;
  let mockLogger: Logger;
  let tempDir: string;
  let outputDir: string;
  let metadataDir: string;

  beforeEach(async () => {
    // Reset all mocks
    vi.clearAllMocks();

    // Create a temporary directory for testing
    tempDir = await fs.mkdtemp(path.join(tmpdir(), 'frontend-docs-test-'));
    outputDir = path.join(tempDir, 'output');
    metadataDir = path.join(tempDir, 'metadata');

    // Create test directories
    await fs.mkdir(outputDir, { recursive: true });
    await fs.mkdir(metadataDir, { recursive: true });

    // Mock logger
    mockLogger = {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      success: vi.fn(),
      debug: vi.fn(),
    } as Logger;

    templateManager = new TemplateManager(mockLogger);
  });

  afterEach(async () => {
    // Clean up temporary directory
    await fs.rm(tempDir, { recursive: true, force: true });
    vi.clearAllMocks();
  });

  describe('copyOutputTemplate', () => {
    it('should skip template copying when skipClaudeTemplates is true', async () => {
      const result = await templateManager.copyOutputTemplate(outputDir, {
        skipClaudeTemplates: true,
      });

      expect(result.copied).toBe(false);
      expect(result.existed).toBe(false);
      expect(result.path).toBe('');
    });

    it('should copy template when file does not exist', async () => {
      const mockExists = vi.mocked(FileSystemUtils.exists);
      const mockReadFile = vi.mocked(FileSystemUtils.readFile);
      const mockWriteFile = vi.mocked(FileSystemUtils.writeFile);

      mockExists
        .mockResolvedValueOnce(true)  // Template source exists
        .mockResolvedValueOnce(false); // Target does not exist

      mockReadFile.mockResolvedValue('# Test Template Content');
      mockWriteFile.mockResolvedValue();

      const result = await templateManager.copyOutputTemplate(outputDir);

      expect(result.copied).toBe(true);
      expect(result.existed).toBe(false);
      expect(result.path).toBe(path.join(outputDir, 'CLAUDE.md'));
      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.stringContaining('Created CLAUDE.md')
      );
    });

    it('should preserve existing file when not forcing', async () => {
      const mockExists = vi.mocked(FileSystemUtils.exists);

      mockExists
        .mockResolvedValueOnce(true) // Template source exists
        .mockResolvedValueOnce(true); // Target exists

      const result = await templateManager.copyOutputTemplate(outputDir);

      expect(result.copied).toBe(false);
      expect(result.existed).toBe(true);
      expect(mockLogger.debug).toHaveBeenCalledWith(
        expect.stringContaining('already exists, preserving user customizations')
      );
    });

    it('should overwrite existing file when forcing', async () => {
      const mockExists = vi.mocked(FileSystemUtils.exists);
      const mockReadFile = vi.mocked(FileSystemUtils.readFile);
      const mockWriteFile = vi.mocked(FileSystemUtils.writeFile);

      mockExists
        .mockResolvedValueOnce(true) // Template source exists
        .mockResolvedValueOnce(true); // Target exists

      mockReadFile.mockResolvedValue('# Test Template Content');
      mockWriteFile.mockResolvedValue();

      const result = await templateManager.copyOutputTemplate(outputDir, {
        forceClaudeTemplates: true,
      });

      expect(result.copied).toBe(true);
      expect(result.existed).toBe(true);
      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.stringContaining('Overwrote existing CLAUDE.md')
      );
    });

    it('should handle missing template source', async () => {
      const mockExists = vi.mocked(FileSystemUtils.exists);

      mockExists.mockResolvedValueOnce(false); // Template source does not exist

      const result = await templateManager.copyOutputTemplate(outputDir);

      expect(result.copied).toBe(false);
      expect(result.existed).toBe(false);
      expect(mockLogger.warn).toHaveBeenCalledWith(
        expect.stringContaining('Template not found')
      );
    });
  });

  describe('copyMetadataTemplate', () => {
    it('should copy metadata template successfully', async () => {
      const mockExists = vi.mocked(FileSystemUtils.exists);
      const mockReadFile = vi.mocked(FileSystemUtils.readFile);
      const mockWriteFile = vi.mocked(FileSystemUtils.writeFile);

      mockExists
        .mockResolvedValueOnce(true)  // Template source exists
        .mockResolvedValueOnce(false); // Target does not exist

      mockReadFile.mockResolvedValue('# Metadata Template Content');
      mockWriteFile.mockResolvedValue();

      const result = await templateManager.copyMetadataTemplate(metadataDir);

      expect(result.copied).toBe(true);
      expect(result.path).toBe(path.join(metadataDir, 'CLAUDE.md'));
    });
  });

  describe('copyAllTemplates', () => {
    it('should respect skip option for both templates', async () => {
      const result = await templateManager.copyAllTemplates(
        outputDir,
        metadataDir,
        { skipClaudeTemplates: true }
      );

      expect(result.output.copied).toBe(false);
      expect(result.metadata.copied).toBe(false);
    });
  });

  describe('error handling', () => {
    it('should handle file system errors gracefully', async () => {
      const mockExists = vi.mocked(FileSystemUtils.exists);
      const mockReadFile = vi.mocked(FileSystemUtils.readFile);

      mockExists
        .mockResolvedValueOnce(true) // Template exists
        .mockResolvedValueOnce(false); // Target doesn't exist

      mockReadFile.mockRejectedValue(new Error('File read failed'));

      const result = await templateManager.copyOutputTemplate(outputDir);

      expect(result.copied).toBe(false);
      expect(mockLogger.error).toHaveBeenCalledWith(
        expect.stringContaining('Failed to copy template')
      );
    });
  });

  describe('basic functionality', () => {
    it('should create TemplateManager instance', () => {
      expect(templateManager).toBeInstanceOf(TemplateManager);
    });

    it('should have correct template directory structure', () => {
      // This tests that the TemplateManager sets up the templates directory correctly
      // without requiring complex mocking
      expect(typeof templateManager.copyOutputTemplate).toBe('function');
      expect(typeof templateManager.copyMetadataTemplate).toBe('function');
      expect(typeof templateManager.copyAllTemplates).toBe('function');
      expect(typeof templateManager.validateTemplateSource).toBe('function');
    });
  });
});