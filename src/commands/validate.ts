import { CommandContext } from '@cli/commands';
import { IdValidator } from '@validation/IdValidator';
import { ComponentMetadata } from '../types/atomic.js';
import { ValidationError, ValidationResult } from '@metadata/validator';
import { MetadataReader } from '@metadata/reader';
import { Logger } from '@utils/logger';
import path from 'path';

export async function validateCommand(context: CommandContext): Promise<void> {
  const { options, logger } = context;

  logger.info('Starting metadata validation');

  try {
    // Initialize ID validator
    const idValidator = new IdValidator(options.metadataDir);

    // Step 1: Run ID validation (uniqueness, format, references)
    logger.info('Running ID validation...');
    const idValidationResult = await idValidator.validateAllIds();

    // Step 2: Load metadata using MetadataReader (handles all types including delta files)
    logger.info('Loading metadata for field validation...');
    const metadataReader = new MetadataReader();
    const metadataResult = await metadataReader.readAllMetadata({
      metadataDir: options.metadataDir,
      validateSchemas: true,
    });

    // Convert metadata loading errors to validation errors
    const metadataLoadingErrors: ValidationError[] = metadataResult.errors.map(error => ({
      type: 'schema_mismatch',
      filePath: error.filePath,
      moduleName: path.basename(error.filePath, path.extname(error.filePath)),
      message: `Metadata loading failed: ${error.error}`,
      severity: error.severity as 'error' | 'warning',
    }));

    // Convert current metadata to ComponentMetadata array for field validation
    const componentMetadataArray: ComponentMetadata[] = Array.from(metadataResult.metadata.current.values());

    // Step 3: Check required fields
    logger.info('Validating required fields...');
    const fieldValidationErrors = validateRequiredFields(componentMetadataArray);

    // Step 4: Combine all validation results
    const allErrors = [
      ...idValidationResult.errors,
      ...fieldValidationErrors,
      ...metadataLoadingErrors.filter(e => e.severity === 'error')
    ];
    const allWarnings = [
      ...idValidationResult.warnings,
      ...metadataLoadingErrors.filter(e => e.severity === 'warning')
    ];

    // Step 5: Output results to console
    outputValidationResults(logger, allErrors, allWarnings, idValidationResult.statistics, metadataResult.statistics);

    // Step 6: Return appropriate exit code
    if (allErrors.length > 0) {
      logger.error(`Validation failed with ${allErrors.length} errors`);
      process.exit(1);
    } else {
      logger.success('Validation completed successfully');
      process.exit(0);
    }

  } catch (error) {
    logger.error('Validation failed:', error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}


/**
 * Validates that all required fields are present and valid
 */
function validateRequiredFields(componentMetadata: ComponentMetadata[]): ValidationError[] {
  const errors: ValidationError[] = [];

  for (const metadata of componentMetadata) {
    const filePath = metadata.filePath || metadata.name;

    // Check id field
    if (!metadata.id || typeof metadata.id !== 'string' || metadata.id.trim() === '') {
      errors.push({
        type: 'schema_mismatch',
        filePath,
        moduleName: metadata.name || 'unknown',
        message: 'Required field "id" is missing or empty',
        severity: 'error',
      });
    }

    // Check name field
    if (!metadata.name || typeof metadata.name !== 'string' || metadata.name.trim() === '') {
      errors.push({
        type: 'schema_mismatch',
        filePath,
        moduleName: metadata.name || 'unknown',
        message: 'Required field "name" is missing or empty',
        severity: 'error',
      });
    }

    // Check moduleType field
    if (!metadata.moduleType || typeof metadata.moduleType !== 'string') {
      errors.push({
        type: 'schema_mismatch',
        filePath,
        moduleName: metadata.name || 'unknown',
        message: 'Required field "moduleType" is missing',
        severity: 'error',
      });
    } else {
      const validModuleTypes = ['Atom', 'Molecule', 'Organism', 'Template', 'Page'];
      if (!validModuleTypes.includes(metadata.moduleType)) {
        errors.push({
          type: 'schema_mismatch',
          filePath,
          moduleName: metadata.name || 'unknown',
          message: `Invalid moduleType "${metadata.moduleType}". Must be one of: ${validModuleTypes.join(', ')}`,
          severity: 'error',
        });
      }
    }

    // Check filePath field
    if (!metadata.filePath || typeof metadata.filePath !== 'string' || metadata.filePath.trim() === '') {
      errors.push({
        type: 'schema_mismatch',
        filePath,
        moduleName: metadata.name || 'unknown',
        message: 'Required field "filePath" is missing or empty',
        severity: 'error',
      });
    }
  }

  return errors;
}

/**
 * Outputs validation results to console in a structured format
 */
function outputValidationResults(
  logger: Logger,
  errors: ValidationError[],
  warnings: ValidationError[],
  statistics: ValidationResult['statistics'],
  metadataStats?: { currentFiles: number; plannedAdditionFiles: number; plannedModificationFiles: number; totalFiles: number; validFiles: number; invalidFiles: number }
): void {
  // Output summary
  logger.info('='.repeat(50));
  logger.info('VALIDATION SUMMARY');
  logger.info('='.repeat(50));
  logger.info(`Total components validated: ${statistics.totalModules}`);
  logger.info(`Valid references: ${statistics.validReferences}`);
  logger.info(`Invalid references: ${statistics.invalidReferences}`);
  logger.info(`Errors: ${errors.length}`);
  logger.info(`Warnings: ${warnings.length}`);

  // Add metadata loading statistics
  if (metadataStats) {
    logger.info('');
    logger.info('METADATA LOADING STATISTICS');
    logger.info('-'.repeat(30));
    logger.info(`Total files processed: ${metadataStats.totalFiles}`);
    logger.info(`  Current components: ${metadataStats.currentFiles}`);
    logger.info(`  Planned additions: ${metadataStats.plannedAdditionFiles}`);
    logger.info(`  Planned modifications: ${metadataStats.plannedModificationFiles}`);
    logger.info(`Successfully loaded: ${metadataStats.validFiles}`);
    logger.info(`Failed to load: ${metadataStats.invalidFiles}`);

    if (metadataStats.invalidFiles > 0) {
      logger.warn(`⚠️  Warning: ${metadataStats.invalidFiles} metadata files failed to load`);
    }
  }

  logger.info('');

  // Output errors
  if (errors.length > 0) {
    logger.error('🚨 ERRORS');
    logger.error('-'.repeat(30));
    for (const error of errors) {
      logger.error(`${error.filePath || error.moduleName}: ${error.message}`);
    }
    logger.info('');
  }

  // Output warnings
  if (warnings.length > 0) {
    logger.warn('⚠️  WARNINGS');
    logger.warn('-'.repeat(30));
    for (const warning of warnings) {
      logger.warn(`${warning.filePath || warning.moduleName}: ${warning.message}`);
    }
    logger.info('');
  }

  // Final status
  if (errors.length === 0 && warnings.length === 0) {
    logger.success('✅ All validations passed!');
  } else if (errors.length === 0) {
    logger.info('✅ Validation completed with warnings only');
  } else {
    logger.error('❌ Validation failed due to errors');
  }
}