import { FileSystemUtils } from '@utils/fileSystem';
import { Logger } from '@utils/logger';
import * as path from 'path';

export interface TemplateManagerOptions {
  skipClaudeTemplates?: boolean;
  forceClaudeTemplates?: boolean;
}

export interface TemplateCopyResult {
  copied: boolean;
  existed: boolean;
  path: string;
}

export class TemplateManager {
  private logger: Logger;
  private templatesDir: string;

  constructor(logger: Logger, templatesDir?: string) {
    this.logger = logger;
    // Templates are in the same package as this code, but allow override for testing
    if (templatesDir) {
      this.templatesDir = templatesDir;
    } else {
      // Default to templates directory relative to this file
      this.templatesDir = path.join(__dirname, '..', '..', 'templates');
    }
  }

  /**
   * Copy CLAUDE.md template to output directory if it doesn't exist
   */
  async copyOutputTemplate(
    outputDir: string,
    options: TemplateManagerOptions = {}
  ): Promise<TemplateCopyResult> {
    if (options.skipClaudeTemplates) {
      return { copied: false, existed: false, path: '' };
    }

    const templatePath = path.join(this.templatesDir, 'CLAUDE.output.md');
    const targetPath = path.join(outputDir, 'CLAUDE.md');

    return await this.copyTemplate(templatePath, targetPath, options.forceClaudeTemplates);
  }

  /**
   * Copy CLAUDE.md template to metadata directory if it doesn't exist
   */
  async copyMetadataTemplate(
    metadataDir: string,
    options: TemplateManagerOptions = {}
  ): Promise<TemplateCopyResult> {
    if (options.skipClaudeTemplates) {
      return { copied: false, existed: false, path: '' };
    }

    const templatePath = path.join(this.templatesDir, 'CLAUDE.metadata.md');
    const targetPath = path.join(metadataDir, 'CLAUDE.md');

    return await this.copyTemplate(templatePath, targetPath, options.forceClaudeTemplates);
  }

  /**
   * Copy both templates to their respective directories
   */
  async copyAllTemplates(
    outputDir: string,
    metadataDir: string,
    options: TemplateManagerOptions = {}
  ): Promise<{
    output: TemplateCopyResult;
    metadata: TemplateCopyResult;
  }> {
    const [output, metadata] = await Promise.all([
      this.copyOutputTemplate(outputDir, options),
      this.copyMetadataTemplate(metadataDir, options),
    ]);

    return { output, metadata };
  }

  /**
   * Internal method to copy a template file
   */
  private async copyTemplate(
    templatePath: string,
    targetPath: string,
    force: boolean = false
  ): Promise<TemplateCopyResult> {
    try {
      // Check if template source exists
      if (!(await FileSystemUtils.exists(templatePath))) {
        this.logger.warn(`Template not found: ${templatePath}`);
        return { copied: false, existed: false, path: targetPath };
      }

      // Check if target already exists
      const targetExists = await FileSystemUtils.exists(targetPath);

      if (targetExists && !force) {
        this.logger.debug(`CLAUDE.md already exists, preserving user customizations: ${targetPath}`);
        return { copied: false, existed: true, path: targetPath };
      }

      // Copy the template
      const templateContent = await FileSystemUtils.readFile(templatePath);
      await FileSystemUtils.writeFile(targetPath, templateContent);

      if (targetExists && force) {
        this.logger.info(`Overwrote existing CLAUDE.md: ${targetPath}`);
      } else {
        this.logger.info(`Created CLAUDE.md: ${targetPath}`);
      }

      return { copied: true, existed: targetExists, path: targetPath };

    } catch (error) {
      this.logger.error(`Failed to copy template: ${error instanceof Error ? error.message : String(error)}`);
      return { copied: false, existed: false, path: targetPath };
    }
  }

  /**
   * Check if all templates exist in the source directory
   */
  async validateTemplateSource(): Promise<{
    outputTemplate: boolean;
    metadataTemplate: boolean;
    allExist: boolean;
  }> {
    const outputTemplate = await FileSystemUtils.exists(
      path.join(this.templatesDir, 'CLAUDE.output.md')
    );
    const metadataTemplate = await FileSystemUtils.exists(
      path.join(this.templatesDir, 'CLAUDE.metadata.md')
    );

    return {
      outputTemplate,
      metadataTemplate,
      allExist: outputTemplate && metadataTemplate,
    };
  }
}