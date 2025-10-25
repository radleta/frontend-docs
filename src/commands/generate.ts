import { CommandContext } from '@cli/commands';
import { DocumentationGenerator, DocumentationGeneratorOptions } from '@generation/DocumentationGenerator';
import { FileSystemUtils } from '@utils/fileSystem';
import path from 'path';

export async function generateCommand(context: CommandContext): Promise<void> {
  const { options, logger } = context;

  logger.info('Starting atomic design documentation generation');

  try {
    // Ensure output directory exists
    await FileSystemUtils.ensureDirectory(options.outputDir);

    // Configure documentation generator
    const docGenerator = new DocumentationGenerator(options.metadataDir, logger);
    const generatorOptions: DocumentationGeneratorOptions = {
      metadataDir: options.metadataDir,
      outputPath: path.join(options.outputDir, 'atomic-design-documentation.md'),
      includeValidationSummary: true,
      includeStatistics: !options.fastMode,
      includeComponentInventory: true,
      includeDiagrams: !options.fastMode,
      includePlanned: options.includePlanned,
    };

    // Generate atomic design documentation
    const result = await docGenerator.generate(generatorOptions);

    // Handle generation result
    if (!result.success) {
      if (result.validationErrors && result.validationErrors.length > 0) {
        logger.error(`Validation failed with ${result.validationErrors.length} errors:`);
        for (const error of result.validationErrors) {
          logger.error(`  ${error.filePath}: ${error.message}`);
        }

        // Write validation report
        const validationReportPath = path.join(options.outputDir, 'validation-report.md');
        const validationReport = generateValidationReport(result.validationErrors);
        await FileSystemUtils.writeFile(validationReportPath, validationReport);
        logger.info(`Validation report written to: ${validationReportPath}`);

        // Exit with error since validation failed
        throw new Error('Documentation generation failed due to validation errors');
      } else {
        throw new Error('Documentation generation failed for unknown reasons');
      }
    }

    // Success! Clean up any stale validation report
    const validationReportPath = path.join(options.outputDir, 'validation-report.md');
    if (await FileSystemUtils.exists(validationReportPath)) {
      await FileSystemUtils.deleteFile(validationReportPath);
      logger.info(`Removed stale validation report: ${validationReportPath}`);
    }

    logger.success(`Atomic design documentation generated successfully`);
    if (result.outputPath) {
      logger.info(`Documentation written to: ${result.outputPath}`);
    }

    if (result.statistics) {
      logger.info(`Generated documentation for ${result.statistics.totalComponents} components`);
      const atomCount = result.statistics.countsByLevel.get('Atom') || 0;
      const moleculeCount = result.statistics.countsByLevel.get('Molecule') || 0;
      const organismCount = result.statistics.countsByLevel.get('Organism') || 0;
      const templateCount = result.statistics.countsByLevel.get('Template') || 0;
      const pageCount = result.statistics.countsByLevel.get('Page') || 0;

      logger.info(`  Atoms: ${atomCount}, Molecules: ${moleculeCount}, Organisms: ${organismCount}, Templates: ${templateCount}, Pages: ${pageCount}`);
    }

  } catch (error) {
    logger.error('Atomic design documentation generation failed:', error instanceof Error ? error.message : String(error));
    throw error;
  }
}

function generateValidationReport(validationErrors: Array<{ type: string; filePath?: string; moduleName: string; message: string; severity: string }>): string {
  const lines: string[] = [];

  lines.push('# Atomic Design Validation Report');
  lines.push('');
  lines.push('This report shows validation errors found in the atomic design metadata.');
  lines.push('');

  lines.push('## Summary');
  lines.push('');
  lines.push(`- **Total Errors**: ${validationErrors.length}`);

  // Group errors by type
  const errorsByType = new Map<string, typeof validationErrors>();
  for (const error of validationErrors) {
    const existing = errorsByType.get(error.type) || [];
    existing.push(error);
    errorsByType.set(error.type, existing);
  }

  lines.push(`- **Error Types**: ${errorsByType.size}`);
  lines.push('');

  // Show errors by type
  for (const [type, errors] of errorsByType) {
    lines.push(`## ${type.replace('_', ' ').toUpperCase()} (${errors.length} errors)`);
    lines.push('');

    for (const error of errors) {
      const filePath = error.filePath || error.moduleName || 'Unknown';
      lines.push(`- **${filePath}**: ${error.message}`);
    }
    lines.push('');
  }

  lines.push('---');
  lines.push('');
  lines.push('*Fix all validation errors before generating documentation.*');

  return lines.join('\n');
}

