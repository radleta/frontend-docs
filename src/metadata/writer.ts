import { FileSystemUtils } from '@utils/fileSystem';
import { getLogger } from '@utils/logger';
import {
  CurrentModuleMetadata,
  PlannedAdditionMetadata,
  PlannedModificationMetadata,
  createDefaultCurrentMetadata,
} from './schemas';
import { ModuleInfo } from '@discovery/moduleTypes';

export interface MetadataWriterOptions {
  metadataDir: string;
  overwrite: boolean;
  formatJson: boolean;
}

export interface MetadataWriteResult {
  filesWritten: string[];
  filesSkipped: string[];
  errors: Array<{
    filePath: string;
    error: string;
  }>;
}

export class MetadataWriter {
  private logger = getLogger();

  async writeCurrentMetadata(
    metadata: CurrentModuleMetadata,
    options: MetadataWriterOptions
  ): Promise<void> {
    const filePath = this.getCurrentMetadataFilePath(options.metadataDir, metadata);
    await this.writeMetadataFile(filePath, metadata, options);
  }


  async writePlannedAddition(
    metadata: PlannedAdditionMetadata,
    options: MetadataWriterOptions
  ): Promise<void> {
    const filePath = this.getPlannedAdditionFilePath(options.metadataDir, metadata);
    await this.writeMetadataFile(filePath, metadata, options);
  }

  async writePlannedModification(
    metadata: PlannedModificationMetadata,
    options: MetadataWriterOptions
  ): Promise<void> {
    const filePath = this.getPlannedModificationFilePath(options.metadataDir, metadata);
    await this.writeMetadataFile(filePath, metadata, options);
  }

  async initializeMetadataForModule(
    module: ModuleInfo,
    srcDir: string,
    options: MetadataWriterOptions
  ): Promise<MetadataWriteResult> {
    const result: MetadataWriteResult = {
      filesWritten: [],
      filesSkipped: [],
      errors: [],
    };

    try {
      // Determine domain from file path
      const domain = this.extractDomainFromPath(module.filePath, srcDir);

      // Create default metadata
      const metadata = createDefaultCurrentMetadata(
        module.name, // id
        module.name, // name
        module.moduleType,
        module.filePath,
        `TODO: Add purpose for ${module.name}`,
        domain
      );

      // Add relationships if detected
      if (module.imports.length > 0) {
        metadata.relationships = {
          uses: module.imports
            .filter(imp => !this.isExternalImport(imp.source))
            .map(imp => imp.imports[0] || 'Unknown')
            .filter(name => name !== 'Unknown'),
        };
      }

      // Add route info for pages
      if (module.moduleType === 'Page' && module.routeInfo) {
        metadata.relationships = {
          ...metadata.relationships,
          renderedBy: [{
            type: 'Route',
            path: module.routeInfo.path || `/TODO-add-path-for-${module.name.toLowerCase()}`,
            isIndex: module.routeInfo.isIndex,
            parentLayout: module.routeInfo.parentLayout,
          }],
        };
      }

      const filePath = this.getCurrentMetadataFilePath(options.metadataDir, metadata);

      // Check if file already exists
      if (!options.overwrite && await FileSystemUtils.exists(filePath)) {
        result.filesSkipped.push(filePath);
        this.logger.warn(`Metadata file already exists (use --overwrite to replace): ${filePath}`);
        return result;
      }

      await this.writeMetadataFile(filePath, metadata, options);
      result.filesWritten.push(filePath);
      this.logger.success(`Initialized metadata for ${module.name} at ${filePath}`);

    } catch (error) {
      result.errors.push({
        filePath: module.filePath,
        error: error instanceof Error ? error.message : String(error),
      });
      this.logger.error(`Failed to initialize metadata for ${module.name}: ${error}`);
    }

    return result;
  }

  async bulkInitializeMetadata(
    modules: ModuleInfo[],
    srcDir: string,
    options: MetadataWriterOptions
  ): Promise<MetadataWriteResult> {
    const result: MetadataWriteResult = {
      filesWritten: [],
      filesSkipped: [],
      errors: [],
    };

    this.logger.info(`Initializing metadata for ${modules.length} modules`);

    for (const module of modules) {
      const moduleResult = await this.initializeMetadataForModule(module, srcDir, options);
      result.filesWritten.push(...moduleResult.filesWritten);
      result.filesSkipped.push(...moduleResult.filesSkipped);
      result.errors.push(...moduleResult.errors);
    }

    this.logger.success(
      `Initialized ${result.filesWritten.length} metadata files, ` +
      `skipped ${result.filesSkipped.length}, ` +
      `${result.errors.length} errors`
    );

    return result;
  }

  private async writeMetadataFile(
    filePath: string,
    metadata: unknown,
    options: MetadataWriterOptions
  ): Promise<void> {
    await FileSystemUtils.ensureDirectory(FileSystemUtils.getDirname(filePath));

    if (options.formatJson) {
      const content = JSON.stringify(metadata, null, 2);
      await FileSystemUtils.writeFile(filePath, content);
    } else {
      await FileSystemUtils.writeJsonFile(filePath, metadata);
    }

    this.logger.debug(`Wrote metadata file: ${filePath}`);
  }

  private getCurrentMetadataFilePath(metadataDir: string, metadata: CurrentModuleMetadata): string {
    // Extract domain path from filePath like "src/accounts/settings/SettingsPage.tsx"
    const srcMatch = metadata.filePath.match(/^src\/(.+)\.(tsx?|jsx?)$/);
    if (srcMatch) {
      const pathWithoutExt = srcMatch[1]; // "accounts/settings/SettingsPage"
      return FileSystemUtils.joinPath(
        metadataDir,
        'current',
        `${pathWithoutExt}.json`
      );
    }

    // Fallback to just name if path parsing fails
    return FileSystemUtils.joinPath(
      metadataDir,
      'current',
      `${metadata.name}.json`
    );
  }

  private getPlannedAdditionFilePath(metadataDir: string, metadata: PlannedAdditionMetadata): string {
    // Extract domain path from filePath like "src/accounts/settings/SettingsPage.tsx"
    const srcMatch = metadata.filePath.match(/^src\/(.+)\.(tsx?|jsx?)$/);
    if (srcMatch) {
      const pathWithoutExt = srcMatch[1]; // "accounts/settings/SettingsPage"
      return FileSystemUtils.joinPath(
        metadataDir,
        'planned',
        'additions',
        `${pathWithoutExt}.json`
      );
    }

    // Fallback to just name if path parsing fails
    return FileSystemUtils.joinPath(
      metadataDir,
      'planned',
      'additions',
      `${metadata.name}.json`
    );
  }

  private getPlannedModificationFilePath(
    metadataDir: string,
    metadata: PlannedModificationMetadata
  ): string {
    return FileSystemUtils.joinPath(
      metadataDir,
      'planned',
      'modifications',
      `${metadata.targetModule}.delta.json`
    );
  }


  private extractDomainFromPath(filePath: string, srcDir: string): string {
    const relativePath = filePath.replace(srcDir, '').replace(/^\//, '');
    const parts = relativePath.split('/');

    if (parts.length === 1) {
      return 'Root';
    }

    // Convert kebab-case or camelCase to Title Case
    const domain = parts[0] || 'Unknown';
    return this.toTitleCase(domain);
  }

  private toTitleCase(str: string): string {
    // Handle kebab-case
    if (str.includes('-')) {
      return str
        .split('-')
        .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
        .join(' ');
    }

    // Handle camelCase
    const result = str.replace(/([A-Z])/g, ' $1');
    return result.charAt(0).toUpperCase() + result.slice(1);
  }

  private isExternalImport(source: string): boolean {
    // External imports don't start with . or /
    return !source.startsWith('.') && !source.startsWith('/') && !source.startsWith('@');
  }

  private guessImportType(source: string): string {
    if (source.includes('Hook')) return 'Hook';
    if (source.includes('Api')) return 'Service';
    if (source.includes('UI')) return 'Component';
    if (source.includes('Layout')) return 'Layout';
    if (source.includes('Page')) return 'Page';
    return 'Unknown';
  }
}