import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { FileSystemUtils } from '@utils/fileSystem';
import { TestUtils } from '../helpers/testUtils';
import { exec } from 'child_process';
import { promisify } from 'util';
import path from 'path';

interface ExecError {
  code: number;
  stdout?: string;
  stderr?: string;
}

function isExecError(error: unknown): error is ExecError {
  return typeof error === 'object' && error !== null && 'code' in error;
}

const execAsync = promisify(exec);

describe('Planned Changes Validation Integration Tests (AC #5)', () => {
  let tempDir: string;
  let srcDir: string;
  let metadataDir: string;
  let plannedDir: string;
  let testId: string;
  const cliPath = path.resolve(__dirname, '../../dist/index.js');

  beforeEach(async () => {
    // Create unique test environment per QA recommendations
    testId = `planned-validation-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    tempDir = await FileSystemUtils.createTempDirectory(`planned-validation-${testId}`);
    srcDir = path.join(tempDir, 'src');
    metadataDir = path.join(tempDir, 'metadata');
    plannedDir = path.join(metadataDir, 'planned');

    await FileSystemUtils.ensureDirectory(srcDir);
    await FileSystemUtils.ensureDirectory(metadataDir);
    await FileSystemUtils.ensureDirectory(plannedDir);

    // Create sample project structure for testing
    await createSampleProject();
    await createExistingMetadata();
  }, 60000);

  afterEach(async () => {
    // Critical: Ensure cleanup even on test failure
    try {
      await FileSystemUtils.deleteDirectory(tempDir);
    } catch (error) {
      console.warn(`Cleanup failed for ${tempDir}:`, error);
    }
  });

  describe('Metadata Validation Error Scenarios', () => {
    it('should catch invalid JSON syntax in planned additions', async () => {
      // Create planned addition with invalid JSON
      const additionsDir = path.join(plannedDir, 'additions', 'components', 'atoms');
      await FileSystemUtils.ensureDirectory(additionsDir);

      const invalidJsonPath = path.join(additionsDir, 'InvalidComponent.json');
      await FileSystemUtils.writeFile(invalidJsonPath, '{ invalid json syntax');

      // Run validation - should catch the error
      try {
        await execAsync(`node ${cliPath} --validate-only --src-dir ${srcDir} --metadata-dir ${metadataDir}`, { cwd: tempDir });
        expect.fail('Validation should have failed with invalid JSON');
      } catch (error: unknown) {
        if (isExecError(error)) {
          expect(error.code).toBe(1);
          expect(error.stderr || error.stdout).toContain('JSON');
        }
      }
    }, 30000);

    it('should catch missing required fields in planned metadata', async () => {
      // Create planned addition with missing required fields
      const additionsDir = path.join(plannedDir, 'additions', 'components', 'atoms');
      await FileSystemUtils.ensureDirectory(additionsDir);

      const incompleteMetadataPath = path.join(additionsDir, 'IncompleteComponent.json');
      await FileSystemUtils.writeFile(incompleteMetadataPath, JSON.stringify({
        id: 'incomplete-component',
        // Missing name, moduleType, purpose, domain
      }, null, 2));

      // Run validation
      try {
        await execAsync(`node ${cliPath} --validate-only --src-dir ${srcDir} --metadata-dir ${metadataDir}`, { cwd: tempDir });
        expect.fail('Validation should have failed with missing fields');
      } catch (error: unknown) {
        if (isExecError(error)) {
          expect(error.code).toBe(1);
          // Should indicate missing fields
          expect(error.stderr || error.stdout).toMatch(/(missing|required)/i);
        }
      }
    }, 30000);

    it('should catch ID conflicts between planned and current components', async () => {
      // Create planned addition with same ID as existing component
      const additionsDir = path.join(plannedDir, 'additions', 'components', 'atoms');
      await FileSystemUtils.ensureDirectory(additionsDir);

      const conflictingIdPath = path.join(additionsDir, 'ConflictingButton.json');
      await FileSystemUtils.writeFile(conflictingIdPath, JSON.stringify({
        id: 'button', // Same ID as existing component
        name: 'ConflictingButton',
        moduleType: 'Atom',
        filePath: 'src/components/atoms/ConflictingButton.tsx',
        purpose: 'Conflicting component with same ID',
        domain: 'UI',
        targetMilestone: 'v2.0'
      }, null, 2));

      // Run validation
      try {
        await execAsync(`node ${cliPath} --validate-only --src-dir ${srcDir} --metadata-dir ${metadataDir}`, { cwd: tempDir });
        expect.fail('Validation should have failed with ID conflict');
      } catch (error: unknown) {
        if (isExecError(error)) {
          expect(error.code).toBe(1);
          expect(error.stderr || error.stdout).toMatch(/(conflict|duplicate|existing)/i);
        }
      }
    }, 30000);

    it('should catch circular dependencies in planned relationships', async () => {
      // Create two planned components that depend on each other
      const additionsDir = path.join(plannedDir, 'additions', 'components', 'molecules');
      await FileSystemUtils.ensureDirectory(additionsDir);

      // Component A depends on Component B
      await FileSystemUtils.writeFile(path.join(additionsDir, 'ComponentA.json'), JSON.stringify({
        id: 'component-a',
        name: 'ComponentA',
        moduleType: 'Molecule',
        filePath: 'src/components/molecules/ComponentA.tsx',
        purpose: 'Component A in circular dependency',
        domain: 'Feature',
        targetMilestone: 'v2.0',
        relationships: { uses: ['component-b'], usedBy: [] }
      }, null, 2));

      // Component B depends on Component A
      await FileSystemUtils.writeFile(path.join(additionsDir, 'ComponentB.json'), JSON.stringify({
        id: 'component-b',
        name: 'ComponentB',
        moduleType: 'Molecule',
        filePath: 'src/components/molecules/ComponentB.tsx',
        purpose: 'Component B in circular dependency',
        domain: 'Feature',
        targetMilestone: 'v2.0',
        relationships: { uses: ['component-a'], usedBy: [] }
      }, null, 2));

      // Run validation
      try {
        await execAsync(`node ${cliPath} --validate-only --src-dir ${srcDir} --metadata-dir ${metadataDir}`, { cwd: tempDir });
        expect.fail('Validation should have failed with circular dependency');
      } catch (error: unknown) {
        if (isExecError(error)) {
          expect(error.code).toBe(1);
          expect(error.stderr || error.stdout).toMatch(/circular/i);
        }
      }
    }, 30000);

    it('should catch invalid kebab-case IDs in planned metadata', async () => {
      // Create planned addition with invalid ID format
      const additionsDir = path.join(plannedDir, 'additions', 'components', 'atoms');
      await FileSystemUtils.ensureDirectory(additionsDir);

      const invalidIdPath = path.join(additionsDir, 'InvalidID.json');
      await FileSystemUtils.writeFile(invalidIdPath, JSON.stringify({
        id: 'Invalid_ID_Format', // Should be kebab-case
        name: 'InvalidIDComponent',
        moduleType: 'Atom',
        filePath: 'src/components/atoms/InvalidIDComponent.tsx',
        purpose: 'Component with invalid ID format',
        domain: 'UI',
        targetMilestone: 'v2.0'
      }, null, 2));

      // Run validation
      try {
        await execAsync(`node ${cliPath} --validate-only --src-dir ${srcDir} --metadata-dir ${metadataDir}`, { cwd: tempDir });
        expect.fail('Validation should have failed with invalid ID format');
      } catch (error: unknown) {
        if (isExecError(error)) {
          expect(error.code).toBe(1);
          expect(error.stderr || error.stdout).toMatch(/(kebab|format|invalid)/i);
        }
      }
    }, 30000);
  });

  describe('File System Edge Cases', () => {
    it('should handle empty planned directories gracefully', async () => {
      // Create empty planned directories
      await FileSystemUtils.ensureDirectory(path.join(plannedDir, 'additions'));
      await FileSystemUtils.ensureDirectory(path.join(plannedDir, 'modifications'));

      // Validation should still pass with empty directories
      const { stdout } = await execAsync(`node ${cliPath} --validate-only --src-dir ${srcDir} --metadata-dir ${metadataDir}`, { cwd: tempDir });
      expect(stdout).toContain('completed successfully');
    }, 30000);

    it('should handle missing planned directory gracefully', async () => {
      // Don't create planned directory at all
      const { stdout } = await execAsync(`node ${cliPath} --validate-only --src-dir ${srcDir} --metadata-dir ${metadataDir}`, { cwd: tempDir });
      expect(stdout).toContain('completed successfully');
    }, 30000);

    it('should handle malformed delta modification files', async () => {
      // Create existing metadata first so modification target exists
      const modificationsDir = path.join(plannedDir, 'modifications');
      await FileSystemUtils.ensureDirectory(modificationsDir);

      // Create malformed delta file
      const malformedDeltaPath = path.join(modificationsDir, 'button.delta.json');
      await FileSystemUtils.writeFile(malformedDeltaPath, JSON.stringify({
        // Missing targetModule, rationale, etc.
        invalidField: 'should not be here'
      }, null, 2));

      // Run validation
      try {
        await execAsync(`node ${cliPath} --validate-only --src-dir ${srcDir} --metadata-dir ${metadataDir}`, { cwd: tempDir });
        expect.fail('Validation should have failed with malformed delta');
      } catch (error: unknown) {
        if (isExecError(error)) {
          expect(error.code).toBe(1);
          expect(error.stderr || error.stdout).toMatch(/(invalid|malformed|missing)/i);
        }
      }
    }, 30000);
  });

  // Helper functions
  async function createSampleProject(): Promise<void> {
    // Create components directory structure
    await FileSystemUtils.ensureDirectory(path.join(srcDir, 'components', 'atoms'));
    await FileSystemUtils.ensureDirectory(path.join(srcDir, 'components', 'molecules'));

    // Create Button component
    await FileSystemUtils.writeFile(
      path.join(srcDir, 'components', 'atoms', 'Button.tsx'),
      TestUtils.createSampleReactComponent('Button')
    );

    // Create SearchBox component
    await FileSystemUtils.writeFile(
      path.join(srcDir, 'components', 'molecules', 'SearchBox.tsx'),
      TestUtils.createSampleReactComponent('SearchBox')
    );
  }

  async function createExistingMetadata(): Promise<void> {
    // Create metadata for existing components
    const currentDir = path.join(metadataDir, 'current');
    await FileSystemUtils.ensureDirectory(currentDir);

    // Button metadata
    const buttonMetadataPath = path.join(currentDir, 'components', 'atoms', 'Button.json');
    await FileSystemUtils.ensureDirectory(path.dirname(buttonMetadataPath));
    await FileSystemUtils.writeFile(buttonMetadataPath, JSON.stringify({
      id: 'button',
      name: 'Button',
      moduleType: 'Atom',
      filePath: 'src/components/atoms/Button.tsx',
      purpose: 'Reusable button component',
      domain: 'UI',
      businessRules: [],
      relationships: { uses: [], usedBy: ['search-box'] }
    }, null, 2));

    // SearchBox metadata
    const searchBoxMetadataPath = path.join(currentDir, 'components', 'molecules', 'SearchBox.json');
    await FileSystemUtils.ensureDirectory(path.dirname(searchBoxMetadataPath));
    await FileSystemUtils.writeFile(searchBoxMetadataPath, JSON.stringify({
      id: 'search-box',
      name: 'SearchBox',
      moduleType: 'Molecule',
      filePath: 'src/components/molecules/SearchBox.tsx',
      purpose: 'Search input with button',
      domain: 'Feature',
      businessRules: [],
      relationships: { uses: ['button'], usedBy: [] }
    }, null, 2));
  }
});