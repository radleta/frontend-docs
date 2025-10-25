import { FileSystemUtils } from '@utils/fileSystem';
import { Logger } from '@utils/logger';
import { tmpdir } from 'os';
import { join } from 'path';

export interface MockProjectStructure {
  [path: string]: string | MockProjectStructure;
}

export class TestUtils {
  private static tempDirs: Set<string> = new Set();

  static async createTempProject(structure: MockProjectStructure): Promise<string> {
    const tempDir = join(tmpdir(), 'frontend-docs-test-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9));
    this.tempDirs.add(tempDir);

    await this.createStructure(tempDir, structure);
    return tempDir;
  }

  private static async createStructure(basePath: string, structure: MockProjectStructure): Promise<void> {
    await FileSystemUtils.ensureDirectory(basePath);

    for (const [name, content] of Object.entries(structure)) {
      const fullPath = join(basePath, name);

      if (typeof content === 'string') {
        // It's a file
        await FileSystemUtils.writeFile(fullPath, content);
      } else {
        // It's a directory
        await this.createStructure(fullPath, content);
      }
    }
  }

  static async cleanupTempProject(path: string): Promise<void> {
    if (this.tempDirs.has(path)) {
      await FileSystemUtils.deleteDirectory(path);
      this.tempDirs.delete(path);
    }
  }

  static async cleanupAllTempProjects(): Promise<void> {
    for (const tempDir of this.tempDirs) {
      await FileSystemUtils.deleteDirectory(tempDir);
    }
    this.tempDirs.clear();
  }

  static createMockLogger(): Logger {
    return new Logger('quiet'); // Use quiet mode to avoid console output during tests
  }

  static async compareFiles(actualPath: string, expectedPath: string): Promise<boolean> {
    try {
      const actual = await FileSystemUtils.readFile(actualPath);
      const expected = await FileSystemUtils.readFile(expectedPath);
      return actual.trim() === expected.trim();
    } catch {
      return false;
    }
  }

  static normalizeLineEndings(content: string): string {
    return content.replace(/\r\n/g, '\n').trim();
  }

  static async readJsonFile<T>(path: string): Promise<T> {
    return await FileSystemUtils.readJsonFile<T>(path);
  }

  static createSampleReactComponent(name: string): string {
    return `import React from 'react';

interface ${name}Props {
  title?: string;
  children?: React.ReactNode;
}

export function ${name}({ title, children }: ${name}Props) {
  return (
    <div>
      {title && <h1>{title}</h1>}
      {children}
    </div>
  );
}`;
  }

  static createSampleHook(name: string): string {
    const hookName = name.startsWith('use') ? name : `use${name}`;
    return `import { useState, useEffect } from 'react';

export function ${hookName}() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    // Mock async operation
    const timer = setTimeout(() => {
      setData({ id: 1, name: 'test' });
      setLoading(false);
    }, 100);

    return () => clearTimeout(timer);
  }, []);

  return { data, loading, error };
}`;
  }

  static createSamplePage(name: string): string {
    const pageName = name.endsWith('Page') ? name : `${name}Page`;
    return `import React from 'react';
import { ${name.replace('Page', '')}Hook } from './${name.replace('Page', '')}Hook';

export function ${pageName}() {
  const { data, loading, error } = ${name.replace('Page', '')}Hook();

  if (loading) return <div>Loading...</div>;
  if (error) return <div>Error: {error}</div>;

  return (
    <div>
      <h1>${name.replace('Page', '')} Page</h1>
      <pre>{JSON.stringify(data, null, 2)}</pre>
    </div>
  );
}`;
  }

  static createSampleApiModule(name: string): string {
    return `import { z } from 'zod';

export const ${name}Schema = z.object({
  id: z.number(),
  name: z.string(),
  createdAt: z.string(),
});

export type ${name} = z.infer<typeof ${name}Schema>;

export async function get${name}s(): Promise<${name}[]> {
  const response = await fetch('/api/${name.toLowerCase()}s');
  const data = await response.json();
  return ${name}Schema.array().parse(data);
}

export async function get${name}ById(id: number): Promise<${name}> {
  const response = await fetch(\`/api/${name.toLowerCase()}s/\${id}\`);
  const data = await response.json();
  return ${name}Schema.parse(data);
}`;
  }
}

// Cleanup temp directories after tests
if (typeof process !== 'undefined' && process.env.NODE_ENV === 'test') {
  process.on('exit', () => {
    TestUtils.cleanupAllTempProjects();
  });
}