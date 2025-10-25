import fs from 'fs/promises';
import path from 'path';
import { existsSync } from 'fs';
import { tmpdir } from 'os';

export interface FileInfo {
  path: string;
  name: string;
  ext: string;
  isDirectory: boolean;
  size: number;
  modifiedAt: Date;
}

export class FileSystemUtils {
  static async ensureDirectory(dirPath: string): Promise<void> {
    if (!existsSync(dirPath)) {
      await fs.mkdir(dirPath, { recursive: true });
    }
  }

  static async exists(filePath: string): Promise<boolean> {
    try {
      await fs.access(filePath);
      return true;
    } catch {
      return false;
    }
  }

  static async readFile(filePath: string): Promise<string> {
    return await fs.readFile(filePath, 'utf-8');
  }

  static async writeFile(filePath: string, content: string): Promise<void> {
    const dir = path.dirname(filePath);
    await this.ensureDirectory(dir);
    await fs.writeFile(filePath, content, 'utf-8');
  }

  static async readJsonFile<T>(filePath: string): Promise<T> {
    const content = await this.readFile(filePath);
    return JSON.parse(content) as T;
  }

  static async writeJsonFile(filePath: string, data: unknown): Promise<void> {
    const content = JSON.stringify(data, null, 2);
    await this.writeFile(filePath, content);
  }

  static async listFiles(
    dirPath: string,
    options: {
      recursive?: boolean;
      extensions?: string[];
      includeDirectories?: boolean;
    } = {}
  ): Promise<FileInfo[]> {
    const { recursive = false, extensions, includeDirectories = false } = options;
    const files: FileInfo[] = [];

    if (!(await this.exists(dirPath))) {
      return files;
    }

    const entries = await fs.readdir(dirPath, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name);
      const ext = path.extname(entry.name);
      const stat = await fs.stat(fullPath);

      if (entry.isDirectory()) {
        if (includeDirectories) {
          files.push({
            path: fullPath,
            name: entry.name,
            ext: '',
            isDirectory: true,
            size: 0,
            modifiedAt: stat.mtime,
          });
        }

        if (recursive) {
          const subFiles = await this.listFiles(fullPath, options);
          files.push(...subFiles);
        }
      } else {
        if (!extensions || extensions.includes(ext)) {
          files.push({
            path: fullPath,
            name: entry.name,
            ext,
            isDirectory: false,
            size: stat.size,
            modifiedAt: stat.mtime,
          });
        }
      }
    }

    return files.sort((a, b) => a.path.localeCompare(b.path));
  }

  static async copyFile(source: string, destination: string): Promise<void> {
    const dir = path.dirname(destination);
    await this.ensureDirectory(dir);
    await fs.copyFile(source, destination);
  }

  static async deleteFile(filePath: string): Promise<void> {
    if (await this.exists(filePath)) {
      await fs.unlink(filePath);
    }
  }

  static async deleteDirectory(dirPath: string): Promise<void> {
    if (await this.exists(dirPath)) {
      await fs.rm(dirPath, { recursive: true, force: true });
    }
  }

  static getRelativePath(from: string, to: string): string {
    return path.relative(from, to);
  }

  static resolvePath(...segments: string[]): string {
    return path.resolve(...segments);
  }

  static joinPath(...segments: string[]): string {
    return path.join(...segments);
  }

  static normalizeExtension(filePath: string): string {
    return path.extname(filePath).toLowerCase();
  }

  static getBasename(filePath: string, ext?: string): string {
    return path.basename(filePath, ext);
  }

  static getDirname(filePath: string): string {
    return path.dirname(filePath);
  }

  static async createTempDirectory(prefix: string): Promise<string> {
    const tempDir = path.join(tmpdir(), `${prefix}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`);
    await this.ensureDirectory(tempDir);
    return tempDir;
  }

  static async getFileStats(filePath: string): Promise<{ size: number; mtime: Date }> {
    const stats = await fs.stat(filePath);
    return { size: stats.size, mtime: stats.mtime };
  }
}