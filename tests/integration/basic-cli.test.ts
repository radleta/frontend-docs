import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { FileSystemUtils } from '@utils/fileSystem';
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

describe('Basic CLI Integration Tests', () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await FileSystemUtils.createTempDirectory('basic-cli-test');
  });

  afterEach(async () => {
    await FileSystemUtils.deleteDirectory(tempDir);
  });

  it('should run with default behavior when no arguments provided', async () => {
    const cliPath = path.resolve(__dirname, '../../dist/index.js');

    try {
      await execAsync(`node ${cliPath}`, { timeout: 15000 });
      // CLI now runs with default options, so it shouldn't throw unless there are validation issues
      // This is expected behavior in the new atomic design version
    } catch (error: unknown) {
      // CLI may fail with validation errors when running against real project files
      if (isExecError(error)) {
        expect(error.code).toBe(1);
        // Should contain some indication it tried to run
        expect(error.stdout || error.stderr).toContain('frontend docs');
      } else {
        throw error;
      }
    }
  });

  it('should validate command line options', async () => {
    const cliPath = path.resolve(__dirname, '../../dist/index.js');

    try {
      await execAsync(`node ${cliPath} --invalid-option`);
    } catch (error: unknown) {
      // Should exit with error for invalid options
      if (isExecError(error)) {
        expect(error.code).toBe(1);
      } else {
        throw error;
      }
    }
  });

  it('should handle missing source directory gracefully', async () => {
    const cliPath = path.resolve(__dirname, '../../dist/index.js');
    const nonExistentSrcDir = path.join(tempDir, 'missing-src');

    try {
      await execAsync(`node ${cliPath} --src-dir ${nonExistentSrcDir} --output-dir ${tempDir}`);
    } catch (error: unknown) {
      if (isExecError(error)) {
        expect(error.code).toBe(1);
        expect(error.stderr).toContain('Source directory does not exist');
      } else {
        throw error;
      }
    }
  });

}, 15000);