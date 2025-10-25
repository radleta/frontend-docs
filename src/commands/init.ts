import { CommandContext } from '@cli/commands';
import { MetadataManager } from '@metadata/MetadataManager';
import { ComponentMetadata, AtomicModuleType } from '../types/atomic.js';
import { FileSystemUtils } from '@utils/fileSystem';
import { filenameToKebabCase } from '@utils/stringUtils';
import path from 'path';

export async function initCommand(context: CommandContext): Promise<void> {
  const { options, logger } = context;

  if (!options.init) {
    throw new Error('Init command requires --init <path> option');
  }

  logger.info(`Initializing metadata template for: ${options.init}`);

  try {
    // Step 1: Resolve and validate the file path
    const filePath = FileSystemUtils.resolvePath(options.init);

    // Verify the file exists
    if (!(await FileSystemUtils.exists(filePath))) {
      throw new Error(`File does not exist: ${filePath}`);
    }

    // Verify it's a source file
    if (!filePath.match(/\.(tsx?|jsx?)$/)) {
      throw new Error(`File must be a TypeScript/JavaScript component: ${filePath}`);
    }

    // Step 2: Extract component information from filename
    const filename = path.basename(filePath);
    const componentName = filename.replace(/\.(tsx?|jsx?)$/, '');
    const suggestedId = filenameToKebabCase(filename);

    logger.info(`Component: ${componentName}`);
    logger.info(`Suggested ID: ${suggestedId}`);

    // Step 3: Determine metadata path using MetadataManager
    const metadataManager = new MetadataManager(options.metadataDir);

    // Convert absolute path to relative src/ path for MetadataManager
    const srcDir = path.resolve(options.srcDir || 'src');
    let relativePath = filePath;

    // If filePath is absolute, make it relative to srcDir
    if (path.isAbsolute(filePath)) {
      const resolvedSrcDir = srcDir;
      if (filePath.startsWith(resolvedSrcDir)) {
        relativePath = path.relative(resolvedSrcDir, filePath);
        relativePath = path.join('src', relativePath);
      } else {
        throw new Error(`File must be within the source directory: ${resolvedSrcDir}`);
      }
    }

    const metadataPath = metadataManager.getMetadataPath(relativePath);

    logger.info(`Metadata path: ${metadataPath}`);

    // Step 4: Check if metadata already exists
    if (await FileSystemUtils.exists(metadataPath) && !options.overwrite) {
      logger.warn(`Metadata already exists at: ${metadataPath}`);
      logger.info('Use --overwrite to replace existing metadata');
      return;
    }

    // Step 5: Create ComponentMetadata template
    logger.info('Creating metadata template...');

    const metadata: ComponentMetadata = {
      id: suggestedId,
      name: componentName,
      moduleType: 'Atom' as AtomicModuleType, // Placeholder requiring user update
      filePath: relativePath,
      purpose: 'TODO: Describe the purpose of this component',
      domain: 'TODO: Specify the business domain',
      relationships: {
        uses: []
      },
      navigation: {
        linksTo: []
      },
      businessRules: [],
      metadata: {
        stability: 'experimental'
      }
    };

    // Step 6: Save metadata template
    await metadataManager.saveMetadata(metadataPath, metadata);

    logger.success(`Metadata template created: ${metadataPath}`);
    logger.info('');
    logger.info('🎯 REQUIRED: Please update the following fields:');
    logger.info(`   • moduleType: Currently set to "Atom" - choose from: Atom, Molecule, Organism, Template, Page`);
    logger.info(`   • id: Verify "${suggestedId}" is correct (must be unique and kebab-case)`);
    logger.info(`   • purpose: Replace placeholder with component description`);
    logger.info(`   • domain: Replace placeholder with business domain`);
    logger.info('');
    logger.info('📝 OPTIONAL: Consider adding:');
    logger.info('   • relationships.uses: Array of component IDs this component uses');
    logger.info('   • navigation.linksTo: Array of page IDs this component navigates to (if applicable)');
    logger.info('   • businessRules: Array of key behaviors and constraints');
    logger.info('   • metadata.stability: Set to "stable" when component is production-ready');
    logger.info('');
    logger.info('💡 TIP: Run validation to check for ID conflicts and missing references');

  } catch (error) {
    logger.error('Template creation failed:', error instanceof Error ? error.message : String(error));
    throw error;
  }
}