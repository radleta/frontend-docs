import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import { ComponentMetadata } from '../../src/types/atomic.js';

describe('Atomic Design Generate Command Integration Tests', () => {
  let tempDir: string;
  let metadataDir: string;
  let outputDir: string;

  beforeEach(async () => {
    // Create temporary directory
    tempDir = `/tmp/atomic-generate-test-${Date.now()}-${Math.random().toString(36).substring(7)}`;
    metadataDir = path.join(tempDir, 'src-metadata');
    outputDir = path.join(tempDir, 'output');

    // Create directory structure
    fs.mkdirSync(path.join(metadataDir, 'current'), { recursive: true });
    fs.mkdirSync(outputDir, { recursive: true });

    // Create sample atomic design metadata
    await createSampleMetadata();
  });

  afterEach(() => {
    // Clean up
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('should generate atomic design documentation with manually created metadata', async () => {
    // Run the generate command
    const command = `node ${path.join(__dirname, '../../dist/index.js')} --metadata-dir ${metadataDir} --output-dir ${outputDir}`;

    let output: string;
    try {
      output = execSync(command, { encoding: 'utf8', stdio: 'pipe' });
    } catch (error: unknown) {
      const execError = error as { stderr?: string; stdout?: string };
      console.log('Command stderr:', execError.stderr);
      console.log('Command stdout:', execError.stdout);
      throw error;
    }

    // Verify output contains expected messages
    expect(output).toContain('atomic design documentation generation');
    expect(output).toContain('Generated documentation for');
    expect(output).toContain('components');

    // Verify output file was created
    const outputFile = path.join(outputDir, 'atomic-design-documentation.md');
    expect(fs.existsSync(outputFile)).toBe(true);

    // Verify content contains atomic design sections
    const content = fs.readFileSync(outputFile, 'utf8');
    expect(content).toContain('# Component Documentation');
    expect(content).toContain('## Summary Statistics');
    expect(content).toContain('## Component Inventory');
    expect(content).toContain('## Visualizations');
    expect(content).toContain('### Component Relationship ERD');
    expect(content).toContain('### Page Navigation Flow');

    // Verify it includes our sample components
    expect(content).toContain('button-primary');
    expect(content).toContain('login-form');
    expect(content).toContain('user-dashboard');
  });

  it('should stop generation when validation errors are found', async () => {
    // Create metadata that loads but has validation issues (invalid reference)
    const invalidMetadata: ComponentMetadata = {
      id: 'invalid-component',
      name: 'Invalid Component',
      moduleType: 'Atom',
      purpose: 'Test invalid metadata',
      filePath: 'src/InvalidComponent.tsx',
      relationships: {
        uses: ['non-existent-component'], // This will cause validation error
      }
    };

    fs.writeFileSync(
      path.join(metadataDir, 'current', 'InvalidComponent.json'),
      JSON.stringify(invalidMetadata, null, 2)
    );

    // Run the generate command and expect it to fail
    const command = `node ${path.join(__dirname, '../../dist/index.js')} --metadata-dir ${metadataDir} --output-dir ${outputDir}`;

    let error: unknown;
    let stdout: string = '';
    let stderr: string = '';

    try {
      const result = execSync(command, { encoding: 'utf8', stdio: 'pipe' });
      stdout = result;
    } catch (e: unknown) {
      error = e;
      const execError = e as { stdout?: string; stderr?: string };
      stdout = execError.stdout || '';
      stderr = execError.stderr || '';
    }

    expect(error).toBeDefined();
    const execError = error as { status?: number };
    expect(execError.status).toBe(1);

    // Check for validation errors in either stdout or stderr
    const allOutput = stdout + stderr;
    expect(allOutput).toContain('Validation failed');
    expect(allOutput).toContain('validation errors');

    // Verify validation report was created
    const validationReportPath = path.join(outputDir, 'validation-report.md');
    expect(fs.existsSync(validationReportPath)).toBe(true);

    const reportContent = fs.readFileSync(validationReportPath, 'utf8');
    expect(reportContent).toContain('Atomic Design Validation Report');
    expect(reportContent).toContain('INVALID REFERENCE');
  });

  async function createSampleMetadata(): Promise<void> {
    // Create sample atomic design components
    const atom: ComponentMetadata = {
      id: 'button-primary',
      name: 'Primary Button',
      moduleType: 'Atom',
      purpose: 'Primary action button component',
      filePath: 'src/components/atoms/ButtonPrimary.tsx',
      relationships: {
        uses: []
      }
    };

    const molecule: ComponentMetadata = {
      id: 'login-form',
      name: 'Login Form',
      moduleType: 'Molecule',
      purpose: 'User authentication form',
      filePath: 'src/components/molecules/LoginForm.tsx',
      relationships: {
        uses: ['button-primary']
      }
    };

    const page: ComponentMetadata = {
      id: 'login-page',
      name: 'Login Page',
      moduleType: 'Page',
      purpose: 'User login page',
      filePath: 'src/pages/LoginPage.tsx',
      relationships: {
        uses: ['login-form']
      },
      navigation: {
        linksTo: ['user-dashboard']
      }
    };

    const dashboard: ComponentMetadata = {
      id: 'user-dashboard',
      name: 'User Dashboard',
      moduleType: 'Page',
      purpose: 'Main user dashboard page',
      filePath: 'src/pages/UserDashboard.tsx',
      relationships: {
        uses: ['button-primary']
      }
    };

    // Write metadata files
    fs.writeFileSync(
      path.join(metadataDir, 'current', 'ButtonPrimary.json'),
      JSON.stringify(atom, null, 2)
    );

    fs.writeFileSync(
      path.join(metadataDir, 'current', 'LoginForm.json'),
      JSON.stringify(molecule, null, 2)
    );

    fs.writeFileSync(
      path.join(metadataDir, 'current', 'LoginPage.json'),
      JSON.stringify(page, null, 2)
    );

    fs.writeFileSync(
      path.join(metadataDir, 'current', 'UserDashboard.json'),
      JSON.stringify(dashboard, null, 2)
    );
  }
});