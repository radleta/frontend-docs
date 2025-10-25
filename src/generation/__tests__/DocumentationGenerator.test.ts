import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { DocumentationGenerator, DocumentationGeneratorOptions } from '../DocumentationGenerator.js';
import { ComponentMetadata } from '../../types/atomic.js';
import { FileSystemUtils } from '../../utils/fileSystem.js';
import { getLogger } from '../../utils/logger.js';
import path from 'path';
import fs from 'fs/promises';
import os from 'os';

describe('DocumentationGenerator', () => {
  let testDir: string;
  let generator: DocumentationGenerator;
  let logger: ReturnType<typeof getLogger>;

  beforeEach(async () => {
    // Create temporary test directory
    testDir = await fs.mkdtemp(path.join(os.tmpdir(), 'documentation-generator-test-'));
    logger = getLogger();
    generator = new DocumentationGenerator(testDir, logger);

    // Set up test metadata structure
    await setupTestMetadata();
  });

  afterEach(async () => {
    // Clean up test directory
    if (testDir) {
      await fs.rm(testDir, { recursive: true, force: true });
    }
  });

  async function setupTestMetadata(): Promise<void> {
    // Create current metadata directory
    const currentDir = path.join(testDir, 'current');
    await fs.mkdir(currentDir, { recursive: true });

    // Create test components representing different atomic levels
    const testComponents: ComponentMetadata[] = [
      {
        id: 'button-primary',
        name: 'PrimaryButton',
        moduleType: 'Atom',
        purpose: 'Primary button component with consistent styling',
        filePath: 'src/components/atoms/PrimaryButton.tsx',
        relationships: {
          uses: [],
        },
      },
      {
        id: 'input-text',
        name: 'TextInput',
        moduleType: 'Atom',
        purpose: 'Text input component with validation support',
        filePath: 'src/components/atoms/TextInput.tsx',
        relationships: {
          uses: [],
        },
      },
      {
        id: 'form-login',
        name: 'LoginForm',
        moduleType: 'Molecule',
        purpose: 'Login form combining text inputs and buttons',
        filePath: 'src/components/molecules/LoginForm.tsx',
        relationships: {
          uses: ['button-primary', 'input-text'],
        },
      },
      {
        id: 'header-main',
        name: 'MainHeader',
        moduleType: 'Organism',
        purpose: 'Main application header with navigation',
        filePath: 'src/components/organisms/MainHeader.tsx',
        relationships: {
          uses: ['button-primary'],
        },
        navigation: {
          linksTo: ['page-dashboard', 'page-profile'],
        },
      },
      {
        id: 'layout-auth',
        name: 'AuthLayout',
        moduleType: 'Template',
        purpose: 'Layout template for authentication pages',
        filePath: 'src/layouts/AuthLayout.tsx',
        relationships: {
          uses: ['header-main'],
        },
      },
      {
        id: 'page-login',
        name: 'LoginPage',
        moduleType: 'Page',
        purpose: 'User login page',
        filePath: 'src/pages/LoginPage.tsx',
        relationships: {
          uses: ['layout-auth', 'form-login'],
        },
        navigation: {
          linksTo: ['page-dashboard'],
        },
      },
      {
        id: 'page-dashboard',
        name: 'DashboardPage',
        moduleType: 'Page',
        purpose: 'Main dashboard page',
        filePath: 'src/pages/DashboardPage.tsx',
        relationships: {
          uses: ['header-main'],
        },
        navigation: {
          linksTo: ['page-profile'],
        },
      },
      {
        id: 'page-profile',
        name: 'ProfilePage',
        moduleType: 'Page',
        purpose: 'User profile page',
        filePath: 'src/pages/ProfilePage.tsx',
        relationships: {
          uses: ['header-main'],
        },
        navigation: {
          linksTo: ['page-dashboard'],
        },
      },
    ];

    // Write metadata files
    for (const component of testComponents) {
      const filePath = path.join(currentDir, `${component.id}.json`);
      await fs.writeFile(filePath, JSON.stringify(component, null, 2));
    }

    // Create planned metadata directory with one planned component
    const plannedAdditionsDir = path.join(testDir, 'planned', 'additions');
    await fs.mkdir(plannedAdditionsDir, { recursive: true });

    const plannedComponent = {
      id: 'modal-confirm',
      name: 'ConfirmModal',
      moduleType: 'Molecule',
      purpose: 'Confirmation modal dialog (planned)',
      filePath: 'src/components/molecules/ConfirmModal.tsx',
      relationships: {
        uses: ['button-primary'],
      },
      targetMilestone: 'v2.0',
    };

    const plannedFilePath = path.join(plannedAdditionsDir, 'modal-confirm.json');
    await fs.writeFile(plannedFilePath, JSON.stringify(plannedComponent, null, 2));
  }

  describe('generate', () => {
    it('should generate complete documentation with all features enabled', async () => {
      const options: DocumentationGeneratorOptions = {
        metadataDir: testDir,
        includeValidationSummary: false, // Skip validation for test
        includeStatistics: true,
        includeComponentInventory: true,
        includeDiagrams: true,
        includePlanned: false,
      };

      const result = await generator.generate(options);

      expect(result.success).toBe(true);
      expect(result.markdownContent).toBeDefined();
      expect(result.statistics).toBeDefined();

      // Verify markdown content structure
      const content = result.markdownContent!;
      expect(content).toContain('# Component Documentation');
      expect(content).toContain('## Summary Statistics');
      expect(content).toContain('## Component Inventory');
      expect(content).toContain('## Visualizations');
      expect(content).toContain('## Generation Metadata');
    });

    it('should include all atomic levels in component inventory', async () => {
      const options: DocumentationGeneratorOptions = {
        metadataDir: testDir,
        includeValidationSummary: false,
        includeStatistics: true,
        includeComponentInventory: true,
        includeDiagrams: false,
        includePlanned: false,
      };

      const result = await generator.generate(options);

      expect(result.success).toBe(true);
      const content = result.markdownContent!;

      // Verify all atomic levels are represented
      expect(content).toContain('### Atoms (2)');
      expect(content).toContain('### Molecules (1)'); // Only current, planned excluded
      expect(content).toContain('### Organisms (1)');
      expect(content).toContain('### Templates (1)');
      expect(content).toContain('### Pages (3)');

      // Verify specific components are listed
      expect(content).toContain('button-primary');
      expect(content).toContain('PrimaryButton');
      expect(content).toContain('form-login');
      expect(content).toContain('LoginForm');
      expect(content).toContain('page-dashboard');
      expect(content).toContain('DashboardPage');
    });

    it('should include both diagram types when enabled', async () => {
      const options: DocumentationGeneratorOptions = {
        metadataDir: testDir,
        includeValidationSummary: false,
        includeStatistics: false,
        includeComponentInventory: false,
        includeDiagrams: true,
        includePlanned: false,
      };

      const result = await generator.generate(options);

      expect(result.success).toBe(true);
      const content = result.markdownContent!;

      // Verify both diagram types are included
      expect(content).toContain('Component Relationship ERD');
      expect(content).toContain('Page Navigation Flow');

      // Verify Mermaid diagram syntax
      expect(content).toContain('```mermaid');
      expect(content).toMatch(/graph\s+(TB|LR)/); // ERD or Navigation uses graph TB/LR
    });

    it('should calculate accurate statistics', async () => {
      const options: DocumentationGeneratorOptions = {
        metadataDir: testDir,
        includeValidationSummary: false,
        includeStatistics: true,
        includeComponentInventory: false,
        includeDiagrams: false,
        includePlanned: false,
      };

      const result = await generator.generate(options);

      expect(result.success).toBe(true);
      expect(result.statistics).toBeDefined();

      const stats = result.statistics!;
      expect(stats.totalComponents).toBe(8); // Only current, planned excluded
      expect(stats.countsByLevel.get('Atom')).toBe(2);
      expect(stats.countsByLevel.get('Molecule')).toBe(1);
      expect(stats.countsByLevel.get('Organism')).toBe(1);
      expect(stats.countsByLevel.get('Template')).toBe(1);
      expect(stats.countsByLevel.get('Page')).toBe(3);

      // Verify reuse metrics are calculated
      expect(stats.mostReused).toBeDefined();
      expect(stats.leastReused).toBeDefined();
      expect(stats.unusedComponents).toBeDefined();

      // button-primary should be highly reused (used by 4 components)
      const buttonUsage = stats.mostReused.find(item => item.id === 'button-primary');
      expect(buttonUsage).toBeDefined();
      expect(buttonUsage!.usageCount).toBeGreaterThan(0);
    });

    it('should include planned components when includePlanned is true', async () => {
      const options: DocumentationGeneratorOptions = {
        metadataDir: testDir,
        includeValidationSummary: false,
        includeStatistics: true,
        includeComponentInventory: true,
        includeDiagrams: false,
        includePlanned: true, // Include planned components
      };

      const result = await generator.generate(options);

      expect(result.success).toBe(true);
      expect(result.statistics).toBeDefined();

      const stats = result.statistics!;
      expect(stats.totalComponents).toBe(9); // 8 current + 1 planned
      expect(stats.countsByLevel.get('Molecule')).toBe(2); // 1 current + 1 planned

      const content = result.markdownContent!;
      expect(content).toContain('### Molecules (2)'); // Both current and planned
      expect(content).toContain('modal-confirm'); // Planned component should be included
      expect(content).toContain('ConfirmModal'); // Planned component name
    });

    it('should output markdown file when outputPath is specified', async () => {
      const outputPath = path.join(testDir, 'documentation.md');
      const options: DocumentationGeneratorOptions = {
        metadataDir: testDir,
        outputPath,
        includeValidationSummary: false,
        includeStatistics: true,
        includeComponentInventory: true,
        includeDiagrams: true,
        includePlanned: false,
      };

      const result = await generator.generate(options);

      expect(result.success).toBe(true);
      expect(result.outputPath).toBe(outputPath);

      // Verify file was created
      expect(await FileSystemUtils.exists(outputPath)).toBe(true);

      // Verify file content matches result
      const fileContent = await fs.readFile(outputPath, 'utf-8');
      expect(fileContent).toBe(result.markdownContent);
    });

    it('should handle validation errors gracefully', async () => {
      // Create a directory with valid metadata that will trigger validation errors
      // by having duplicate IDs across files
      const currentDir = path.join(testDir, 'current');
      const duplicateComponent = {
        id: 'button-primary', // Duplicate ID that already exists
        name: 'DuplicateButton',
        moduleType: 'Atom',
        purpose: 'Duplicate button component',
        filePath: 'src/components/atoms/DuplicateButton.tsx',
        relationships: {
          uses: [],
        },
      };

      const duplicatePath = path.join(currentDir, 'duplicate.json');
      await fs.writeFile(duplicatePath, JSON.stringify(duplicateComponent, null, 2));

      const options: DocumentationGeneratorOptions = {
        metadataDir: testDir,
        includeValidationSummary: true, // Enable validation
        includeStatistics: true,
        includeComponentInventory: true,
        includeDiagrams: true,
        includePlanned: false,
      };

      const result = await generator.generate(options);

      expect(result.success).toBe(false);
      expect(result.validationErrors).toBeDefined();
      expect(result.validationErrors!.length).toBeGreaterThan(0);
    });

    it('should handle empty metadata directory', async () => {
      // Create empty test directory
      const emptyDir = await fs.mkdtemp(path.join(os.tmpdir(), 'empty-test-'));

      try {
        const emptyGenerator = new DocumentationGenerator(emptyDir, logger);
        const options: DocumentationGeneratorOptions = {
          metadataDir: emptyDir,
          includeValidationSummary: false,
          includeStatistics: true,
          includeComponentInventory: true,
          includeDiagrams: true,
          includePlanned: false,
        };

        const result = await emptyGenerator.generate(options);

        expect(result.success).toBe(false);
        expect(result.validationErrors).toBeDefined();
        expect(result.validationErrors?.[0]?.message).toContain('No component metadata files found');
      } finally {
        await fs.rm(emptyDir, { recursive: true, force: true });
      }
    });

    it('should verify markdown renders correctly with valid syntax', async () => {
      const options: DocumentationGeneratorOptions = {
        metadataDir: testDir,
        includeValidationSummary: false,
        includeStatistics: true,
        includeComponentInventory: true,
        includeDiagrams: true,
        includePlanned: false,
      };

      const result = await generator.generate(options);

      expect(result.success).toBe(true);
      const content = result.markdownContent!;

      // Verify valid markdown structure
      expect(content).toMatch(/^# /m); // H1 header
      expect(content).toMatch(/^## /m); // H2 headers
      expect(content).toMatch(/^### /m); // H3 headers

      // Verify table syntax
      expect(content).toMatch(/\|.*\|.*\|/); // Table rows

      // Verify Mermaid syntax is properly wrapped
      const mermaidBlocks = content.match(/```mermaid[\s\S]*?```/g);
      expect(mermaidBlocks).toBeDefined();
      expect(mermaidBlocks!.length).toBeGreaterThan(0);

      // Verify each Mermaid block has proper structure
      for (const block of mermaidBlocks!) {
        expect(block).toMatch(/```mermaid\s*\n/);
        expect(block).toMatch(/\n```$/);
        expect(block).toMatch(/(graph|flowchart)/); // Valid Mermaid diagram type
      }

      // Verify no syntax errors in markdown
      expect(content).not.toContain('```mermaid```'); // Empty blocks
      // Verify table headers and separators are properly formatted
      expect(content).toMatch(/\|\s*ID\s*\|\s*Name\s*\|\s*Description\s*\|\s*File Path\s*\|/); // Table header
      expect(content).toMatch(/\|\s*-+\s*\|\s*-+\s*\|\s*-+\s*\|\s*-+\s*\|/); // Table separator
    });
  });
});