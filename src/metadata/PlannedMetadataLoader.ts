import { ComponentMetadata } from '../types/atomic.js';
import { MetadataReader } from './reader.js';
import { PlannedAdditionMetadata, PlannedModificationMetadata } from './schemas.js';
import { getLogger, Logger } from '../utils/logger.js';
import { FileSystemUtils } from '../utils/fileSystem.js';

export interface PlannedMetadataLoaderOptions {
  metadataDir: string;
  includeValidation?: boolean;
}

export interface MergeConflict {
  type: 'id_collision' | 'relationship_conflict' | 'schema_mismatch';
  affectedComponent: string;
  message: string;
  conflictData?: unknown; // Replaced any with unknown for better type safety
}

export interface MergeResult {
  success: boolean;
  mergedComponents: ComponentMetadata[];
  conflicts: MergeConflict[];
  statistics: {
    currentComponents: number;
    plannedAdditions: number;
    plannedModifications: number;
    totalMerged: number;
  };
}

/**
 * Loads and merges planned changes with current metadata when --include-planned flag is set.
 * Creates unified documentation showing both current and future architecture.
 */
export class PlannedMetadataLoader {
  private readonly metadataReader: MetadataReader;
  private readonly logger: Logger;

  constructor(metadataReader?: MetadataReader, logger?: Logger) {
    this.metadataReader = metadataReader || new MetadataReader();
    this.logger = logger || getLogger();
  }

  /**
   * Scans and validates planned/additions and planned/modifications directories,
   * then merges with current metadata to create unified documentation.
   */
  async loadAndMerge(options: PlannedMetadataLoaderOptions): Promise<MergeResult> {
    this.logger.info('Starting planned metadata merge process');

    try {
      // Step 1: Validate planned structure
      const validationResult = await this.validatePlannedStructure(options.metadataDir);
      if (!validationResult.isValid) {
        return {
          success: false,
          mergedComponents: [],
          conflicts: validationResult.errors.map(error => ({
            type: 'schema_mismatch',
            affectedComponent: 'structure',
            message: error,
          })),
          statistics: { currentComponents: 0, plannedAdditions: 0, plannedModifications: 0, totalMerged: 0 },
        };
      }

      // Step 2: Load all metadata
      const metadataResult = await this.metadataReader.readAllMetadata({
        metadataDir: options.metadataDir,
        validateSchemas: options.includeValidation ?? true,
      });

      if (metadataResult.errors.length > 0) {
        this.logger.warn(`Found ${metadataResult.errors.length} metadata read errors`);
      }

      // Step 3: Execute merge operations
      const mergeResult = await this.executeMerge(
        metadataResult.metadata.current,
        metadataResult.metadata.plannedAdditions,
        metadataResult.metadata.plannedModifications
      );

      // Step 4: Verify merged result integrity
      const verificationResult = this.verifyMergedResult(mergeResult.mergedComponents);
      if (!verificationResult.isValid) {
        mergeResult.conflicts.push(...verificationResult.errors.map(error => ({
          type: 'relationship_conflict' as const,
          affectedComponent: 'verification',
          message: error,
        })));
        // Update success flag based on total conflicts
        mergeResult.success = false;
      }

      this.logger.success(`Merge completed: ${mergeResult.statistics.totalMerged} total components`);
      return mergeResult;

    } catch (error) {
      this.logger.error('Planned metadata merge failed:', error instanceof Error ? error.message : String(error));
      return {
        success: false,
        mergedComponents: [],
        conflicts: [{
          type: 'schema_mismatch',
          affectedComponent: 'loader',
          message: `Merge failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
        }],
        statistics: { currentComponents: 0, plannedAdditions: 0, plannedModifications: 0, totalMerged: 0 },
      };
    }
  }

  /**
   * Validates that the planned metadata directory structure exists and is correctly organized.
   */
  private async validatePlannedStructure(metadataDir: string): Promise<{ isValid: boolean; errors: string[] }> {
    const errors: string[] = [];
    const requiredDirs = ['additions', 'modifications'];
    const plannedDir = FileSystemUtils.joinPath(metadataDir, 'planned');

    // Check if planned directory exists
    if (!(await FileSystemUtils.exists(plannedDir))) {
      this.logger.debug('Planned directory does not exist - treating as no planned changes');
      return { isValid: true, errors: [] };
    }

    // Check required subdirectories
    for (const dir of requiredDirs) {
      const dirPath = FileSystemUtils.joinPath(plannedDir, dir);
      if (!(await FileSystemUtils.exists(dirPath))) {
        this.logger.debug(`Planned ${dir} directory does not exist - treating as empty`);
      }
    }

    return { isValid: errors.length === 0, errors };
  }

  /**
   * Executes merge operations in dependency order with conflict detection.
   */
  private async executeMerge(
    current: Map<string, ComponentMetadata>,
    plannedAdditions: Map<string, PlannedAdditionMetadata>,
    plannedModifications: Map<string, PlannedModificationMetadata>
  ): Promise<MergeResult> {
    const conflicts: MergeConflict[] = [];
    const mergedComponents: ComponentMetadata[] = [];

    // Step 1: Add all current components with status='current'
    for (const [_key, component] of current) {
      const mergedComponent: ComponentMetadata = {
        ...component,
        status: 'current',
      };
      mergedComponents.push(mergedComponent);
    }

    // Step 2: Apply planned additions with status='planned'
    for (const [_key, plannedAddition] of plannedAdditions) {
      // Check for ID collisions
      const existingComponent = mergedComponents.find(c => c.id === plannedAddition.id);
      if (existingComponent) {
        conflicts.push({
          type: 'id_collision',
          affectedComponent: plannedAddition.id,
          message: `Planned addition conflicts with existing component ID: ${plannedAddition.id}`,
          conflictData: { existing: existingComponent, planned: plannedAddition },
        });
        continue;
      }

      // Convert planned addition to ComponentMetadata
      const mergedComponent: ComponentMetadata = {
        id: plannedAddition.id,
        name: plannedAddition.name,
        moduleType: plannedAddition.moduleType,
        filePath: plannedAddition.filePath,
        purpose: plannedAddition.purpose,
        domain: plannedAddition.domain,
        relationships: plannedAddition.relationships,
        navigation: plannedAddition.navigation,
        businessRules: plannedAddition.businessRules,
        metadata: plannedAddition.metadata,
        status: 'planned',
        deltaType: 'addition',
      };

      mergedComponents.push(mergedComponent);
      this.logger.debug(`Added planned component: ${plannedAddition.id}`);
    }

    // Step 3: Apply planned modifications (delta changes) to existing components
    for (const [_key, plannedModification] of plannedModifications) {
      const targetComponent = mergedComponents.find(c => c.id === plannedModification.targetModule);

      if (!targetComponent) {
        conflicts.push({
          type: 'schema_mismatch',
          affectedComponent: plannedModification.targetModule,
          message: `Cannot apply modification: target component '${plannedModification.targetModule}' not found`,
          conflictData: plannedModification,
        });
        continue;
      }

      // Apply delta modifications
      try {
        this.applyDeltaModifications(targetComponent, plannedModification);
        // Mark component as modified
        targetComponent.deltaType = 'modification';
        this.logger.debug(`Applied modifications to: ${plannedModification.targetModule}`);
      } catch (error) {
        conflicts.push({
          type: 'schema_mismatch',
          affectedComponent: plannedModification.targetModule,
          message: `Failed to apply modifications: ${error instanceof Error ? error.message : String(error)}`,
          conflictData: plannedModification,
        });
      }
    }

    return {
      success: conflicts.length === 0,
      mergedComponents,
      conflicts,
      statistics: {
        currentComponents: current.size,
        plannedAdditions: plannedAdditions.size,
        plannedModifications: plannedModifications.size,
        totalMerged: mergedComponents.length,
      },
    };
  }

  /**
   * Applies delta modifications to an existing component.
   */
  private applyDeltaModifications(
    targetComponent: ComponentMetadata,
    modification: PlannedModificationMetadata
  ): void {
    // Apply removals FIRST (before additions to avoid conflicts)
    if (modification.removals) {
      for (const [field, value] of Object.entries(modification.removals)) {
        if (field === 'relationships' && targetComponent.relationships && typeof value === 'object' && value !== null) {
          // Remove specific relationship items
          if (value.uses && Array.isArray(value.uses) && targetComponent.relationships.uses) {
            targetComponent.relationships.uses = targetComponent.relationships.uses.filter(
              item => !value.uses.includes(item)
            );
          }
        } else if (field === 'navigation' && targetComponent.navigation && typeof value === 'object' && value !== null) {
          // Remove specific navigation items
          if (value.linksTo && Array.isArray(value.linksTo) && targetComponent.navigation.linksTo) {
            targetComponent.navigation.linksTo = targetComponent.navigation.linksTo.filter(
              item => !value.linksTo.includes(item)
            );
          }
        } else if (field === 'businessRules' && Array.isArray(value) && targetComponent.businessRules) {
          // Remove specific business rules
          targetComponent.businessRules = targetComponent.businessRules.filter(
            rule => !value.includes(rule)
          );
        } else if (value === true) {
          // Remove entire field
          delete (targetComponent as unknown as Record<string, unknown>)[field];
        }
      }
    }

    // Apply additions
    if (modification.additions) {
      for (const [field, value] of Object.entries(modification.additions)) {
        if (field === 'relationships' && typeof value === 'object' && value !== null) {
          // Ensure relationships object exists
          if (!targetComponent.relationships) {
            targetComponent.relationships = {};
          }
          // Merge relationship arrays
          if (value.uses && Array.isArray(value.uses)) {
            targetComponent.relationships.uses = [
              ...(targetComponent.relationships.uses || []),
              ...value.uses,
            ];
          }
        } else if (field === 'navigation' && typeof value === 'object' && value !== null) {
          // Ensure navigation object exists
          if (!targetComponent.navigation) {
            targetComponent.navigation = {};
          }
          // Merge navigation arrays
          if (value.linksTo && Array.isArray(value.linksTo)) {
            targetComponent.navigation.linksTo = [
              ...(targetComponent.navigation.linksTo || []),
              ...value.linksTo,
            ];
          }
        } else if (field === 'businessRules' && Array.isArray(value)) {
          // Add business rules
          targetComponent.businessRules = [
            ...(targetComponent.businessRules || []),
            ...value,
          ];
        } else {
          // Direct field addition/replacement
          (targetComponent as unknown as Record<string, unknown>)[field] = value;
        }
      }
    }

    // Apply modifications (field updates) LAST
    if (modification.modifications) {
      for (const [field, value] of Object.entries(modification.modifications)) {
        // Always apply modifications regardless of current field existence
        (targetComponent as unknown as Record<string, unknown>)[field] = value;
      }
    }
  }

  /**
   * Verifies the integrity of merged metadata (relationships, navigation flows).
   */
  private verifyMergedResult(mergedComponents: ComponentMetadata[]): { isValid: boolean; errors: string[] } {
    const errors: string[] = [];
    const componentIds = new Set(mergedComponents.map(c => c.id));

    // Check relationship integrity
    for (const component of mergedComponents) {
      if (component.relationships?.uses) {
        for (const usedId of component.relationships.uses) {
          if (!componentIds.has(usedId)) {
            errors.push(`Component '${component.id}' references non-existent component '${usedId}' in relationships.uses`);
          }
        }
      }

      if (component.navigation?.linksTo) {
        for (const linkedId of component.navigation.linksTo) {
          if (!componentIds.has(linkedId)) {
            errors.push(`Component '${component.id}' references non-existent component '${linkedId}' in navigation.linksTo`);
          }
        }
      }
    }

    // Check for circular dependencies using DFS with cycle detection
    const visitState = new Map<string, 'white' | 'gray' | 'black'>();
    const detectedCycles: string[][] = [];

    // Initialize all components as 'white' (unvisited)
    for (const component of mergedComponents) {
      visitState.set(component.id, 'white');
    }

    const detectCircularDependency = (componentId: string, path: string[]): boolean => {
      const state = visitState.get(componentId);

      if (state === 'gray') {
        // Found a back edge - cycle detected, capture the cycle path
        const cycleStartIndex = path.indexOf(componentId);
        if (cycleStartIndex !== -1) {
          const cyclePath = [...path.slice(cycleStartIndex), componentId];
          detectedCycles.push(cyclePath);
        }
        return true;
      }

      if (state === 'black') {
        // Already fully processed
        return false;
      }

      // Mark as currently being processed
      visitState.set(componentId, 'gray');

      const component = mergedComponents.find(c => c.id === componentId);
      if (component?.relationships?.uses) {
        for (const usedId of component.relationships.uses) {
          if (detectCircularDependency(usedId, [...path, componentId])) {
            return true;
          }
        }
      }

      // Mark as fully processed
      visitState.set(componentId, 'black');
      return false;
    };

    // Check each component for cycles
    for (const component of mergedComponents) {
      if (visitState.get(component.id) === 'white') {
        detectCircularDependency(component.id, []);
      }
    }

    // Report circular dependencies with enhanced error messages
    if (detectedCycles.length > 0) {
      for (const cycle of detectedCycles) {
        const cyclePath = cycle.join(' → ');
        errors.push(
          `Circular dependency detected: ${cyclePath}. ` +
          `To resolve: Remove one of these dependencies by refactoring shared logic into a separate component or ` +
          `consider using dependency injection patterns.`
        );
      }
    }

    return { isValid: errors.length === 0, errors };
  }
}