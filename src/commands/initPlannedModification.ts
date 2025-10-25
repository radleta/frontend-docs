import { CommandContext } from '@cli/commands';
import { MetadataWriter } from '@metadata/writer';
import { MetadataReader } from '@metadata/reader';
import { createDefaultPlannedModification } from '@metadata/schemas';
import { isValidKebabCase } from '@utils/stringUtils';
import { FileSystemUtils } from '@utils/fileSystem';
import path from 'path';

export async function initPlannedModificationCommand(context: CommandContext): Promise<void> {
  const { options, logger } = context;

  if (!options.initPlannedModification) {
    throw new Error('Init planned modification command requires --init-planned-modification <module-id> option');
  }

  const moduleId = options.initPlannedModification.trim();

  logger.info(`Initializing planned modification metadata template for module: ${moduleId}`);

  try {
    // Step 1: Validate module-id parameter format
    if (!moduleId) {
      throw new Error('Module ID is required');
    }

    if (!isValidKebabCase(moduleId)) {
      throw new Error(`Module ID must be in kebab-case format: ${moduleId}`);
    }

    // Step 2: Load all current metadata to validate module exists
    logger.info('Loading current metadata to validate module existence...');
    const metadataReader = new MetadataReader();
    const metadataResult = await metadataReader.readAllMetadata({
      metadataDir: options.metadataDir,
      validateSchemas: false
    });

    // Extract module IDs from current metadata for efficient lookup
    const moduleIds = new Set(
      Array.from(metadataResult.metadata.current.values()).map(metadata => metadata.id)
    );

    // Step 3: Validate target module exists in current metadata
    if (!moduleIds.has(moduleId)) {
      const availableModules = Array.from(moduleIds).sort();
      const displayModules = availableModules.slice(0, 10);
      const moreCount = Math.max(0, availableModules.length - 10);

      const modulesList = displayModules.join(', ');
      const suffix = moreCount > 0 ? ` (and ${moreCount} more)` : '';

      throw new Error(
        `Module "${moduleId}" not found. Available modules: ${modulesList}${suffix}`
      );
    }

    // Step 4: Create planned modification metadata template
    logger.info('Creating planned modification metadata template...');

    const metadata = createDefaultPlannedModification(
      moduleId,
      'TODO: Specify target milestone for this planned modification'
    );

    // Step 5: Initialize MetadataWriter and check for existing file
    const metadataWriter = new MetadataWriter();
    const metadataWriterOptions = {
      metadataDir: options.metadataDir,
      overwrite: options.overwrite || false,
      formatJson: true
    };

    // Construct file path following {module-id}.delta.json pattern
    const plannedFilePath = path.join(
      options.metadataDir,
      'planned',
      'modifications',
      `${moduleId}.delta.json`
    );

    logger.info(`Planned modification metadata path: ${plannedFilePath}`);

    // Step 6: Check for existing file and handle overwrite logic
    if (await FileSystemUtils.exists(plannedFilePath) && !options.overwrite) {
      logger.warn(`Planned modification metadata already exists at: ${plannedFilePath}`);
      logger.info('Use --overwrite to replace existing metadata');
      return;
    }

    // Step 7: Save planned modification metadata
    await metadataWriter.writePlannedModification(metadata, metadataWriterOptions);

    // Step 8: Display success message with specific guidance
    logger.success(`Planned modification metadata created: ${plannedFilePath}`);
    logger.info('');
    logger.info('🎯 REQUIRED: Please update the following fields:');
    logger.info('   • targetMilestone: Replace placeholder with actual target milestone');
    logger.info('   • rationale: Describe the reason for this modification');
    logger.info('   • additions/modifications/removals: Add specific changes planned');
    logger.info('');
    logger.info('📝 NOTES:');
    logger.info('   • This represents planned changes to an existing component');
    logger.info('   • Use for architectural planning and impact analysis');
    logger.info('   • Coordinate with team before implementing changes');

  } catch (error) {
    logger.error('Planned modification template creation failed:',
      error instanceof Error ? error.message : String(error));
    throw error;
  }
}