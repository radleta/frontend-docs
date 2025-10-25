import { getLogger } from '@utils/logger';
import { ModuleInfo } from '@discovery/moduleTypes';
import { MetadataCollection } from './reader';
import {
  CurrentModuleMetadata,
  PlannedAdditionMetadata,
  PlannedModificationMetadata,
} from './schemas';

export interface ValidationError {
  type: 'missing_metadata' | 'orphaned_metadata' | 'schema_mismatch' | 'invalid_reference';
  filePath?: string;
  moduleName: string;
  message: string;
  severity: 'warning' | 'error';
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationError[];
  statistics: {
    totalModules: number;
    modulesWithMetadata: number;
    modulesWithoutMetadata: number;
    orphanedMetadata: number;
    validReferences: number;
    invalidReferences: number;
  };
}

export class MetadataValidator {
  private logger = getLogger();

  validateMetadata(
    discoveredModules: ModuleInfo[],
    metadata: MetadataCollection
  ): ValidationResult {
    this.logger.info('Validating metadata consistency');

    const result: ValidationResult = {
      valid: true,
      errors: [],
      warnings: [],
      statistics: {
        totalModules: discoveredModules.length,
        modulesWithMetadata: 0,
        modulesWithoutMetadata: 0,
        orphanedMetadata: 0,
        validReferences: 0,
        invalidReferences: 0,
      },
    };

    // Create lookup maps for efficient validation
    const moduleMap = new Map(discoveredModules.map(m => [m.name, m]));
    const allKnownModules = new Set([
      ...discoveredModules.map(m => m.name),
      ...metadata.plannedAdditions.keys(),
    ]);

    // Validate current metadata
    this.validateCurrentMetadata(moduleMap, metadata.current, result);

    // Validate planned additions
    this.validatePlannedAdditions(metadata.plannedAdditions, allKnownModules, result);

    // Validate planned modifications
    this.validatePlannedModifications(metadata.plannedModifications, allKnownModules, result);

    // Check for missing metadata
    this.checkMissingMetadata(discoveredModules, metadata.current, result);

    // Check for orphaned metadata
    this.checkOrphanedMetadata(moduleMap, metadata.current, result);

    // Set overall validation status
    result.valid = result.errors.length === 0;

    this.logger.success(
      `Validation complete: ${result.errors.length} errors, ${result.warnings.length} warnings`
    );

    return result;
  }

  private validateCurrentMetadata(
    moduleMap: Map<string, ModuleInfo>,
    currentMetadata: Map<string, CurrentModuleMetadata>,
    result: ValidationResult
  ): void {
    for (const [name, metadata] of currentMetadata) {
      const module = moduleMap.get(name);

      if (!module) {
        result.statistics.orphanedMetadata++;
        result.warnings.push({
          type: 'orphaned_metadata',
          moduleName: name,
          message: `Metadata exists for module '${name}' but no corresponding source file was found`,
          severity: 'warning',
        });
        continue;
      }

      result.statistics.modulesWithMetadata++;

      // Validate module type consistency
      if (metadata.moduleType !== module.moduleType) {
        result.errors.push({
          type: 'schema_mismatch',
          moduleName: name,
          message: `Module type mismatch: metadata says '${metadata.moduleType}', source code detected '${module.moduleType}'`,
          severity: 'error',
        });
      }

      // Validate relationships
      this.validateRelationships(metadata, moduleMap, result);
    }
  }

  private validatePlannedAdditions(
    plannedAdditions: Map<string, PlannedAdditionMetadata>,
    allKnownModules: Set<string>,
    result: ValidationResult
  ): void {
    for (const [name, metadata] of plannedAdditions) {
      // Check if planned addition conflicts with existing module
      if (allKnownModules.has(name)) {
        result.warnings.push({
          type: 'schema_mismatch',
          moduleName: name,
          message: `Planned addition '${name}' conflicts with existing module`,
          severity: 'warning',
        });
      }

      // Validate dependencies
      if (metadata.dependencies) {
        for (const dep of metadata.dependencies) {
          if (!allKnownModules.has(dep)) {
            result.statistics.invalidReferences++;
            result.errors.push({
              type: 'invalid_reference',
              moduleName: name,
              message: `Planned addition '${name}' depends on unknown module '${dep}'`,
              severity: 'error',
            });
          } else {
            result.statistics.validReferences++;
          }
        }
      }
    }
  }

  private validatePlannedModifications(
    plannedModifications: Map<string, PlannedModificationMetadata>,
    allKnownModules: Set<string>,
    result: ValidationResult
  ): void {
    for (const [, metadata] of plannedModifications) {
      if (!allKnownModules.has(metadata.targetModule)) {
        result.statistics.invalidReferences++;
        result.errors.push({
          type: 'invalid_reference',
          moduleName: metadata.targetModule,
          message: `Planned modification targets unknown module '${metadata.targetModule}'`,
          severity: 'error',
        });
      } else {
        result.statistics.validReferences++;
      }
    }
  }

  private validateRelationships(
    metadata: CurrentModuleMetadata,
    moduleMap: Map<string, ModuleInfo>,
    result: ValidationResult
  ): void {
    if (!metadata.relationships) return;

    // Validate 'uses' relationships
    if (metadata.relationships.uses) {
      for (const componentId of metadata.relationships.uses) {
        if (!moduleMap.has(componentId)) {
          result.statistics.invalidReferences++;
          result.warnings.push({
            type: 'invalid_reference',
            moduleName: metadata.name,
            message: `Module '${metadata.name}' references unknown module '${componentId}' in uses relationship`,
            severity: 'warning',
          });
        } else {
          result.statistics.validReferences++;
        }
      }
    }

    // Skip renderedBy validation - this is legacy and not part of atomic design

    // Validate navigation links
    if (metadata.navigation?.linksTo) {
      for (const pageId of metadata.navigation.linksTo) {
        if (!moduleMap.has(pageId)) {
          result.statistics.invalidReferences++;
          result.warnings.push({
            type: 'invalid_reference',
            moduleName: metadata.name,
            message: `Module '${metadata.name}' navigation references unknown page '${pageId}'`,
            severity: 'warning',
          });
        } else {
          result.statistics.validReferences++;
        }
      }
    }
  }

  private checkMissingMetadata(
    discoveredModules: ModuleInfo[],
    currentMetadata: Map<string, CurrentModuleMetadata>,
    result: ValidationResult
  ): void {
    this.logger.debug(`Checking ${discoveredModules.length} discovered modules against ${currentMetadata.size} metadata entries`);
    this.logger.debug(`Available metadata keys: ${Array.from(currentMetadata.keys()).join(', ')}`);

    for (const module of discoveredModules) {
      if (!currentMetadata.has(module.name)) {
        result.statistics.modulesWithoutMetadata++;
        result.warnings.push({
          type: 'missing_metadata',
          filePath: module.filePath,
          moduleName: module.name,
          message: `No metadata found for ${module.moduleType} '${module.name}' (${module.filePath})`,
          severity: 'warning',
        });
      } else {
        this.logger.debug(`Found metadata for module: ${module.name}`);
      }
    }
  }

  private checkOrphanedMetadata(
    moduleMap: Map<string, ModuleInfo>,
    currentMetadata: Map<string, CurrentModuleMetadata>,
    result: ValidationResult
  ): void {
    for (const [name] of currentMetadata) {
      if (!moduleMap.has(name)) {
        result.statistics.orphanedMetadata++;
        // This is already handled in validateCurrentMetadata
      }
    }
  }

  validateSingleMetadata(
    metadata: CurrentModuleMetadata,
    module?: ModuleInfo
  ): ValidationError[] {
    const errors: ValidationError[] = [];

    // Validate required fields
    if (!metadata.name.trim()) {
      errors.push({
        type: 'schema_mismatch',
        moduleName: metadata.name,
        message: 'Module name cannot be empty',
        severity: 'error',
      });
    }

    if (metadata.purpose && !metadata.purpose.trim()) {
      errors.push({
        type: 'schema_mismatch',
        moduleName: metadata.name,
        message: 'Module purpose cannot be empty when provided',
        severity: 'warning',
      });
    }

    if (metadata.domain && !metadata.domain.trim()) {
      errors.push({
        type: 'schema_mismatch',
        moduleName: metadata.name,
        message: 'Module domain cannot be empty when provided',
        severity: 'warning',
      });
    }

    // Validate against discovered module if provided
    if (module) {
      if (metadata.moduleType !== module.moduleType) {
        errors.push({
          type: 'schema_mismatch',
          moduleName: metadata.name,
          message: `Module type mismatch: metadata says '${metadata.moduleType}', source code detected '${module.moduleType}'`,
          severity: 'error',
        });
      }

      if (metadata.name !== module.name) {
        errors.push({
          type: 'schema_mismatch',
          moduleName: metadata.name,
          message: `Module name mismatch: metadata says '${metadata.name}', source code detected '${module.name}'`,
          severity: 'error',
        });
      }
    }

    return errors;
  }
}