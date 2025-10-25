import { LogLevel } from '@utils/logger';
import { isValidKebabCase } from '@utils/stringUtils';

export interface CliOptions {
  srcDir: string;
  metadataDir: string;
  outputDir: string;
  includePlanned: boolean;
  validate: boolean;
  validateOnly: boolean;
  init?: string;
  initPlannedAddition?: string;
  initPlannedModification?: string;
  overwrite: boolean;
  verbosity: LogLevel;
  parallel: boolean;
  fastMode: boolean;
  skipClaudeTemplates: boolean;
  forceClaudeTemplates: boolean;
}

export const defaultOptions: CliOptions = {
  srcDir: '../frontend/src',
  metadataDir: '../frontend/src-metadata',
  outputDir: '../frontend/src-docs',
  includePlanned: false,
  validate: false,
  validateOnly: false,
  overwrite: false,
  verbosity: 'normal',
  parallel: true,
  fastMode: false,
  skipClaudeTemplates: false,
  forceClaudeTemplates: false,
};

function validateInitOptionsExclusivity(options: CliOptions): string[] {
  const initOptionCount = [
    options.init,
    options.initPlannedAddition,
    options.initPlannedModification
  ].filter(Boolean).length;

  if (initOptionCount > 1) {
    return ['Cannot use multiple init options simultaneously. Please use only one of: --init, --init-planned-addition, or --init-planned-modification'];
  }
  return [];
}

export function validateOptions(options: CliOptions): string[] {
  const errors: string[] = [];

  if (!options.srcDir.trim()) {
    errors.push('Source directory cannot be empty');
  }

  if (!options.metadataDir.trim()) {
    errors.push('Metadata directory cannot be empty');
  }

  if (!options.outputDir.trim()) {
    errors.push('Output directory cannot be empty');
  }

  if (options.init && !options.init.trim()) {
    errors.push('Init path cannot be empty when specified');
  }

  // Add mutual exclusivity check
  errors.push(...validateInitOptionsExclusivity(options));

  // Validate initPlannedAddition if provided
  if (options.initPlannedAddition && !options.initPlannedAddition.trim()) {
    errors.push('Init planned addition path cannot be empty when specified');
  }

  // Validate initPlannedModification if provided
  if (options.initPlannedModification) {
    const moduleId = options.initPlannedModification.trim();
    if (!moduleId) {
      errors.push('Init planned modification module ID cannot be empty when specified');
    } else if (!isValidKebabCase(moduleId)) {
      errors.push(`Module ID '${moduleId}' must be in kebab-case format (e.g., 'account-sidebar')`);
    }
  }

  const validVerbosityLevels: LogLevel[] = ['quiet', 'normal', 'verbose', 'debug'];
  if (!validVerbosityLevels.includes(options.verbosity)) {
    errors.push(`Invalid verbosity level: ${options.verbosity}. Must be one of: ${validVerbosityLevels.join(', ')}`);
  }

  return errors;
}