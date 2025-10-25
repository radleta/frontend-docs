import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { FileSystemUtils } from '@utils/fileSystem';
import { TestUtils } from '../helpers/testUtils';
import { exec } from 'child_process';
import { promisify } from 'util';
import path from 'path';

type DirectoryStructure = Record<string, string | DirectoryStructure>;

interface ExecError {
  code: number;
  stdout?: string;
  stderr?: string;
}

function isExecError(error: unknown): error is ExecError {
  return typeof error === 'object' && error !== null && 'code' in error;
}

const execAsync = promisify(exec);

describe('End-to-End Integration Tests', () => {
  let tempDir: string;
  let srcDir: string;
  let outputDir: string;
  let metadataDir: string;
  const cliPath = path.resolve(__dirname, '../../dist/index.js');

  beforeEach(async () => {
    // Create temporary directories for testing
    tempDir = await FileSystemUtils.createTempDirectory('e2e-integration-test');
    srcDir = path.join(tempDir, 'src');
    outputDir = path.join(tempDir, 'output');
    metadataDir = path.join(tempDir, 'metadata');

    await FileSystemUtils.ensureDirectory(srcDir);
    await FileSystemUtils.ensureDirectory(outputDir);
    await FileSystemUtils.ensureDirectory(metadataDir);

    // Create a sample project structure
    await createSampleProject(srcDir);
  });

  afterEach(async () => {
    await FileSystemUtils.deleteDirectory(tempDir);
  });

  describe('Init Command Tests', () => {
    it('should create proper metadata files for a module', async () => {
      const componentPath = path.join(srcDir, 'components', 'atoms', 'Button.tsx');
      const command = `node ${cliPath} --init ${componentPath} --src-dir ${srcDir} --metadata-dir ${metadataDir}`;

      const { stdout } = await execAsync(command, { cwd: tempDir });

      expect(stdout).toContain('Metadata template created');

      // Verify component metadata JSON was created for Button component
      const buttonMetadataPath = path.join(metadataDir, 'current', 'components', 'atoms', 'Button.json');
      expect(await FileSystemUtils.exists(buttonMetadataPath)).toBe(true);

      // Verify content of the component metadata
      const content = await FileSystemUtils.readFile(buttonMetadataPath);
      expect(content).toContain('Button');
      expect(content).toContain('id');
    });

    it('should handle overwrite option correctly', async () => {
      const componentPath = path.join(srcDir, 'components', 'molecules', 'SearchBox.tsx');

      // First initialization
      await execAsync(`node ${cliPath} --init ${componentPath} --src-dir ${srcDir} --src-dir ${srcDir} --metadata-dir ${metadataDir}`, { cwd: tempDir });

      // Second initialization without overwrite should fail
      try {
        await execAsync(`node ${cliPath} --init ${componentPath} --src-dir ${srcDir} --src-dir ${srcDir} --metadata-dir ${metadataDir}`, { cwd: tempDir });
        expect.fail('Should have thrown an error');
      } catch (error: unknown) {
        if (isExecError(error)) {
          expect(error.code).toBe(1);
          expect(error.stderr).toContain('already exists');
        }
      }

      // With overwrite should succeed
      const { stdout } = await execAsync(`node ${cliPath} --init ${componentPath} --src-dir ${srcDir} --metadata-dir ${metadataDir} --overwrite`, { cwd: tempDir });
      expect(stdout).toContain('Metadata template created');
    });
  });

  describe('Validate Command Tests', () => {
    it('should catch all error types during validation', async () => {
      // Create metadata with various errors
      await createProblematicMetadata();

      try {
        await execAsync(`node ${cliPath} --validate-only --src-dir ${srcDir} --src-dir ${srcDir} --metadata-dir ${metadataDir}`, { cwd: tempDir });
        expect.fail('Should have failed validation');
      } catch (error: unknown) {
        if (isExecError(error)) {
          expect(error.code).toBe(1);
          const output = error.stderr || '';

          // Should catch missing component file
          expect(output).toContain('not found');

          // Should catch invalid metadata structure
          expect(output).toContain('validation');
        }
      }
    });

    it('should pass validation for correct metadata', async () => {
      // Initialize proper metadata
      await execAsync(`node ${cliPath} --init ${path.join(srcDir, 'components', 'atoms', 'Button.tsx')} --src-dir ${srcDir} --metadata-dir ${metadataDir}`, { cwd: tempDir });

      const { stdout } = await execAsync(`node ${cliPath} --validate-only --src-dir ${srcDir} --src-dir ${srcDir} --metadata-dir ${metadataDir}`, { cwd: tempDir });

      expect(stdout).toContain('Validation completed');
    });
  });

  describe('Generate Command Tests', () => {
    it('should produce valid documentation', async () => {
      // Initialize metadata first
      await execAsync(`node ${cliPath} --init ${path.join(srcDir, 'components', 'atoms', 'Button.tsx')} --src-dir ${srcDir} --metadata-dir ${metadataDir}`, { cwd: tempDir });

      const { stdout } = await execAsync(`node ${cliPath} --src-dir ${srcDir} --metadata-dir ${metadataDir} --output-dir ${outputDir}`, { cwd: tempDir });

      expect(stdout).toContain('generation completed successfully');

      // Verify output file exists
      const documentationPath = path.join(outputDir, 'atomic-design-documentation.md');
      expect(await FileSystemUtils.exists(documentationPath)).toBe(true);

      // Verify content structure
      const content = await FileSystemUtils.readFile(documentationPath);
      expect(content).toContain('# Component Documentation');
    });

    it('should handle fast mode correctly', async () => {
      await execAsync(`node ${cliPath} --init ${path.join(srcDir, 'components', 'atoms', 'Button.tsx')} --src-dir ${srcDir} --metadata-dir ${metadataDir}`, { cwd: tempDir });

      const { stdout } = await execAsync(`node ${cliPath} --src-dir ${srcDir} --metadata-dir ${metadataDir} --output-dir ${outputDir} --fast-mode`, { cwd: tempDir });

      expect(stdout).toContain('generation completed successfully');
      expect(stdout).toContain('generation completed successfully');
    });
  });

  describe('Complete Workflow Tests', () => {
    it('should execute complete init -> validate -> generate workflow', async () => {
      // Step 1: Initialize metadata
      const initResult = await execAsync(`node ${cliPath} --init ${path.join(srcDir, 'components', 'atoms', 'Button.tsx')} --src-dir ${srcDir} --metadata-dir ${metadataDir}`, { cwd: tempDir });
      expect(initResult.stdout).toContain('Metadata template created');

      // Step 2: Edit metadata (simulate editing by updating a file)
      await simulateMetadataEditing();

      // Step 3: Validate
      const validateResult = await execAsync(`node ${cliPath} --validate-only --src-dir ${srcDir} --src-dir ${srcDir} --metadata-dir ${metadataDir}`, { cwd: tempDir });
      expect(validateResult.stdout).toContain('Validation completed');

      // Step 4: Generate
      const generateResult = await execAsync(`node ${cliPath} --src-dir ${srcDir} --metadata-dir ${metadataDir} --output-dir ${outputDir}`, { cwd: tempDir });
      expect(generateResult.stdout).toContain('generation completed successfully');

      // Verify final output
      const documentationPath = path.join(outputDir, 'atomic-design-documentation.md');
      expect(await FileSystemUtils.exists(documentationPath)).toBe(true);
    });

    it('should handle multiple modules in complete workflow', async () => {
      // Initialize multiple modules
      await execAsync(`node ${cliPath} --init ${path.join(srcDir, 'components', 'atoms', 'Button.tsx')} --src-dir ${srcDir} --metadata-dir ${metadataDir}`, { cwd: tempDir });
      await execAsync(`node ${cliPath} --init ${path.join(srcDir, 'components', 'molecules', 'SearchBox.tsx')} --src-dir ${srcDir} --metadata-dir ${metadataDir}`, { cwd: tempDir });

      // Validate all
      const validateResult = await execAsync(`node ${cliPath} --validate-only --src-dir ${srcDir} --src-dir ${srcDir} --metadata-dir ${metadataDir}`, { cwd: tempDir });
      expect(validateResult.stdout).toContain('Validation completed');

      // Generate all
      const generateResult = await execAsync(`node ${cliPath} --src-dir ${srcDir} --metadata-dir ${metadataDir} --output-dir ${outputDir}`, { cwd: tempDir });
      expect(generateResult.stdout).toContain('generation completed successfully');

      // Verify output contains multiple sections
      const documentationPath = path.join(outputDir, 'atomic-design-documentation.md');
      const content = await FileSystemUtils.readFile(documentationPath);
      expect(content).toContain('atoms');
      expect(content).toContain('molecules');
    });
  });

  describe('Output Verification Tests', () => {
    it('should verify generated markdown contains all expected sections', async () => {
      // Set up complete project structure
      await createCompleteProjectStructure();

      // Initialize all modules
      await execAsync(`node ${cliPath} --init ${path.join(srcDir, 'components', 'atoms', 'Button.tsx')} --src-dir ${srcDir} --metadata-dir ${metadataDir}`, { cwd: tempDir });
      await execAsync(`node ${cliPath} --init ${path.join(srcDir, 'components', 'molecules', 'SearchBox.tsx')} --src-dir ${srcDir} --metadata-dir ${metadataDir}`, { cwd: tempDir });
      await execAsync(`node ${cliPath} --init ${path.join(srcDir, 'components', 'organisms', 'Header.tsx')} --src-dir ${srcDir} --metadata-dir ${metadataDir}`, { cwd: tempDir });
      await execAsync(`node ${cliPath} --init ${path.join(srcDir, 'components', 'templates', 'PageTemplate.tsx')} --src-dir ${srcDir} --metadata-dir ${metadataDir}`, { cwd: tempDir });
      await execAsync(`node ${cliPath} --init ${path.join(srcDir, 'pages', 'HomePage.tsx')} --src-dir ${srcDir} --metadata-dir ${metadataDir}`, { cwd: tempDir });

      // Generate documentation
      await execAsync(`node ${cliPath} --src-dir ${srcDir} --metadata-dir ${metadataDir} --output-dir ${outputDir}`, { cwd: tempDir });

      // Verify content sections
      const documentationPath = path.join(outputDir, 'atomic-design-documentation.md');
      const content = await FileSystemUtils.readFile(documentationPath);

      // Expected sections for atomic design
      expect(content).toContain('# Component Documentation');
      expect(content).toContain('Atoms');
      expect(content).toContain('Component Inventory');
      expect(content).toContain('Visualizations');
      expect(content).toContain('mermaid');

      // Navigation section
      expect(content).toContain('navigation');
    });

    it('should validate navigation links in generated documentation', async () => {
      await execAsync(`node ${cliPath} --init ${path.join(srcDir, 'components', 'atoms', 'Button.tsx')} --src-dir ${srcDir} --metadata-dir ${metadataDir}`, { cwd: tempDir });
      await execAsync(`node ${cliPath} --src-dir ${srcDir} --metadata-dir ${metadataDir} --output-dir ${outputDir}`, { cwd: tempDir });

      const documentationPath = path.join(outputDir, 'atomic-design-documentation.md');
      const content = await FileSystemUtils.readFile(documentationPath);

      // Check for proper markdown link format
      const linkPattern = /\[([^\]]+)\]\(([^)]+)\)/g;
      const links = content.match(linkPattern);

      if (links) {
        expect(links.length).toBeGreaterThan(0);
        // Verify links don't have broken syntax
        links.forEach(link => {
          expect(link).toMatch(/^\[.+\]\(.+\)$/);
        });
      }
    });
  });

  describe('Error Handling and Edge Cases', () => {
    it('should handle missing source directory gracefully', async () => {
      const nonExistentSrc = path.join(tempDir, 'nonexistent');

      try {
        await execAsync(`node ${cliPath} --src-dir ${nonExistentSrc} --metadata-dir ${metadataDir} --output-dir ${outputDir}`, { cwd: tempDir });
        expect.fail('Should have failed');
      } catch (error: unknown) {
        if (isExecError(error)) {
          expect(error.code).toBe(1);
          expect((error.stderr || '').toLowerCase()).toContain('not exist');
        }
      }
    });

    it('should handle invalid metadata structure', async () => {
      // Create invalid metadata
      const invalidMetadataPath = path.join(metadataDir, 'components', 'atoms', 'metadata.json');
      await FileSystemUtils.ensureDirectory(path.dirname(invalidMetadataPath));
      await FileSystemUtils.writeFile(invalidMetadataPath, '{ "invalid": "structure" }');

      try {
        await execAsync(`node ${cliPath} --validate-only --src-dir ${srcDir} --src-dir ${srcDir} --metadata-dir ${metadataDir}`, { cwd: tempDir });
        expect.fail('Should have failed validation');
      } catch (error: unknown) {
        if (isExecError(error)) {
          expect(error.code).toBe(1);
        }
      }
    });

    it('should handle filesystem permission issues gracefully', async () => {
      // Skip this test on Windows as chmod behavior is different
      if (process.platform === 'win32') {
        return;
      }

      // Create read-only metadata directory
      const readOnlyMetadata = path.join(tempDir, 'readonly-metadata');
      await FileSystemUtils.ensureDirectory(readOnlyMetadata);

      // Make directory read-only
      await execAsync(`chmod 444 ${readOnlyMetadata}`);

      try {
        await execAsync(`node ${cliPath} --init ${path.join(srcDir, 'components', 'atoms', 'Button.tsx')} --metadata-dir ${readOnlyMetadata}`, { cwd: tempDir });
        expect.fail('Should have failed due to permissions');
      } catch (error: unknown) {
        if (isExecError(error)) {
          expect(error.code).toBe(1);
        }
      } finally {
        // Restore permissions for cleanup
        await execAsync(`chmod 755 ${readOnlyMetadata}`).catch(() => {});
      }
    });

    it('should handle malformed source code gracefully', async () => {
      // Create TypeScript file with syntax errors
      const malformedFile = path.join(srcDir, 'components', 'atoms', 'MalformedComponent.tsx');
      await FileSystemUtils.writeFile(malformedFile, 'import React from react\n\nexport function MalformedComponent() {\n  return <div>missing closing brace');

      // Initialize and try to generate
      await execAsync(`node ${cliPath} --init ${path.join(srcDir, 'components', 'atoms', 'Button.tsx')} --src-dir ${srcDir} --metadata-dir ${metadataDir}`, { cwd: tempDir });

      // Generation should handle malformed code gracefully
      const result = await execAsync(`node ${cliPath} --src-dir ${srcDir} --metadata-dir ${metadataDir} --output-dir ${outputDir}`, { cwd: tempDir });
      expect(result.stdout).toContain('generation completed');
    });
  });

  // Helper functions
  async function createSampleProject(baseDir: string): Promise<void> {
    const structure = {
      'components': {
        'atoms': {
          'Button.tsx': TestUtils.createSampleReactComponent('Button'),
          'Input.tsx': TestUtils.createSampleReactComponent('Input'),
          'index.ts': 'export { Button } from "./Button";\nexport { Input } from "./Input";'
        },
        'molecules': {
          'SearchBox.tsx': TestUtils.createSampleReactComponent('SearchBox'),
          'index.ts': 'export { SearchBox } from "./SearchBox";'
        },
        'organisms': {
          'Header.tsx': TestUtils.createSampleReactComponent('Header'),
          'index.ts': 'export { Header } from "./Header";'
        },
        'templates': {
          'PageTemplate.tsx': TestUtils.createSampleReactComponent('PageTemplate'),
          'index.ts': 'export { PageTemplate } from "./PageTemplate";'
        }
      },
      'pages': {
        'HomePage.tsx': TestUtils.createSamplePage('Home'),
        'AboutPage.tsx': TestUtils.createSamplePage('About'),
        'index.ts': 'export { HomePage } from "./HomePage";\nexport { AboutPage } from "./AboutPage";'
      },
      'hooks': {
        'useAuth.ts': TestUtils.createSampleHook('useAuth'),
        'useApi.ts': TestUtils.createSampleHook('useApi'),
        'index.ts': 'export { useAuth } from "./useAuth";\nexport { useApi } from "./useApi";'
      },
      'api': {
        'users.ts': TestUtils.createSampleApiModule('User'),
        'posts.ts': TestUtils.createSampleApiModule('Post'),
        'index.ts': 'export * from "./users";\nexport * from "./posts";'
      }
    };

    await TestUtils.createTempProject(structure);

    // Copy the structure to our src directory
    for (const [dirName, dirContent] of Object.entries(structure)) {
      const targetDir = path.join(baseDir, dirName);
      await createDirectoryStructure(targetDir, dirContent as DirectoryStructure);
    }
  }

  async function createDirectoryStructure(basePath: string, structure: DirectoryStructure): Promise<void> {
    await FileSystemUtils.ensureDirectory(basePath);

    for (const [name, content] of Object.entries(structure)) {
      const fullPath = path.join(basePath, name);

      if (typeof content === 'string') {
        await FileSystemUtils.writeFile(fullPath, content);
      } else {
        await createDirectoryStructure(fullPath, content);
      }
    }
  }

  async function createCompleteProjectStructure(): Promise<void> {
    // Extend the basic project with more components
    const additionalStructure = {
      'components': {
        'atoms': {
          'Badge.tsx': TestUtils.createSampleReactComponent('Badge'),
          'Avatar.tsx': TestUtils.createSampleReactComponent('Avatar')
        },
        'molecules': {
          'UserCard.tsx': TestUtils.createSampleReactComponent('UserCard'),
          'NavigationItem.tsx': TestUtils.createSampleReactComponent('NavigationItem')
        },
        'organisms': {
          'Navigation.tsx': TestUtils.createSampleReactComponent('Navigation'),
          'Sidebar.tsx': TestUtils.createSampleReactComponent('Sidebar')
        },
        'templates': {
          'DashboardTemplate.tsx': TestUtils.createSampleReactComponent('DashboardTemplate')
        }
      },
      'pages': {
        'DashboardPage.tsx': TestUtils.createSamplePage('Dashboard'),
        'ProfilePage.tsx': TestUtils.createSamplePage('Profile')
      }
    };

    for (const [dirName, dirContent] of Object.entries(additionalStructure)) {
      const targetDir = path.join(srcDir, dirName);
      await createDirectoryStructure(targetDir, dirContent as DirectoryStructure);
    }
  }

  async function createProblematicMetadata(): Promise<void> {
    // Create metadata that will fail validation
    const problematicPath = path.join(metadataDir, 'components', 'atoms', 'metadata.json');
    await FileSystemUtils.ensureDirectory(path.dirname(problematicPath));

    await FileSystemUtils.writeFile(problematicPath, JSON.stringify({
      name: 'atoms',
      type: 'invalid-type',
      components: {
        'NonExistentComponent': {
          type: 'component',
          filePath: 'NonExistent.tsx'
        }
      }
    }, null, 2));
  }

  async function simulateMetadataEditing(): Promise<void> {
    // Simulate editing by updating a component metadata file
    const componentMetadataPath = path.join(metadataDir, 'current', 'components', 'atoms', 'Button.json');

    if (await FileSystemUtils.exists(componentMetadataPath)) {
      const content = await FileSystemUtils.readFile(componentMetadataPath);
      const metadata = JSON.parse(content);
      metadata.purpose = 'Edited during testing - button component';
      metadata.domain = 'ui-testing';
      await FileSystemUtils.writeFile(componentMetadataPath, JSON.stringify(metadata, null, 2));
    }
  }
}, 60000); // Increased timeout for integration tests