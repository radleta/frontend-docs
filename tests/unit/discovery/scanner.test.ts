import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TypeScriptScanner, ScanOptions } from '@discovery/scanner';
import { TestUtils } from '@tests/helpers/testUtils';
import { join } from 'path';

describe('TypeScriptScanner', () => {
  let scanner: TypeScriptScanner;
  let tempProjectDir: string;

  beforeEach(async () => {
    scanner = new TypeScriptScanner();

    // Create a sample project structure
    tempProjectDir = await TestUtils.createTempProject({
      'src': {
        'accounts': {
          'AccountHomePage.tsx': TestUtils.createSamplePage('AccountHome'),
          'AccountUserHook.ts': TestUtils.createSampleHook('AccountUser'),
          'AccountApi.ts': TestUtils.createSampleApiModule('Account'),
        },
        'common': {
          'ButtonUI.tsx': TestUtils.createSampleReactComponent('ButtonUI'),
        },
        'utils': {
          'validation.ts': `
            export function validateEmail(email: string): boolean {
              return /^[^@]+@[^@]+\\.[^@]+$/.test(email);
            }

            export function validatePassword(password: string): boolean {
              return password.length >= 8;
            }
          `,
        },
      },
    });
  });

  afterEach(async () => {
    await TestUtils.cleanupTempProject(tempProjectDir);
  });

  describe('scanDirectory', () => {
    it('should scan directory and find all modules', async () => {
      const options: ScanOptions = {
        srcDir: join(tempProjectDir, 'src'),
        parallel: false,
        extensions: ['.ts', '.tsx'],
      };

      const result = await scanner.scanDirectory(options);

      expect(result.modules).toHaveLength(5);
      expect(result.errors).toHaveLength(0);
      expect(result.statistics.processedFiles).toBe(5);
      expect(result.statistics.skippedFiles).toBe(0);
    });

    it('should detect correct module types', async () => {
      const options: ScanOptions = {
        srcDir: join(tempProjectDir, 'src'),
        parallel: false,
        extensions: ['.ts', '.tsx'],
      };

      const result = await scanner.scanDirectory(options);

      const modulesByType = result.modules.reduce((acc, module) => {
        acc[module.moduleType] = (acc[module.moduleType] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);

      expect(modulesByType.Page).toBe(1);
      expect(modulesByType.Organism).toBe(3); // Hook + 2 Services (AccountApi + validation)
      expect(modulesByType.Molecule).toBe(1); // Component
    });

    it('should extract exports correctly', async () => {
      const options: ScanOptions = {
        srcDir: join(tempProjectDir, 'src'),
        parallel: false,
        extensions: ['.ts', '.tsx'],
      };

      const result = await scanner.scanDirectory(options);

      const accountApiModule = result.modules.find(m => m.name === 'AccountApi');
      expect(accountApiModule).toBeDefined();
      expect(accountApiModule?.exports).toContain('AccountSchema');
      expect(accountApiModule?.exports).toContain('getAccounts');
      expect(accountApiModule?.exports).toContain('getAccountById');

      const hookModule = result.modules.find(m => m.name === 'AccountUserHook');
      expect(hookModule).toBeDefined();
      expect(hookModule?.exports).toContain('useAccountUser');
    });

    it('should extract imports correctly', async () => {
      const options: ScanOptions = {
        srcDir: join(tempProjectDir, 'src'),
        parallel: false,
        extensions: ['.ts', '.tsx'],
      };

      const result = await scanner.scanDirectory(options);

      const pageModule = result.modules.find(m => m.moduleType === 'Page');
      expect(pageModule).toBeDefined();
      expect(pageModule?.imports).toContainEqual(
        expect.objectContaining({
          source: 'react',
          imports: ['React'],
          isDefault: true,
        })
      );
    });

    it('should filter out test files', async () => {
      // Add test files to the project
      const projectWithTests = await TestUtils.createTempProject({
        'src': {
          'Component.tsx': TestUtils.createSampleReactComponent('Component'),
          'Component.test.tsx': 'import { Component } from "./Component";',
          'Component.spec.tsx': 'import { Component } from "./Component";',
          'utils.ts': 'export function helper() {}',
          'utils.spec.ts': 'import { helper } from "./utils";',
        },
      });

      const options: ScanOptions = {
        srcDir: join(projectWithTests, 'src'),
        parallel: false,
        extensions: ['.ts', '.tsx'],
      };

      const result = await scanner.scanDirectory(options);

      // Should only find the non-test files
      expect(result.modules).toHaveLength(2);
      expect(result.modules.map(m => m.name)).toEqual(['Component', 'utils']);

      await TestUtils.cleanupTempProject(projectWithTests);
    });

    it('should handle parallel processing', async () => {
      const options: ScanOptions = {
        srcDir: join(tempProjectDir, 'src'),
        parallel: true,
        extensions: ['.ts', '.tsx'],
      };

      const result = await scanner.scanDirectory(options);

      expect(result.modules).toHaveLength(5);
      expect(result.errors).toHaveLength(0);
      expect(result.statistics.processedFiles).toBe(5);
    });

    it('should handle empty directories', async () => {
      const emptyProject = await TestUtils.createTempProject({
        'src': {},
      });

      const options: ScanOptions = {
        srcDir: join(emptyProject, 'src'),
        parallel: false,
        extensions: ['.ts', '.tsx'],
      };

      const result = await scanner.scanDirectory(options);

      expect(result.modules).toHaveLength(0);
      expect(result.errors).toHaveLength(0);
      expect(result.statistics.processedFiles).toBe(0);

      await TestUtils.cleanupTempProject(emptyProject);
    });

    it('should handle files with no exports', async () => {
      const projectWithUtility = await TestUtils.createTempProject({
        'src': {
          'constants.ts': '// File with no exports\nconst API_URL = "http://localhost:3000";\nconst DEBUG_MODE = true;',
          'Component.tsx': TestUtils.createSampleReactComponent('Component'),
        },
      });

      const options: ScanOptions = {
        srcDir: join(projectWithUtility, 'src'),
        parallel: false,
        extensions: ['.ts', '.tsx'],
      };

      const result = await scanner.scanDirectory(options);

      // Should skip the constants file with no exports
      expect(result.modules).toHaveLength(1);
      expect(result.modules[0]?.name).toBe('Component');
      expect(result.statistics.skippedFiles).toBe(1);
      expect(result.statistics.totalFiles).toBe(2);

      await TestUtils.cleanupTempProject(projectWithUtility);
    });
  });

  describe('processFile', () => {
    it('should process individual TypeScript files', async () => {
      const filePath = join(tempProjectDir, 'src', 'accounts', 'AccountUserHook.ts');
      const options: ScanOptions = {
        srcDir: join(tempProjectDir, 'src'),
        parallel: false,
        extensions: ['.ts', '.tsx'],
      };

      const module = await scanner.processFile(filePath, options);

      expect(module).toBeDefined();
      expect(module?.name).toBe('AccountUserHook');
      expect(module?.moduleType).toBe('Organism');
      expect(module?.exports).toContain('useAccountUser');
    });

    it('should handle malformed TypeScript files', async () => {
      const malformedProject = await TestUtils.createTempProject({
        'src': {
          'malformed.ts': 'export function incomplete() { // missing closing brace',
        },
      });

      const filePath = join(malformedProject, 'src', 'malformed.ts');
      const options: ScanOptions = {
        srcDir: join(malformedProject, 'src'),
        parallel: false,
        extensions: ['.ts'],
      };

      const module = await scanner.processFile(filePath, options);

      // Should handle gracefully and still try to extract what it can
      expect(module).toBeDefined();

      await TestUtils.cleanupTempProject(malformedProject);
    });
  });
});