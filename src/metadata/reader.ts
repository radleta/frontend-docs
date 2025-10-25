import { FileSystemUtils } from '@utils/fileSystem';
import { getLogger } from '@utils/logger';
import {
  CurrentModuleMetadata,
  PlannedAdditionMetadata,
  PlannedModificationMetadata,
  validateCurrentMetadata,
  validatePlannedAddition,
  validatePlannedModification,
} from './schemas';

export interface MetadataReaderOptions {
  metadataDir: string;
  validateSchemas: boolean;
}

export interface MetadataCollection {
  current: Map<string, CurrentModuleMetadata>;
  plannedAdditions: Map<string, PlannedAdditionMetadata>;
  plannedModifications: Map<string, PlannedModificationMetadata>;
}

export interface MetadataReadError {
  filePath: string;
  error: string;
  severity: 'warning' | 'error';
}

export interface MetadataReadResult {
  metadata: MetadataCollection;
  errors: MetadataReadError[];
  statistics: {
    currentFiles: number;
    plannedAdditionFiles: number;
    plannedModificationFiles: number;
    totalFiles: number;
    validFiles: number;
    invalidFiles: number;
  };
}

export class MetadataReader {
  private logger = getLogger();

  async readAllMetadata(options: MetadataReaderOptions): Promise<MetadataReadResult> {
    this.logger.info(`Reading metadata from: ${options.metadataDir}`);

    const result: MetadataReadResult = {
      metadata: {
        current: new Map(),
        plannedAdditions: new Map(),
        plannedModifications: new Map(),
      },
      errors: [],
      statistics: {
        currentFiles: 0,
        plannedAdditionFiles: 0,
        plannedModificationFiles: 0,
        totalFiles: 0,
        validFiles: 0,
        invalidFiles: 0,
      },
    };

    // Check if metadata directory exists
    if (!(await FileSystemUtils.exists(options.metadataDir))) {
      this.logger.warn(`Metadata directory does not exist: ${options.metadataDir}`);
      return result;
    }

    // Read current metadata
    await this.readCurrentMetadata(options, result);

    // Read planned additions
    await this.readPlannedAdditions(options, result);

    // Read planned modifications
    await this.readPlannedModifications(options, result);

    this.logger.success(
      `Read ${result.statistics.validFiles}/${result.statistics.totalFiles} metadata files`
    );

    return result;
  }

  private async readCurrentMetadata(
    options: MetadataReaderOptions,
    result: MetadataReadResult
  ): Promise<void> {
    // Read from current/ directory
    const currentDir = FileSystemUtils.joinPath(options.metadataDir, 'current');
    if (!(await FileSystemUtils.exists(currentDir))) {
      this.logger.verbose('Current metadata directory does not exist');
      return;
    }

    const files = await FileSystemUtils.listFiles(currentDir, {
      recursive: true,
      extensions: ['.json'],
    });

    for (const file of files) {
      try {
        result.statistics.totalFiles++;
        result.statistics.currentFiles++;

        const data = await FileSystemUtils.readJsonFile(file.path);

        if (options.validateSchemas) {
          const metadata = validateCurrentMetadata(data);
          result.metadata.current.set(metadata.name, metadata);
          this.logger.debug(`Loaded metadata for module: ${metadata.name} from ${file.path}`);
        } else {
          // Type guard for unvalidated data
          if (typeof data === 'object' && data !== null && 'name' in data && typeof data.name === 'string') {
            result.metadata.current.set(data.name, data as CurrentModuleMetadata);
            this.logger.debug(`Loaded metadata for module: ${data.name} from ${file.path}`);
          } else {
            throw new Error('Invalid metadata structure: missing name field');
          }
        }

        result.statistics.validFiles++;
        this.logger.debug(`Loaded current metadata: ${file.path}`);
      } catch (error) {
        result.statistics.invalidFiles++;
        result.errors.push({
          filePath: file.path,
          error: error instanceof Error ? error.message : String(error),
          severity: 'error',
        });
        this.logger.warn(`Failed to read current metadata ${file.path}: ${error}`);
      }
    }
  }


  private async readPlannedAdditions(
    options: MetadataReaderOptions,
    result: MetadataReadResult
  ): Promise<void> {
    const plannedDir = FileSystemUtils.joinPath(options.metadataDir, 'planned', 'additions');
    if (!(await FileSystemUtils.exists(plannedDir))) {
      this.logger.verbose('Planned additions directory does not exist');
      return;
    }

    const files = await FileSystemUtils.listFiles(plannedDir, {
      recursive: true,
      extensions: ['.json'],
    });

    for (const file of files) {
      try {
        result.statistics.totalFiles++;
        result.statistics.plannedAdditionFiles++;

        const data = await FileSystemUtils.readJsonFile(file.path);

        if (options.validateSchemas) {
          const metadata = validatePlannedAddition(data);
          result.metadata.plannedAdditions.set(metadata.name, metadata);
        } else {
          // Type guard for unvalidated data
          if (typeof data === 'object' && data !== null && 'name' in data && typeof data.name === 'string') {
            result.metadata.plannedAdditions.set(data.name, data as PlannedAdditionMetadata);
          } else {
            throw new Error('Invalid planned addition metadata structure: missing name field');
          }
        }

        result.statistics.validFiles++;
        this.logger.debug(`Loaded planned addition: ${file.path}`);
      } catch (error) {
        result.statistics.invalidFiles++;
        result.errors.push({
          filePath: file.path,
          error: error instanceof Error ? error.message : String(error),
          severity: 'error',
        });
        this.logger.warn(`Failed to read planned addition ${file.path}: ${error}`);
      }
    }
  }

  private async readPlannedModifications(
    options: MetadataReaderOptions,
    result: MetadataReadResult
  ): Promise<void> {
    const modificationsDir = FileSystemUtils.joinPath(options.metadataDir, 'planned', 'modifications');
    if (!(await FileSystemUtils.exists(modificationsDir))) {
      this.logger.verbose('Planned modifications directory does not exist');
      return;
    }

    const files = await FileSystemUtils.listFiles(modificationsDir, {
      recursive: true,
      extensions: ['.json'],
    });

    // Filter for .delta.json files specifically
    const deltaFiles = files.filter(file => file.path.endsWith('.delta.json'));

    for (const file of deltaFiles) {
      try {
        result.statistics.totalFiles++;
        result.statistics.plannedModificationFiles++;

        const data = await FileSystemUtils.readJsonFile(file.path);

        if (options.validateSchemas) {
          const metadata = validatePlannedModification(data);
          const key = `${metadata.targetModule}_${FileSystemUtils.getBasename(file.path, '.delta.json')}`;
          result.metadata.plannedModifications.set(key, metadata);
        } else {
          // Type guard for unvalidated data
          if (typeof data === 'object' && data !== null && 'targetModule' in data && typeof data.targetModule === 'string') {
            const key = `${data.targetModule}_${FileSystemUtils.getBasename(file.path, '.delta.json')}`;
            result.metadata.plannedModifications.set(key, data as PlannedModificationMetadata);
          } else {
            throw new Error('Invalid planned modification metadata structure: missing targetModule field');
          }
        }

        result.statistics.validFiles++;
        this.logger.debug(`Loaded planned modification: ${file.path}`);
      } catch (error) {
        result.statistics.invalidFiles++;
        const errorMessage = error instanceof Error ? error.message : String(error);

        // Provide specific guidance for common delta file errors
        let enhancedMessage = errorMessage;
        if (errorMessage.includes('targetModule')) {
          enhancedMessage = `${errorMessage}. Delta files require a 'targetModule' field that matches an existing component ID. Example: {"targetModule": "button-ui", "targetMilestone": "task-001", "rationale": "...", "additions": {}, "modifications": {}, "removals": {}}`;
        } else if (errorMessage.includes('parse') || errorMessage.includes('JSON')) {
          enhancedMessage = `${errorMessage}. Check that your delta file has valid JSON syntax. Delta files must end with .delta.json and be in planned/modifications/ directory.`;
        }

        result.errors.push({
          filePath: file.path,
          error: enhancedMessage,
          severity: 'error',
        });
        this.logger.warn(`Failed to read planned modification ${file.path}: ${enhancedMessage}`);
      }
    }
  }

  async readCurrentMetadataByName(
    metadataDir: string,
    moduleName: string
  ): Promise<CurrentModuleMetadata | null> {
    // Try common paths for current metadata
    const possiblePaths = [
      FileSystemUtils.joinPath(metadataDir, 'current', `${moduleName}.json`),
      FileSystemUtils.joinPath(metadataDir, 'current', 'pages', `${moduleName}.json`),
      FileSystemUtils.joinPath(metadataDir, 'current', 'components', `${moduleName}.json`),
      FileSystemUtils.joinPath(metadataDir, 'current', 'hooks', `${moduleName}.json`),
      FileSystemUtils.joinPath(metadataDir, 'current', 'services', `${moduleName}.json`),
    ];

    for (const filePath of possiblePaths) {
      if (await FileSystemUtils.exists(filePath)) {
        try {
          const data = await FileSystemUtils.readJsonFile(filePath);
          return validateCurrentMetadata(data);
        } catch (error) {
          this.logger.warn(`Failed to read metadata from ${filePath}: ${error}`);
        }
      }
    }

    return null;
  }

  async findMetadataFiles(metadataDir: string): Promise<{
    orphaned: string[];
    missing: string[];
  }> {
    const result = {
      orphaned: [] as string[],
      missing: [] as string[],
    };

    if (!(await FileSystemUtils.exists(metadataDir))) {
      return result;
    }

    // Find all metadata files
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- TODO: Implement logic to compare with discovered modules
    const allFiles = await FileSystemUtils.listFiles(metadataDir, {
      recursive: true,
      extensions: ['.json'],
    });

    // TODO: Implement logic to compare with discovered modules
    // This would require the discovered modules to be passed in
    // For now, just return empty results

    return result;
  }
}