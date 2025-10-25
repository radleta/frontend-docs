import { ComponentMetadata, AtomicModuleType } from '../types/atomic.js';
import { MetadataManager } from '../metadata/MetadataManager.js';
import { IdValidator } from '../validation/IdValidator.js';
import { ValidationError } from '../metadata/validator.js';
import { RelationshipResolver } from '../relationships/RelationshipResolver.js';
import { ErdGenerator, MermaidDiagram as ErdDiagram } from '../visualization/ErdGenerator.js';
import { NavigationGenerator, MermaidDiagram as NavigationDiagram } from '../visualization/NavigationGenerator.js';
import { PlannedMetadataLoader } from '../metadata/PlannedMetadataLoader.js';
import { FileSystemUtils } from '../utils/fileSystem.js';
import { getLogger, Logger } from '../utils/logger.js';
import path from 'path';

export interface DocumentationGeneratorOptions {
  metadataDir: string;
  outputPath?: string;
  includeValidationSummary: boolean;
  includeStatistics: boolean;
  includeComponentInventory: boolean;
  includeDiagrams: boolean;
  includePlanned: boolean;
}

export interface ComponentStatistics {
  totalComponents: number;
  countsByLevel: Map<AtomicModuleType, number>;
  mostReused: Array<{ id: string; usageCount: number }>;
  leastReused: Array<{ id: string; usageCount: number }>;
  unusedComponents: string[];
  filePathCoverage: {
    totalFiles: number;
    withMetadata: number;
    percentage: number;
  };
}

export interface DocumentationResult {
  success: boolean;
  markdownContent?: string;
  validationErrors?: ValidationError[];
  statistics?: ComponentStatistics;
  outputPath?: string;
}

/**
 * Generates comprehensive documentation that combines all visualizations and component inventory
 * into a single markdown output with embedded Mermaid diagrams.
 */
export class DocumentationGenerator {
  private readonly metadataManager: MetadataManager;
  private readonly relationshipResolver: RelationshipResolver;
  private readonly erdGenerator: ErdGenerator;
  private readonly navigationGenerator: NavigationGenerator;
  private readonly plannedMetadataLoader: PlannedMetadataLoader;
  private readonly logger: Logger;

  constructor(metadataBaseDir: string = 'src-metadata', logger?: Logger) {
    this.logger = logger || getLogger();
    this.metadataManager = new MetadataManager(metadataBaseDir);
    this.relationshipResolver = new RelationshipResolver(metadataBaseDir, this.logger);
    this.erdGenerator = new ErdGenerator(metadataBaseDir, this.logger);
    this.navigationGenerator = new NavigationGenerator(metadataBaseDir, this.logger);
    this.plannedMetadataLoader = new PlannedMetadataLoader(undefined, this.logger);
  }

  /**
   * Generates complete documentation with all visualizations and component inventory.
   */
  async generate(options: DocumentationGeneratorOptions): Promise<DocumentationResult> {
    this.logger.info('Starting documentation generation');

    try {
      // Step 1: Run validation before generation
      if (options.includeValidationSummary) {
        const validationResult = await this.runValidation(options.metadataDir);
        if (validationResult.length > 0) {
          this.logger.error(`Validation failed with ${validationResult.length} errors. Cannot generate documentation.`);
          return {
            success: false,
            validationErrors: validationResult,
          };
        }
      }

      // Step 2: Load all metadata
      this.logger.info('Loading component metadata...');
      const components = await this.loadAllMetadata(options.metadataDir, options.includePlanned);

      if (components.length === 0) {
        this.logger.warn('No component metadata found. Cannot generate documentation.');
        return {
          success: false,
          validationErrors: [{
            type: 'missing_metadata',
            filePath: options.metadataDir,
            moduleName: 'DocumentationGenerator',
            message: 'No component metadata files found in the specified directory',
            severity: 'error',
          }],
        };
      }

      // Step 3: Calculate statistics
      let statistics: ComponentStatistics | undefined;
      if (options.includeStatistics) {
        this.logger.info('Calculating component statistics...');
        statistics = await this.calculateStatistics(components);
      }

      // Step 4: Generate diagrams
      let diagrams: {
        erd?: ErdDiagram;
        navigation?: NavigationDiagram;
      } = {};

      if (options.includeDiagrams) {
        this.logger.info('Generating visualization diagrams...');
        diagrams = await this.generateAllDiagrams(components);
      }

      // Step 5: Generate markdown content
      this.logger.info('Generating markdown documentation...');
      const markdownContent = this.generateMarkdownContent(
        components,
        statistics,
        diagrams,
        options
      );

      // Step 6: Write to file if output path specified
      let outputPath: string | undefined;
      if (options.outputPath) {
        await FileSystemUtils.writeFile(options.outputPath, markdownContent);
        outputPath = options.outputPath;
        this.logger.info(`Documentation written to: ${outputPath}`);
      }

      this.logger.success('Documentation generation completed successfully');
      return {
        success: true,
        markdownContent,
        statistics,
        outputPath,
      };

    } catch (error) {
      this.logger.error('Documentation generation failed:', error instanceof Error ? error.message : String(error));
      return {
        success: false,
        validationErrors: [{
          type: 'schema_mismatch',
          filePath: options.metadataDir,
          moduleName: 'DocumentationGenerator',
          message: `Generation failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
          severity: 'error',
        }],
      };
    }
  }

  /**
   * Runs validation before generation to ensure metadata quality.
   */
  private async runValidation(metadataDir: string): Promise<ValidationError[]> {
    try {
      const idValidator = new IdValidator(metadataDir);
      const validationResult = await idValidator.validateAllIds();

      // Load metadata for field validation
      const metadataMap = await this.loadAllMetadataAsMap(metadataDir);
      const fieldErrors = this.validateRequiredFields(metadataMap);

      return [...validationResult.errors, ...fieldErrors];
    } catch (error) {
      this.logger.warn('Validation failed:', error instanceof Error ? error.message : String(error));
      return [{
        type: 'schema_mismatch',
        filePath: metadataDir,
        moduleName: 'DocumentationGenerator',
        message: `Validation failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
        severity: 'error',
      }];
    }
  }

  /**
   * Loads all component metadata with optional planned changes merge.
   */
  private async loadAllMetadata(metadataBaseDir: string, includePlanned: boolean = false): Promise<ComponentMetadata[]> {
    if (includePlanned) {
      // Use PlannedMetadataLoader for unified metadata with merge
      this.logger.info('Loading metadata with planned changes merge');
      const mergeResult = await this.plannedMetadataLoader.loadAndMerge({
        metadataDir: metadataBaseDir,
        includeValidation: true,
      });

      if (!mergeResult.success) {
        this.logger.warn(`Planned metadata merge had ${mergeResult.conflicts.length} conflicts`);
        for (const conflict of mergeResult.conflicts) {
          this.logger.warn(`  - ${conflict.type}: ${conflict.message}`);
        }
      }

      // Check for partial loading failures and warn about them
      if (mergeResult.statistics.currentComponents > 0 || mergeResult.statistics.plannedAdditions > 0) {
        if (mergeResult.statistics.plannedModifications === 0) {
          this.logger.warn('⚠️  No planned modifications were loaded. If you expected delta files, check that they are in planned/modifications/ directory with .delta.json extension.');
        }
      }

      this.logger.debug(`Loaded ${mergeResult.statistics.totalMerged} components (${mergeResult.statistics.currentComponents} current + ${mergeResult.statistics.plannedAdditions} planned additions + ${mergeResult.statistics.plannedModifications} modifications)`);
      return mergeResult.mergedComponents;
    } else {
      // Load current only using existing logic
      const components: ComponentMetadata[] = [];
      await this.loadMetadataFromDirectory('current', metadataBaseDir, components);

      // Mark all current components with status='current'
      for (const component of components) {
        component.status = 'current';
      }

      this.logger.debug(`Loaded ${components.length} components from current directory only`);
      return components;
    }
  }

  /**
   * Loads metadata from a specific subdirectory (current or planned).
   */
  private async loadMetadataFromDirectory(
    subdirectory: 'current' | 'planned',
    metadataBaseDir: string,
    components: ComponentMetadata[]
  ): Promise<void> {
    const dirPath = path.join(metadataBaseDir, subdirectory);

    // Check if directory exists
    if (!(await FileSystemUtils.exists(dirPath))) {
      this.logger.debug(`Directory does not exist: ${dirPath}`);
      return;
    }

    // Get all JSON files recursively
    const files = await FileSystemUtils.listFiles(dirPath, {
      recursive: true,
      extensions: ['.json'],
    });

    // Load each metadata file
    for (const file of files) {
      try {
        const metadata = await this.metadataManager.loadMetadata(file.path);
        if (metadata) {
          components.push(metadata);
        }
      } catch (error) {
        this.logger.warn(`Failed to load metadata from ${file.path}: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    }
  }

  /**
   * Loads all metadata as a map for validation purposes.
   */
  private async loadAllMetadataAsMap(metadataBaseDir: string, includePlanned: boolean = true): Promise<Map<string, ComponentMetadata>> {
    const metadataMap = new Map<string, ComponentMetadata>();
    const components = await this.loadAllMetadata(metadataBaseDir, includePlanned);

    for (const component of components) {
      const key = component.filePath || component.id;
      metadataMap.set(key, component);
    }

    return metadataMap;
  }

  /**
   * Validates required fields in component metadata.
   */
  private validateRequiredFields(metadataMap: Map<string, ComponentMetadata>): ValidationError[] {
    const errors: ValidationError[] = [];

    for (const [key, metadata] of metadataMap) {
      const filePath = metadata.filePath || key;

      // Check required fields
      if (!metadata.id || typeof metadata.id !== 'string' || metadata.id.trim() === '') {
        errors.push({
          type: 'schema_mismatch',
          filePath,
          moduleName: metadata.name || 'unknown',
          message: 'Required field "id" is missing or empty',
          severity: 'error',
        });
      }

      if (!metadata.name || typeof metadata.name !== 'string' || metadata.name.trim() === '') {
        errors.push({
          type: 'schema_mismatch',
          filePath,
          moduleName: metadata.name || 'unknown',
          message: 'Required field "name" is missing or empty',
          severity: 'error',
        });
      }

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
    }

    return errors;
  }

  /**
   * Calculates comprehensive component statistics and reuse metrics.
   */
  private async calculateStatistics(components: ComponentMetadata[]): Promise<ComponentStatistics> {
    // Count by atomic level
    const countsByLevel = new Map<AtomicModuleType, number>();
    const atomicLevels: AtomicModuleType[] = ['Atom', 'Molecule', 'Organism', 'Template', 'Page'];

    for (const level of atomicLevels) {
      countsByLevel.set(level, 0);
    }

    for (const component of components) {
      const current = countsByLevel.get(component.moduleType) || 0;
      countsByLevel.set(component.moduleType, current + 1);
    }

    // Calculate usage counts for reuse metrics
    const usageCounts = new Map<string, number>();
    for (const component of components) {
      try {
        const usedBy = await this.relationshipResolver.resolveUsedBy(component.id);
        usageCounts.set(component.id, usedBy.length);
      } catch (error) {
        this.logger.debug(`Failed to calculate usage for ${component.id}: ${error instanceof Error ? error.message : 'Unknown error'}`);
        usageCounts.set(component.id, 0);
      }
    }

    // Find most and least reused components
    const sortedByUsage = Array.from(usageCounts.entries()).sort((a, b) => b[1] - a[1]);
    const mostReused = sortedByUsage.slice(0, 5).map(([id, usageCount]) => ({ id, usageCount }));
    const leastReused = sortedByUsage.slice(-5).reverse().map(([id, usageCount]) => ({ id, usageCount }));
    const unusedComponents = sortedByUsage.filter(([, usageCount]) => usageCount === 0).map(([id]) => id);

    // Calculate file path coverage
    const totalFiles = components.length;
    const withMetadata = components.filter(c => c.filePath && c.filePath.trim() !== '').length;
    const filePathCoverage = {
      totalFiles,
      withMetadata,
      percentage: totalFiles > 0 ? Math.round((withMetadata / totalFiles) * 100) : 0,
    };

    return {
      totalComponents: components.length,
      countsByLevel,
      mostReused,
      leastReused,
      unusedComponents,
      filePathCoverage,
    };
  }

  /**
   * Generates all visualization diagrams.
   */
  private async generateAllDiagrams(components: ComponentMetadata[]): Promise<{
    erd?: ErdDiagram;
    navigation?: NavigationDiagram;
  }> {
    const diagrams: {
      erd?: ErdDiagram;
      navigation?: NavigationDiagram;
    } = {};

    try {
      // Generate ERD
      diagrams.erd = await this.erdGenerator.generateComponentERD(components);
      this.logger.debug('Generated ERD diagram');
    } catch (error) {
      this.logger.warn('Failed to generate ERD diagram:', error instanceof Error ? error.message : String(error));
    }

    try {
      // Generate navigation flow
      diagrams.navigation = await this.navigationGenerator.generateNavigationFlow(components);
      this.logger.debug('Generated navigation diagram');
    } catch (error) {
      this.logger.warn('Failed to generate navigation diagram:', error instanceof Error ? error.message : String(error));
    }

    return diagrams;
  }

  /**
   * Generates the complete markdown documentation content.
   */
  private generateMarkdownContent(
    components: ComponentMetadata[],
    statistics?: ComponentStatistics,
    diagrams?: {
      erd?: ErdDiagram;
      navigation?: NavigationDiagram;
    },
    options?: DocumentationGeneratorOptions
  ): string {
    const lines: string[] = [];

    // Title and overview
    lines.push('# Component Documentation');
    lines.push('');
    lines.push('This document provides a comprehensive overview of all components in the system,');
    lines.push('organized by atomic design principles with visualizations and detailed inventory.');
    lines.push('');

    // Summary statistics
    if (statistics && options?.includeStatistics) {
      lines.push(...this.generateStatisticsSection(statistics, components));
      lines.push('');
    }

    // Component inventory
    if (options?.includeComponentInventory) {
      lines.push(...this.generateComponentInventorySection(components));
      lines.push('');
    }

    // Visualizations
    if (diagrams && options?.includeDiagrams) {
      lines.push(...this.generateVisualizationsSection(diagrams));
      lines.push('');
    }

    // Generation metadata
    lines.push(...this.generateMetadataSection());

    return lines.join('\n');
  }

  /**
   * Generates the statistics section of the documentation.
   */
  private generateStatisticsSection(statistics: ComponentStatistics, components?: ComponentMetadata[]): string[] {
    const lines: string[] = [];

    lines.push('## Summary Statistics');
    lines.push('');
    lines.push(`- **Total Components**: ${statistics.totalComponents}`);

    // Show planned vs current breakdown if available
    if (components) {
      const currentCount = components.filter(c => c.status === 'current' || !c.status).length;
      const plannedCount = components.filter(c => c.status === 'planned').length;

      if (plannedCount > 0) {
        lines.push(`  - **Current Components**: ${currentCount}`);
        lines.push(`  - **Planned Components**: ${plannedCount}`);
      }
    }

    // Counts by atomic level
    const atomicLevels: AtomicModuleType[] = ['Atom', 'Molecule', 'Organism', 'Template', 'Page'];
    for (const level of atomicLevels) {
      const count = statistics.countsByLevel.get(level) || 0;
      lines.push(`- **${level}s**: ${count}`);
    }

    lines.push(`- **File Path Coverage**: ${statistics.filePathCoverage.withMetadata}/${statistics.filePathCoverage.totalFiles} (${statistics.filePathCoverage.percentage}%)`);
    lines.push('');

    // Reuse metrics
    lines.push('### Reuse Metrics');
    lines.push('');

    if (statistics.mostReused.length > 0) {
      lines.push('**Most Reused Components:**');
      for (const { id, usageCount } of statistics.mostReused) {
        lines.push(`- ${id}: used by ${usageCount} components`);
      }
      lines.push('');
    }

    if (statistics.unusedComponents.length > 0) {
      lines.push(`**Unused Components**: ${statistics.unusedComponents.length} components are not used by any other components`);
      if (statistics.unusedComponents.length <= 10) {
        lines.push(`- ${statistics.unusedComponents.join(', ')}`);
      } else {
        lines.push(`- ${statistics.unusedComponents.slice(0, 10).join(', ')}, and ${statistics.unusedComponents.length - 10} more`);
      }
      lines.push('');
    }

    return lines;
  }

  /**
   * Generates the component inventory section grouped by atomic level.
   */
  private generateComponentInventorySection(components: ComponentMetadata[]): string[] {
    const lines: string[] = [];

    lines.push('## Component Inventory');
    lines.push('');
    lines.push('Complete inventory of all components organized by atomic design levels.');
    lines.push('');

    // Group components by atomic level
    const groupedComponents = new Map<AtomicModuleType, ComponentMetadata[]>();
    const atomicLevels: AtomicModuleType[] = ['Atom', 'Molecule', 'Organism', 'Template', 'Page'];

    for (const level of atomicLevels) {
      groupedComponents.set(level, []);
    }

    for (const component of components) {
      const existing = groupedComponents.get(component.moduleType) || [];
      existing.push(component);
      groupedComponents.set(component.moduleType, existing);
    }

    // Generate sections for each atomic level
    for (const level of atomicLevels) {
      const levelComponents = groupedComponents.get(level) || [];

      if (levelComponents.length > 0) {
        lines.push(`### ${level}s (${levelComponents.length})`);
        lines.push('');

        // Sort components by name
        const sortedComponents = levelComponents.sort((a, b) => a.name.localeCompare(b.name));

        lines.push('| ID | Name | Description | File Path | Status |');
        lines.push('|----|----|-----------|-----------|---------| ');

        for (const component of sortedComponents) {
          const description = component.purpose || '*No description*';
          const truncatedDescription = description.length > 80 ? description.substring(0, 77) + '...' : description;
          const filePath = component.filePath ? `\`${component.filePath}\`` : '*Not specified*';
          const status = component.status === 'planned' ? '🔮 Planned' : '✅ Current';

          lines.push(`| ${component.id} | ${component.name} | ${truncatedDescription} | ${filePath} | ${status} |`);
        }

        lines.push('');
      }
    }

    return lines;
  }

  /**
   * Generates the visualizations section with all diagram types.
   */
  private generateVisualizationsSection(diagrams: {
    erd?: ErdDiagram;
    navigation?: NavigationDiagram;
  }): string[] {
    const lines: string[] = [];

    lines.push('## Visualizations');
    lines.push('');
    lines.push('Visual representations of component relationships and navigation flows.');
    lines.push('');

    // Component Relationship ERD
    if (diagrams.erd) {
      lines.push(`### ${diagrams.erd.title}`);
      lines.push('');
      lines.push('Shows relationships between components with composition (solid lines) and navigation (dashed lines).');
      lines.push('');
      lines.push(diagrams.erd.content);
      lines.push('');
    }

    // Page Navigation Flow
    if (diagrams.navigation) {
      lines.push(`### ${diagrams.navigation.title}`);
      lines.push('');
      lines.push('Shows navigation paths between pages with annotations indicating enabling UI components.');
      lines.push('');
      lines.push(diagrams.navigation.content);
      lines.push('');
    }

    return lines;
  }

  /**
   * Generates the generation metadata section.
   */
  private generateMetadataSection(): string[] {
    return [
      '## Generation Metadata',
      '',
      `**Generator**: DocumentationGenerator v1.0.0`,
      `**Format**: Markdown with embedded Mermaid diagrams`,
      '',
      '---',
      '',
      '*This document was automatically generated. Do not edit manually.*',
    ];
  }
}