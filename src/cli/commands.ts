import { Command } from 'commander';
import { CliOptions, defaultOptions, validateOptions } from './options';
import { Logger, setGlobalLogger } from '../utils/logger';
import { FileSystemUtils } from '../utils/fileSystem';

export interface CommandContext {
  options: CliOptions;
  logger: Logger;
}

export type CommandHandler = (context: CommandContext) => Promise<void>;

export function createProgram(): Command {
  const program = new Command();

  program
    .name('frontend-docs')
    .description('Generate conceptual documentation for frontend applications')
    .version('1.0.0');

  program
    .option('--src-dir <path>', 'Source directory to scan', defaultOptions.srcDir)
    .option('--metadata-dir <path>', 'Metadata directory', defaultOptions.metadataDir)
    .option('--output-dir <path>', 'Output directory for generated files', defaultOptions.outputDir)
    .option('--include-planned', 'Include planned changes in output', defaultOptions.includePlanned)
    .option('--validate', 'Validate only, do not generate files', defaultOptions.validate)
    .option('--validate-only', 'Run standalone validation without generation', defaultOptions.validateOnly)
    .option('--init <path>', 'Initialize metadata for a module at the given path')
    .option('--init-planned-addition <path>', 'Initialize planned addition metadata for a future component at the given path')
    .option('--init-planned-modification <module-id>', 'Initialize planned modification metadata for an existing module')
    .option('--overwrite', 'Overwrite existing files when using --init', defaultOptions.overwrite)
    .option('--verbosity <level>', 'Logging verbosity (quiet|normal|verbose|debug)', defaultOptions.verbosity)
    .option('--parallel', 'Enable parallel processing', defaultOptions.parallel)
    .option('--fast-mode', 'Skip diagram generation for faster execution', defaultOptions.fastMode)
    .option('--skip-claude-templates', 'Skip copying CLAUDE.md template files', defaultOptions.skipClaudeTemplates)
    .option('--force-claude-templates', 'Overwrite existing CLAUDE.md files', defaultOptions.forceClaudeTemplates);

  return program;
}

export function parseOptions(program: Command): CliOptions {
  const opts = program.opts();

  return {
    srcDir: opts.srcDir || defaultOptions.srcDir,
    metadataDir: opts.metadataDir || defaultOptions.metadataDir,
    outputDir: opts.outputDir || defaultOptions.outputDir,
    includePlanned: opts.includePlanned || defaultOptions.includePlanned,
    validate: opts.validate || defaultOptions.validate,
    validateOnly: opts.validateOnly || defaultOptions.validateOnly,
    init: opts.init,
    initPlannedAddition: opts.initPlannedAddition,
    initPlannedModification: opts.initPlannedModification,
    overwrite: opts.overwrite || defaultOptions.overwrite,
    verbosity: opts.verbosity || defaultOptions.verbosity,
    parallel: opts.parallel !== undefined ? opts.parallel : defaultOptions.parallel,
    fastMode: opts.fastMode || defaultOptions.fastMode,
    skipClaudeTemplates: opts.skipClaudeTemplates || defaultOptions.skipClaudeTemplates,
    forceClaudeTemplates: opts.forceClaudeTemplates || defaultOptions.forceClaudeTemplates,
  };
}

export async function setupContext(options: CliOptions): Promise<CommandContext> {
  // Validate options
  const validationErrors = validateOptions(options);
  if (validationErrors.length > 0) {
    throw new Error(`Invalid options:\n${validationErrors.join('\n')}`);
  }

  // Set up logger
  const logger = new Logger(options.verbosity);
  setGlobalLogger(logger);

  // Resolve paths to absolute paths
  const resolvedOptions: CliOptions = {
    ...options,
    srcDir: FileSystemUtils.resolvePath(options.srcDir),
    metadataDir: FileSystemUtils.resolvePath(options.metadataDir),
    outputDir: FileSystemUtils.resolvePath(options.outputDir),
  };

  logger.debug('Resolved options:', resolvedOptions);

  // Verify source directory exists (skip for all init commands and validation modes)
  if (!resolvedOptions.init &&
      !resolvedOptions.initPlannedAddition &&
      !resolvedOptions.initPlannedModification &&
      !resolvedOptions.validate &&
      !resolvedOptions.validateOnly &&
      !(await FileSystemUtils.exists(resolvedOptions.srcDir))) {
    throw new Error(`Source directory does not exist: ${resolvedOptions.srcDir}`);
  }

  return {
    options: resolvedOptions,
    logger,
  };
}

export async function executeCommand(
  options: CliOptions,
  handler: CommandHandler
): Promise<void> {
  try {
    const context = await setupContext(options);
    context.logger.info('Starting frontend docs CLI');
    context.logger.debug('Options:', context.options);

    await handler(context);

    context.logger.success('Frontend docs CLI completed successfully');
  } catch (error) {
    const logger = new Logger(options.verbosity);
    if (error instanceof Error) {
      logger.error('Command failed:', error.message);
      logger.debug('Stack trace:', error.stack);
    } else {
      logger.error('Command failed with unknown error:', error);
    }
    process.exit(1);
  }
}