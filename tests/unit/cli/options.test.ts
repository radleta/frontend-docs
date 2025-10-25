import { describe, it, expect } from 'vitest';
import { validateOptions, defaultOptions, CliOptions } from '@cli/options';

describe('CLI Options', () => {
  describe('validateOptions', () => {
    it('should return no errors for valid options', () => {
      const options: CliOptions = {
        ...defaultOptions,
        srcDir: '/valid/src',
        metadataDir: '/valid/metadata',
        outputDir: '/valid/output',
      };

      const errors = validateOptions(options);
      expect(errors).toEqual([]);
    });

    it('should validate srcDir', () => {
      const options: CliOptions = {
        ...defaultOptions,
        srcDir: '',
      };

      const errors = validateOptions(options);
      expect(errors).toContain('Source directory cannot be empty');
    });

    it('should validate metadataDir', () => {
      const options: CliOptions = {
        ...defaultOptions,
        metadataDir: '   ',
      };

      const errors = validateOptions(options);
      expect(errors).toContain('Metadata directory cannot be empty');
    });

    it('should validate outputDir', () => {
      const options: CliOptions = {
        ...defaultOptions,
        outputDir: '',
      };

      const errors = validateOptions(options);
      expect(errors).toContain('Output directory cannot be empty');
    });

    it('should validate init path when provided', () => {
      const options: CliOptions = {
        ...defaultOptions,
        init: '  ',
      };

      const errors = validateOptions(options);
      expect(errors).toContain('Init path cannot be empty when specified');
    });

    it('should validate verbosity level', () => {
      const options: CliOptions = {
        ...defaultOptions,
        verbosity: 'invalid' as CliOptions['verbosity'],
      };

      const errors = validateOptions(options);
      expect(errors).toContain('Invalid verbosity level: invalid. Must be one of: quiet, normal, verbose, debug');
    });

    it('should return multiple errors when multiple fields are invalid', () => {
      const options: CliOptions = {
        ...defaultOptions,
        srcDir: '',
        metadataDir: '',
        verbosity: 'invalid' as CliOptions['verbosity'],
      };

      const errors = validateOptions(options);
      expect(errors).toHaveLength(3);
      expect(errors).toContain('Source directory cannot be empty');
      expect(errors).toContain('Metadata directory cannot be empty');
      expect(errors).toContain('Invalid verbosity level: invalid. Must be one of: quiet, normal, verbose, debug');
    });

    it('should allow valid verbosity levels', () => {
      const validLevels = ['quiet', 'normal', 'verbose', 'debug'] as const;

      for (const level of validLevels) {
        const options: CliOptions = {
          ...defaultOptions,
          verbosity: level,
        };

        const errors = validateOptions(options);
        expect(errors.filter(e => e.includes('verbosity'))).toEqual([]);
      }
    });

    it('should not validate init when undefined', () => {
      const options: CliOptions = {
        ...defaultOptions,
        init: undefined,
      };

      const errors = validateOptions(options);
      expect(errors.filter(e => e.includes('Init'))).toEqual([]);
    });

    it('should validate init when provided with valid path', () => {
      const options: CliOptions = {
        ...defaultOptions,
        init: 'src/components/MyComponent.tsx',
      };

      const errors = validateOptions(options);
      expect(errors.filter(e => e.includes('Init'))).toEqual([]);
    });
  });

  describe('planned command options', () => {
    describe('mutual exclusivity', () => {
      it('should reject when --init and --init-planned-addition are both used', () => {
        const options: CliOptions = {
          ...defaultOptions,
          init: 'src/Component.tsx',
          initPlannedAddition: 'src/NewComponent.tsx',
        };

        const errors = validateOptions(options);
        expect(errors).toContain('Cannot use multiple init options simultaneously. Please use only one of: --init, --init-planned-addition, or --init-planned-modification');
      });

      it('should reject when --init and --init-planned-modification are both used', () => {
        const options: CliOptions = {
          ...defaultOptions,
          init: 'src/Component.tsx',
          initPlannedModification: 'account-sidebar',
        };

        const errors = validateOptions(options);
        expect(errors).toContain('Cannot use multiple init options simultaneously. Please use only one of: --init, --init-planned-addition, or --init-planned-modification');
      });

      it('should reject when --init-planned-addition and --init-planned-modification are both used', () => {
        const options: CliOptions = {
          ...defaultOptions,
          initPlannedAddition: 'src/NewComponent.tsx',
          initPlannedModification: 'account-sidebar',
        };

        const errors = validateOptions(options);
        expect(errors).toContain('Cannot use multiple init options simultaneously. Please use only one of: --init, --init-planned-addition, or --init-planned-modification');
      });

      it('should reject when all three init options are used', () => {
        const options: CliOptions = {
          ...defaultOptions,
          init: 'src/Component.tsx',
          initPlannedAddition: 'src/NewComponent.tsx',
          initPlannedModification: 'account-sidebar',
        };

        const errors = validateOptions(options);
        expect(errors).toContain('Cannot use multiple init options simultaneously. Please use only one of: --init, --init-planned-addition, or --init-planned-modification');
      });

      it('should allow using only --init-planned-addition', () => {
        const options: CliOptions = {
          ...defaultOptions,
          initPlannedAddition: 'src/NewComponent.tsx',
        };

        const errors = validateOptions(options);
        expect(errors.filter(e => e.includes('init options'))).toEqual([]);
      });

      it('should allow using only --init-planned-modification', () => {
        const options: CliOptions = {
          ...defaultOptions,
          initPlannedModification: 'account-sidebar',
        };

        const errors = validateOptions(options);
        expect(errors.filter(e => e.includes('init options'))).toEqual([]);
      });
    });

    describe('initPlannedAddition validation', () => {
      it('should reject empty path', () => {
        const options: CliOptions = {
          ...defaultOptions,
          initPlannedAddition: '  ',
        };

        const errors = validateOptions(options);
        expect(errors).toContain('Init planned addition path cannot be empty when specified');
      });

      it('should accept valid path', () => {
        const options: CliOptions = {
          ...defaultOptions,
          initPlannedAddition: 'src/components/NewComponent.tsx',
        };

        const errors = validateOptions(options);
        expect(errors.filter(e => e.includes('planned addition'))).toEqual([]);
      });

      it('should not validate when undefined', () => {
        const options: CliOptions = {
          ...defaultOptions,
          initPlannedAddition: undefined,
        };

        const errors = validateOptions(options);
        expect(errors.filter(e => e.includes('planned addition'))).toEqual([]);
      });
    });

    describe('initPlannedModification validation', () => {
      it('should reject empty module ID', () => {
        const options: CliOptions = {
          ...defaultOptions,
          initPlannedModification: '  ',
        };

        const errors = validateOptions(options);
        expect(errors).toContain('Init planned modification module ID cannot be empty when specified');
      });

      it('should reject invalid kebab-case format', () => {
        const options: CliOptions = {
          ...defaultOptions,
          initPlannedModification: 'InvalidCase',
        };

        const errors = validateOptions(options);
        expect(errors).toContain("Module ID 'InvalidCase' must be in kebab-case format (e.g., 'account-sidebar')");
      });

      it('should reject module ID with uppercase letters', () => {
        const options: CliOptions = {
          ...defaultOptions,
          initPlannedModification: 'Account-Sidebar',
        };

        const errors = validateOptions(options);
        expect(errors).toContain("Module ID 'Account-Sidebar' must be in kebab-case format (e.g., 'account-sidebar')");
      });

      it('should reject module ID with underscores', () => {
        const options: CliOptions = {
          ...defaultOptions,
          initPlannedModification: 'account_sidebar',
        };

        const errors = validateOptions(options);
        expect(errors).toContain("Module ID 'account_sidebar' must be in kebab-case format (e.g., 'account-sidebar')");
      });

      it('should accept valid kebab-case module ID', () => {
        const options: CliOptions = {
          ...defaultOptions,
          initPlannedModification: 'account-sidebar',
        };

        const errors = validateOptions(options);
        expect(errors.filter(e => e.includes('planned modification'))).toEqual([]);
      });

      it('should accept kebab-case with numbers', () => {
        const options: CliOptions = {
          ...defaultOptions,
          initPlannedModification: 'sidebar-item-v2',
        };

        const errors = validateOptions(options);
        expect(errors.filter(e => e.includes('planned modification'))).toEqual([]);
      });

      it('should not validate when undefined', () => {
        const options: CliOptions = {
          ...defaultOptions,
          initPlannedModification: undefined,
        };

        const errors = validateOptions(options);
        expect(errors.filter(e => e.includes('planned modification'))).toEqual([]);
      });
    });
  });

  describe('defaultOptions', () => {
    it('should have sensible defaults', () => {
      expect(defaultOptions.srcDir).toBe('../frontend/src');
      expect(defaultOptions.metadataDir).toBe('../frontend/src-metadata');
      expect(defaultOptions.outputDir).toBe('../frontend/src-docs');
      expect(defaultOptions.includePlanned).toBe(false);
      expect(defaultOptions.validate).toBe(false);
      expect(defaultOptions.overwrite).toBe(false);
      expect(defaultOptions.verbosity).toBe('normal');
      expect(defaultOptions.parallel).toBe(true);
      expect(defaultOptions.fastMode).toBe(false);
      expect(defaultOptions.init).toBeUndefined();
    });

    it('should pass validation', () => {
      const errors = validateOptions(defaultOptions);
      expect(errors).toEqual([]);
    });
  });
});