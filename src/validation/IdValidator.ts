import { ValidationResult, ValidationError } from '@metadata/validator';
import { MetadataManager } from '@metadata/MetadataManager';
import { ComponentMetadata } from '../types/atomic.js';
import { FileSystemUtils } from '@utils/fileSystem';
import path from 'path';

/**
 * Validates component IDs across the Atomic Design system.
 * Checks for uniqueness, format compliance, and reference integrity.
 */
export class IdValidator {
  private readonly metadataManager: MetadataManager;
  private readonly metadataBaseDir: string;

  constructor(metadataBaseDir: string = 'src-metadata') {
    this.metadataBaseDir = metadataBaseDir;
    this.metadataManager = new MetadataManager(metadataBaseDir);
  }

  /**
   * Validates all component IDs across the system.
   * Performs uniqueness, format, and reference validation.
   */
  async validateAllIds(): Promise<ValidationResult> {
    try {
      // Load all metadata from both current and planned directories
      const metadataMap = await this.loadAllMetadata();

      // Perform all validations
      const uniquenessErrors = this.validateUniqueness(metadataMap);
      const formatErrors = this.validateKebabCase(metadataMap);
      const referenceErrors = this.validateReferences(metadataMap);

      // Combine all errors
      const allErrors = [...uniquenessErrors, ...formatErrors, ...referenceErrors];

      // Separate errors and warnings
      const errors = allErrors.filter(error => error.severity === 'error');
      const warnings = allErrors.filter(error => error.severity === 'warning');

      return {
        valid: errors.length === 0,
        errors,
        warnings,
        statistics: {
          totalModules: metadataMap.size,
          modulesWithMetadata: metadataMap.size,
          modulesWithoutMetadata: 0,
          orphanedMetadata: 0,
          validReferences: this.countValidReferences(metadataMap),
          invalidReferences: referenceErrors.filter(e => e.severity === 'error').length,
        },
      };
    } catch (error) {
      return {
        valid: false,
        errors: [{
          type: 'schema_mismatch',
          moduleName: 'system',
          message: `Failed to validate IDs: ${error instanceof Error ? error.message : 'Unknown error'}`,
          severity: 'error',
        }],
        warnings: [],
        statistics: {
          totalModules: 0,
          modulesWithMetadata: 0,
          modulesWithoutMetadata: 0,
          orphanedMetadata: 0,
          validReferences: 0,
          invalidReferences: 0,
        },
      };
    }
  }

  /**
   * Validates that all component IDs are unique across the system.
   */
  validateUniqueness(metadataMap: Map<string, ComponentMetadata>): ValidationError[] {
    const errors: ValidationError[] = [];
    const idMap = new Map<string, ComponentMetadata[]>();

    // Group components by ID
    for (const metadata of metadataMap.values()) {
      if (!idMap.has(metadata.id)) {
        idMap.set(metadata.id, []);
      }
      idMap.get(metadata.id)!.push(metadata);
    }

    // Find duplicates
    for (const [id, components] of idMap) {
      if (components.length > 1) {
        const filePaths = components.map(c => c.filePath).join(', ');
        for (const component of components) {
          errors.push({
            type: 'invalid_reference',
            filePath: component.filePath,
            moduleName: component.name,
            message: `Duplicate ID '${id}' found in multiple components: ${filePaths}`,
            severity: 'error',
          });
        }
      }
    }

    return errors;
  }

  /**
   * Validates that all component IDs follow kebab-case format.
   */
  validateKebabCase(metadataMap: Map<string, ComponentMetadata>): ValidationError[] {
    const errors: ValidationError[] = [];
    const kebabCaseRegex = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;

    for (const metadata of metadataMap.values()) {
      if (!kebabCaseRegex.test(metadata.id)) {
        errors.push({
          type: 'schema_mismatch',
          filePath: metadata.filePath,
          moduleName: metadata.name,
          message: `Component ID '${metadata.id}' does not follow kebab-case format. Expected pattern: lowercase letters and numbers separated by hyphens (e.g., 'sidebar-item', 'nav-dropdown')`,
          severity: 'warning',
        });
      }
    }

    return errors;
  }

  /**
   * Validates that all referenced IDs in relationships and navigation exist.
   */
  validateReferences(metadataMap: Map<string, ComponentMetadata>): ValidationError[] {
    const errors: ValidationError[] = [];
    const validIds = new Set(Array.from(metadataMap.values()).map(m => m.id));

    for (const metadata of metadataMap.values()) {
      // Validate relationships.uses references
      if (metadata.relationships?.uses) {
        for (const referencedId of metadata.relationships.uses) {
          if (!validIds.has(referencedId)) {
            errors.push({
              type: 'invalid_reference',
              filePath: metadata.filePath,
              moduleName: metadata.name,
              message: `Component '${metadata.name}' references unknown component ID '${referencedId}' in relationships.uses`,
              severity: 'error',
            });
          }
        }
      }

      // Validate navigation.linksTo references
      if (metadata.navigation?.linksTo) {
        for (const referencedId of metadata.navigation.linksTo) {
          if (!validIds.has(referencedId)) {
            errors.push({
              type: 'invalid_reference',
              filePath: metadata.filePath,
              moduleName: metadata.name,
              message: `Component '${metadata.name}' references unknown component ID '${referencedId}' in navigation.linksTo`,
              severity: 'error',
            });
          }
        }
      }
    }

    return errors;
  }

  /**
   * Loads all metadata from both current and planned directories.
   */
  private async loadAllMetadata(): Promise<Map<string, ComponentMetadata>> {
    const metadataMap = new Map<string, ComponentMetadata>();

    // Load from current directory
    await this.loadMetadataFromDirectory('current', metadataMap);

    // Load from planned directory
    await this.loadMetadataFromDirectory('planned', metadataMap);

    return metadataMap;
  }

  /**
   * Loads metadata from a specific subdirectory (current or planned).
   */
  private async loadMetadataFromDirectory(
    subdirectory: 'current' | 'planned',
    metadataMap: Map<string, ComponentMetadata>
  ): Promise<void> {
    const dirPath = path.join(this.metadataBaseDir, subdirectory);

    // Check if directory exists
    if (!(await FileSystemUtils.exists(dirPath))) {
      return;
    }

    // Get all JSON files recursively
    const files = await FileSystemUtils.listFiles(dirPath, {
      recursive: true,
      extensions: ['.json'],
    });

    // Load each metadata file, but skip delta files as they are not ComponentMetadata
    for (const file of files) {
      try {
        // Skip .delta.json files as they are PlannedModificationMetadata, not ComponentMetadata
        if (file.path.endsWith('.delta.json')) {
          continue;
        }

        const metadata = await this.metadataManager.loadMetadata(file.path);
        if (metadata) {
          // Use file path as unique key to handle potential ID duplicates during loading
          const key = `${subdirectory}:${file.path}`;
          metadataMap.set(key, metadata);
        }
      } catch (error) {
        // Log error but continue processing other files
        console.warn(`Failed to load metadata from ${file.path}: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    }
  }

  /**
   * Counts the number of valid references in the system.
   */
  private countValidReferences(metadataMap: Map<string, ComponentMetadata>): number {
    const validIds = new Set(Array.from(metadataMap.values()).map(m => m.id));
    let count = 0;

    for (const metadata of metadataMap.values()) {
      // Count valid relationships.uses references
      if (metadata.relationships?.uses) {
        count += metadata.relationships.uses.filter((id: string) => validIds.has(id)).length;
      }

      // Count valid navigation.linksTo references
      if (metadata.navigation?.linksTo) {
        count += metadata.navigation.linksTo.filter((id: string) => validIds.has(id)).length;
      }
    }

    return count;
  }
}