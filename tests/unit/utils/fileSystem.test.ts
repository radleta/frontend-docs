import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { FileSystemUtils } from '@utils/fileSystem';
import { TestUtils } from '@tests/helpers/testUtils';
import { join } from 'path';

describe('FileSystemUtils', () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await TestUtils.createTempProject({});
  });

  afterEach(async () => {
    await TestUtils.cleanupTempProject(tempDir);
  });

  describe('ensureDirectory', () => {
    it('should create directory if it does not exist', async () => {
      const dirPath = join(tempDir, 'new-dir');
      expect(await FileSystemUtils.exists(dirPath)).toBe(false);

      await FileSystemUtils.ensureDirectory(dirPath);
      expect(await FileSystemUtils.exists(dirPath)).toBe(true);
    });

    it('should not fail if directory already exists', async () => {
      const dirPath = join(tempDir, 'existing-dir');
      await FileSystemUtils.ensureDirectory(dirPath);
      expect(await FileSystemUtils.exists(dirPath)).toBe(true);

      // Should not throw
      await FileSystemUtils.ensureDirectory(dirPath);
      expect(await FileSystemUtils.exists(dirPath)).toBe(true);
    });

    it('should create nested directories', async () => {
      const dirPath = join(tempDir, 'nested', 'deep', 'directory');
      await FileSystemUtils.ensureDirectory(dirPath);
      expect(await FileSystemUtils.exists(dirPath)).toBe(true);
    });
  });

  describe('exists', () => {
    it('should return true for existing files', async () => {
      const filePath = join(tempDir, 'test.txt');
      await FileSystemUtils.writeFile(filePath, 'test content');
      expect(await FileSystemUtils.exists(filePath)).toBe(true);
    });

    it('should return false for non-existing files', async () => {
      const filePath = join(tempDir, 'non-existent.txt');
      expect(await FileSystemUtils.exists(filePath)).toBe(false);
    });

    it('should return true for existing directories', async () => {
      expect(await FileSystemUtils.exists(tempDir)).toBe(true);
    });
  });

  describe('readFile and writeFile', () => {
    it('should write and read text files', async () => {
      const filePath = join(tempDir, 'test.txt');
      const content = 'Hello, World!';

      await FileSystemUtils.writeFile(filePath, content);
      const readContent = await FileSystemUtils.readFile(filePath);

      expect(readContent).toBe(content);
    });

    it('should create directories when writing files', async () => {
      const filePath = join(tempDir, 'nested', 'file.txt');
      const content = 'nested content';

      await FileSystemUtils.writeFile(filePath, content);
      expect(await FileSystemUtils.exists(filePath)).toBe(true);

      const readContent = await FileSystemUtils.readFile(filePath);
      expect(readContent).toBe(content);
    });
  });

  describe('readJsonFile and writeJsonFile', () => {
    it('should write and read JSON files', async () => {
      const filePath = join(tempDir, 'test.json');
      const data = { name: 'test', value: 42, nested: { flag: true } };

      await FileSystemUtils.writeJsonFile(filePath, data);
      const readData = await FileSystemUtils.readJsonFile(filePath);

      expect(readData).toEqual(data);
    });

    it('should format JSON with proper indentation', async () => {
      const filePath = join(tempDir, 'formatted.json');
      const data = { a: 1, b: 2 };

      await FileSystemUtils.writeJsonFile(filePath, data);
      const content = await FileSystemUtils.readFile(filePath);

      expect(content).toContain('  "a": 1');
      expect(content).toContain('  "b": 2');
    });
  });

  describe('listFiles', () => {
    beforeEach(async () => {
      // Create test structure
      await FileSystemUtils.writeFile(join(tempDir, 'file1.txt'), 'content1');
      await FileSystemUtils.writeFile(join(tempDir, 'file2.js'), 'content2');
      await FileSystemUtils.writeFile(join(tempDir, 'subdir', 'file3.txt'), 'content3');
      await FileSystemUtils.writeFile(join(tempDir, 'subdir', 'file4.ts'), 'content4');
    });

    it('should list files in directory', async () => {
      const files = await FileSystemUtils.listFiles(tempDir);
      const fileNames = files.map(f => f.name).sort();

      expect(fileNames).toEqual(['file1.txt', 'file2.js']);
    });

    it('should list files recursively', async () => {
      const files = await FileSystemUtils.listFiles(tempDir, { recursive: true });
      const fileNames = files.map(f => f.name).sort();

      expect(fileNames).toEqual(['file1.txt', 'file2.js', 'file3.txt', 'file4.ts']);
    });

    it('should filter by extensions', async () => {
      const files = await FileSystemUtils.listFiles(tempDir, {
        recursive: true,
        extensions: ['.txt']
      });
      const fileNames = files.map(f => f.name).sort();

      expect(fileNames).toEqual(['file1.txt', 'file3.txt']);
    });

    it('should include directories when requested', async () => {
      const files = await FileSystemUtils.listFiles(tempDir, {
        includeDirectories: true
      });
      const entries = files.map(f => ({ name: f.name, isDir: f.isDirectory }));

      expect(entries).toContainEqual({ name: 'subdir', isDir: true });
    });

    it('should return empty array for non-existent directory', async () => {
      const files = await FileSystemUtils.listFiles(join(tempDir, 'non-existent'));
      expect(files).toEqual([]);
    });
  });

  describe('path utilities', () => {
    it('should resolve paths correctly', () => {
      const resolved = FileSystemUtils.resolvePath('..', 'test', 'file.txt');
      expect(resolved).toContain('file.txt');
    });

    it('should join paths correctly', () => {
      const joined = FileSystemUtils.joinPath('dir', 'subdir', 'file.txt');
      expect(joined).toBe(join('dir', 'subdir', 'file.txt'));
    });

    it('should get relative paths correctly', () => {
      const from = '/base/dir';
      const to = '/base/dir/sub/file.txt';
      const relative = FileSystemUtils.getRelativePath(from, to);
      expect(relative).toBe(join('sub', 'file.txt'));
    });

    it('should normalize file extensions', () => {
      expect(FileSystemUtils.normalizeExtension('file.TXT')).toBe('.txt');
      expect(FileSystemUtils.normalizeExtension('file.JS')).toBe('.js');
      expect(FileSystemUtils.normalizeExtension('file')).toBe('');
    });

    it('should get basename correctly', () => {
      expect(FileSystemUtils.getBasename('/dir/file.txt')).toBe('file.txt');
      expect(FileSystemUtils.getBasename('/dir/file.txt', '.txt')).toBe('file');
    });

    it('should get dirname correctly', () => {
      expect(FileSystemUtils.getDirname('/dir/file.txt')).toBe('/dir');
    });
  });

  describe('file operations', () => {
    it('should copy files', async () => {
      const sourcePath = join(tempDir, 'source.txt');
      const destPath = join(tempDir, 'dest.txt');
      const content = 'test content';

      await FileSystemUtils.writeFile(sourcePath, content);
      await FileSystemUtils.copyFile(sourcePath, destPath);

      expect(await FileSystemUtils.exists(destPath)).toBe(true);
      expect(await FileSystemUtils.readFile(destPath)).toBe(content);
    });

    it('should delete files', async () => {
      const filePath = join(tempDir, 'to-delete.txt');
      await FileSystemUtils.writeFile(filePath, 'content');

      expect(await FileSystemUtils.exists(filePath)).toBe(true);
      await FileSystemUtils.deleteFile(filePath);
      expect(await FileSystemUtils.exists(filePath)).toBe(false);
    });

    it('should not fail when deleting non-existent files', async () => {
      const filePath = join(tempDir, 'non-existent.txt');
      // Should not throw
      await FileSystemUtils.deleteFile(filePath);
    });

    it('should delete directories', async () => {
      const dirPath = join(tempDir, 'to-delete');
      await FileSystemUtils.writeFile(join(dirPath, 'file.txt'), 'content');

      expect(await FileSystemUtils.exists(dirPath)).toBe(true);
      await FileSystemUtils.deleteDirectory(dirPath);
      expect(await FileSystemUtils.exists(dirPath)).toBe(false);
    });
  });
});