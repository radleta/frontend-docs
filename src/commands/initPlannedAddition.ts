import { CommandContext } from '@cli/commands';
import { AtomicModuleType } from '../types/atomic.js';
import { createDefaultPlannedAddition } from '@metadata/schemas';
import { FileSystemUtils } from '@utils/fileSystem';
import { filenameToKebabCase } from '@utils/stringUtils';
import path from 'path';

export async function initPlannedAdditionCommand(context: CommandContext): Promise<void> {
  const { options, logger } = context;

  if (!options.initPlannedAddition) {
    throw new Error('Init planned addition command requires --init-planned-addition <path> option');
  }

  logger.info(`Initializing planned addition metadata template for: ${options.initPlannedAddition}`);

  try {
    // Step 1: Resolve and validate the file path
    const filePath = FileSystemUtils.resolvePath(options.initPlannedAddition);

    // Validate file extension (required for planned additions)
    if (!filePath.match(/\.(tsx?|jsx?)$/)) {
      throw new Error(`File must have a valid extension (.ts, .tsx, .js, .jsx): ${filePath}`);
    }

    // Step 2: Extract component information from filename
    const filename = path.basename(filePath);
    const componentName = filename.replace(/\.(tsx?|jsx?)$/, '');
    const suggestedId = filenameToKebabCase(filename);

    logger.info(`Component: ${componentName}`);
    logger.info(`Suggested ID: ${suggestedId}`);

    // Step 3: Convert absolute path to relative src/ path for metadata
    // For planned additions, we work with the provided path as-is and extract the src structure from it
    let relativePath = filePath;

    // Extract the src/ portion from the path, regardless of whether it's absolute or relative
    // This handles cases like: "/tmp/path/src/components/molecules/Widget.tsx" -> "src/components/molecules/Widget.tsx"
    // or "src/components/molecules/Widget.tsx" -> "src/components/molecules/Widget.tsx"
    const srcIndex = relativePath.indexOf('/src/');
    if (srcIndex >= 0) {
      relativePath = relativePath.substring(srcIndex + 1); // Skip the leading "/"
    } else if (relativePath.startsWith('src/')) {
      // Already starts with src/, keep as-is
      relativePath = relativePath;
    }
    // If no src/ found, use the original path and let regex handle it

    // Step 4: Create planned addition metadata template
    logger.info('Creating planned addition metadata template...');

    const metadata = createDefaultPlannedAddition(
      suggestedId,
      componentName,
      'Atom' as AtomicModuleType, // Placeholder requiring user update
      relativePath,
      'TODO: Specify target milestone for this planned addition', // targetMilestone placeholder
      'TODO: Describe the purpose of this component', // purpose
      'TODO: Specify the business domain' // domain
    );

    // Step 5: Check for existing files if overwrite is not enabled
    // Extract domain path from filePath like "src/accounts/settings/SettingsPage.tsx"
    const srcMatch = relativePath.match(/^src\/(.+)\.(tsx?|jsx?)$/);
    let plannedFilePath: string;

    if (srcMatch) {
      const pathWithoutExt = srcMatch[1]; // "accounts/settings/SettingsPage"
      plannedFilePath = FileSystemUtils.joinPath(
        options.metadataDir,
        'planned',
        'additions',
        `${pathWithoutExt}.json`
      );
    } else {
      // Fallback to just name if path parsing fails
      plannedFilePath = FileSystemUtils.joinPath(
        options.metadataDir,
        'planned',
        'additions',
        `${metadata.name}.json`
      );
    }

    logger.info(`Planned addition metadata path: ${plannedFilePath}`);

    if (await FileSystemUtils.exists(plannedFilePath) && !options.overwrite) {
      logger.warn(`Planned addition metadata already exists at: ${plannedFilePath}`);
      logger.info('Use --overwrite to replace existing metadata');
      return;
    }

    // Step 6: Save planned addition metadata
    await FileSystemUtils.ensureDirectory(FileSystemUtils.getDirname(plannedFilePath));
    const content = JSON.stringify(metadata, null, 2);
    await FileSystemUtils.writeFile(plannedFilePath, content);

    logger.success(`Planned addition metadata created: ${plannedFilePath}`);
    logger.info('');
    logger.info('🎯 REQUIRED: Please update the following fields:');
    logger.info(`   • targetMilestone: Replace placeholder with actual target milestone`);
    logger.info(`   • moduleType: Currently set to "Atom" - choose from: Atom, Molecule, Organism, Template, Page`);
    logger.info(`   • id: Verify "${suggestedId}" is correct (must be unique and kebab-case)`);
    logger.info(`   • purpose: Replace placeholder with component description`);
    logger.info(`   • domain: Replace placeholder with business domain`);
    logger.info('');
    logger.info('📝 NOTES:');
    logger.info('   • This planned addition represents a future component to be implemented');
    logger.info('   • Use this metadata for architectural planning and design discussions');
    logger.info('   • Convert to current metadata when the component is actually implemented');
    logger.info('');
    logger.info('💡 TIP: Run validation to check for ID conflicts with existing components');

  } catch (error) {
    logger.error('Planned addition template creation failed:', error instanceof Error ? error.message : String(error));
    throw error;
  }
}

