import { describe, it, expect, beforeEach } from 'vitest';
import { DriftDetector } from '@validation/driftDetector';
import { ModuleInfo } from '@discovery/moduleTypes';
import { CurrentModuleMetadata } from '@metadata/schemas';

describe('DriftDetector', () => {
  let driftDetector: DriftDetector;

  beforeEach(() => {
    driftDetector = new DriftDetector();
  });

  const createModule = (name: string, moduleType: string, filePath: string): ModuleInfo => ({
    name,
    moduleType: moduleType as ModuleInfo['moduleType'],
    filePath,
    exports: [`export ${moduleType} ${name}`],
  });

  const createMetadata = (
    name: string,
    moduleType: string,
    purpose: string,
    domain: string
  ): CurrentModuleMetadata => ({
    name,
    moduleType: moduleType as CurrentModuleMetadata['moduleType'],
    purpose,
    domain,
  });

  describe('detectDrift', () => {
    it('should detect no drift when modules are identical', () => {
      const modules = [
        createModule('ComponentA', 'Molecule', 'src/ComponentA.tsx'),
        createModule('ComponentB', 'Molecule', 'src/ComponentB.tsx'),
      ];

      const metadata = new Map([
        ['ComponentA', createMetadata('ComponentA', 'Molecule', 'Component A', 'Domain A')],
        ['ComponentB', createMetadata('ComponentB', 'Molecule', 'Component B', 'Domain B')],
      ]);

      const result = driftDetector.detectDrift(modules, modules, metadata, metadata);

      expect(result.hasDrift).toBe(false);
      expect(result.changes).toHaveLength(0);
      expect(result.summary.total).toBe(0);
    });

    it('should detect added modules', () => {
      const previousModules = [
        createModule('ComponentA', 'Molecule', 'src/ComponentA.tsx'),
      ];

      const currentModules = [
        createModule('ComponentA', 'Molecule', 'src/ComponentA.tsx'),
        createModule('ComponentB', 'Molecule', 'src/ComponentB.tsx'),
      ];

      const metadata = new Map();

      const result = driftDetector.detectDrift(previousModules, currentModules, metadata, metadata);

      expect(result.hasDrift).toBe(true);
      expect(result.changes).toHaveLength(1);
      expect(result.changes[0].type).toBe('added');
      expect(result.changes[0].moduleName).toBe('ComponentB');
      expect(result.changes[0].severity).toBe('info');
      expect(result.summary.added).toBe(1);
    });

    it('should detect removed modules', () => {
      const previousModules = [
        createModule('ComponentA', 'Molecule', 'src/ComponentA.tsx'),
        createModule('ComponentB', 'Molecule', 'src/ComponentB.tsx'),
      ];

      const currentModules = [
        createModule('ComponentA', 'Molecule', 'src/ComponentA.tsx'),
      ];

      const metadata = new Map();

      const result = driftDetector.detectDrift(previousModules, currentModules, metadata, metadata);

      expect(result.hasDrift).toBe(true);
      expect(result.changes).toHaveLength(1);
      expect(result.changes[0].type).toBe('removed');
      expect(result.changes[0].moduleName).toBe('ComponentB');
      expect(result.changes[0].severity).toBe('warning');
      expect(result.summary.removed).toBe(1);
    });

    it('should detect module type changes', () => {
      const previousModules = [
        createModule('TestModule', 'Molecule', 'src/TestModule.tsx'),
      ];

      const currentModules = [
        createModule('TestModule', 'Organism', 'src/TestModule.ts'),
      ];

      const metadata = new Map();

      const result = driftDetector.detectDrift(previousModules, currentModules, metadata, metadata);

      expect(result.hasDrift).toBe(true);
      expect(result.changes.length).toBeGreaterThan(0);

      // Find the module type change
      const moduleTypeChange = result.changes.find(c => c.field === 'moduleType');
      expect(moduleTypeChange).toBeDefined();
      expect(moduleTypeChange?.type).toBe('modified');
      expect(moduleTypeChange?.oldValue).toBe('Molecule');
      expect(moduleTypeChange?.newValue).toBe('Organism');
      expect(moduleTypeChange?.severity).toBe('critical');

      // May also detect file path change from .tsx to .ts
      const filePathChange = result.changes.find(c => c.field === 'filePath');
      if (filePathChange) {
        expect(filePathChange.oldValue).toBe('src/TestModule.tsx');
        expect(filePathChange.newValue).toBe('src/TestModule.ts');
      }
    });

    it('should detect file path changes', () => {
      const previousModules = [
        createModule('ComponentA', 'Molecule', 'src/old/ComponentA.tsx'),
      ];

      const currentModules = [
        createModule('ComponentA', 'Molecule', 'src/new/ComponentA.tsx'),
      ];

      const metadata = new Map();

      const result = driftDetector.detectDrift(previousModules, currentModules, metadata, metadata);

      expect(result.hasDrift).toBe(true);
      expect(result.changes).toHaveLength(1);
      expect(result.changes[0].type).toBe('modified');
      expect(result.changes[0].field).toBe('filePath');
      expect(result.changes[0].oldValue).toBe('src/old/ComponentA.tsx');
      expect(result.changes[0].newValue).toBe('src/new/ComponentA.tsx');
      expect(result.changes[0].severity).toBe('info');
    });

    it('should detect export changes', () => {
      const previousModules = [
        {
          name: 'ComponentA',
          moduleType: 'Molecule' as ModuleInfo['moduleType'],
          filePath: 'src/ComponentA.tsx',
          exports: ['ComponentA', 'useComponentA'],
        },
      ];

      const currentModules = [
        {
          name: 'ComponentA',
          moduleType: 'Molecule' as ModuleInfo['moduleType'],
          filePath: 'src/ComponentA.tsx',
          exports: ['ComponentA', 'ComponentAProps'],
        },
      ];

      const metadata = new Map();

      const result = driftDetector.detectDrift(previousModules, currentModules, metadata, metadata);

      expect(result.hasDrift).toBe(true);
      expect(result.changes).toHaveLength(2);

      const addedExport = result.changes.find(c => c.newValue === 'ComponentAProps');
      const removedExport = result.changes.find(c => c.oldValue === 'useComponentA');

      expect(addedExport).toBeDefined();
      expect(addedExport?.type).toBe('modified');
      expect(addedExport?.field).toBe('exports');
      expect(addedExport?.severity).toBe('info');

      expect(removedExport).toBeDefined();
      expect(removedExport?.type).toBe('modified');
      expect(removedExport?.field).toBe('exports');
      expect(removedExport?.severity).toBe('warning');
    });

    it('should detect metadata changes', () => {
      const modules = [
        createModule('ComponentA', 'Molecule', 'src/ComponentA.tsx'),
      ];

      const previousMetadata = new Map([
        ['ComponentA', createMetadata('ComponentA', 'Molecule', 'Old purpose', 'Old Domain')],
      ]);

      const currentMetadata = new Map([
        ['ComponentA', createMetadata('ComponentA', 'Organism', 'New purpose', 'New Domain')],
      ]);

      const result = driftDetector.detectDrift(modules, modules, previousMetadata, currentMetadata);

      expect(result.hasDrift).toBe(true);
      expect(result.changes.length).toBeGreaterThan(0);

      const purposeChange = result.changes.find(c => c.field === 'purpose');
      expect(purposeChange).toBeDefined();
      expect(purposeChange?.oldValue).toBe('Old purpose');
      expect(purposeChange?.newValue).toBe('New purpose');

      const domainChange = result.changes.find(c => c.field === 'domain');
      expect(domainChange).toBeDefined();
      expect(domainChange?.oldValue).toBe('Old Domain');
      expect(domainChange?.newValue).toBe('New Domain');
    });

    it('should detect added and removed metadata', () => {
      const modules = [
        createModule('ComponentA', 'Molecule', 'src/ComponentA.tsx'),
        createModule('ComponentB', 'Molecule', 'src/ComponentB.tsx'),
      ];

      const previousMetadata = new Map([
        ['ComponentA', createMetadata('ComponentA', 'Molecule', 'Component A', 'Domain A')],
        ['ComponentC', createMetadata('ComponentC', 'Molecule', 'Component C', 'Domain C')],
      ]);

      const currentMetadata = new Map([
        ['ComponentA', createMetadata('ComponentA', 'Molecule', 'Component A', 'Domain A')],
        ['ComponentB', createMetadata('ComponentB', 'Molecule', 'Component B', 'Domain B')],
      ]);

      const result = driftDetector.detectDrift(modules, modules, previousMetadata, currentMetadata);

      expect(result.hasDrift).toBe(true);

      const addedMetadata = result.changes.find(c => c.type === 'added' && c.field === 'metadata');
      expect(addedMetadata).toBeDefined();
      expect(addedMetadata?.moduleName).toBe('ComponentB');

      const removedMetadata = result.changes.find(c => c.type === 'removed' && c.field === 'metadata');
      expect(removedMetadata).toBeDefined();
      expect(removedMetadata?.moduleName).toBe('ComponentC');
    });
  });

  describe('generateDriftReport', () => {
    it('should generate report for no drift', () => {
      const result = {
        hasDrift: false,
        changes: [],
        summary: { added: 0, removed: 0, modified: 0, total: 0 },
      };

      const report = driftDetector.generateDriftReport(result);

      expect(report).toContain('No architectural drift detected');
      expect(report).toContain('✅');
    });

    it('should generate report with changes grouped by severity', () => {
      const result = {
        hasDrift: true,
        changes: [
          {
            type: 'modified' as const,
            moduleName: 'ComponentA',
            field: 'moduleType',
            severity: 'critical' as const,
            description: 'Critical change',
            oldValue: 'old',
            newValue: 'new',
          },
          {
            type: 'modified' as const,
            moduleName: 'ComponentB',
            field: 'purpose',
            severity: 'warning' as const,
            description: 'Warning change',
            oldValue: 'old',
            newValue: 'new',
          },
          {
            type: 'added' as const,
            moduleName: 'ComponentC',
            severity: 'info' as const,
            description: 'Info change',
            newValue: 'new',
          },
        ],
        summary: { added: 1, removed: 0, modified: 2, total: 3 },
      };

      const report = driftDetector.generateDriftReport(result);

      expect(report).toContain('🚨 Critical Changes');
      expect(report).toContain('⚠️ Warning Changes');
      expect(report).toContain('ℹ️ Informational Changes');
      expect(report).toContain('Total Changes**: 3');
      expect(report).toContain('Added**: 1');
      expect(report).toContain('Modified**: 2');
    });
  });
});