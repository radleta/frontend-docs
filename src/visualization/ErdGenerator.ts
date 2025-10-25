import { ComponentMetadata, AtomicModuleType } from '../types/atomic.js';
import { RelationshipResolver } from '../relationships/RelationshipResolver.js';
import { getLogger, Logger } from '../utils/logger.js';

export interface MermaidDiagram {
  title: string;
  content: string;
  type: 'flowchart' | 'graph' | 'classDiagram';
}

/**
 * Generates Mermaid ERD (Entity Relationship Diagram) diagrams for component relationships
 * with atomic level annotations and visual styling.
 */
export class ErdGenerator {
  private readonly relationshipResolver: RelationshipResolver;
  private readonly logger: Logger;

  constructor(metadataBaseDir: string = 'src-metadata', logger?: Logger) {
    this.relationshipResolver = new RelationshipResolver(metadataBaseDir, logger);
    this.logger = logger || getLogger();
  }

  /**
   * Generates a component ERD diagram showing relationships with atomic level annotations.
   *
   * @param components Array of component metadata to include in the diagram
   * @returns MermaidDiagram with ERD visualization
   */
  async generateComponentERD(components: ComponentMetadata[]): Promise<MermaidDiagram> {
    this.logger.info('Generating component ERD diagram');

    const lines: string[] = [];
    lines.push('```mermaid');
    lines.push('graph TB');
    lines.push('');

    // Add nodes with atomic level annotations
    for (const component of components) {
      const nodeId = this.sanitizeId(component.id);
      const label = this.createNodeLabel(component);
      const atomicClass = this.getAtomicLevelClass(component.moduleType, component.status);
      lines.push(`  ${nodeId}[${label}]:::${atomicClass}`);
    }
    lines.push('');

    // Add composition relationships (uses) - solid lines
    await this.addCompositionRelationships(components, lines);

    // Add navigation relationships (linksTo) - dashed lines
    await this.addNavigationRelationships(components, lines);

    // Add CSS styling for atomic levels
    this.addAtomicLevelStyling(lines, components);

    // Add legend explaining visual conventions
    this.addLegend(lines, components);

    lines.push('```');

    return {
      title: 'Component Relationship ERD',
      content: lines.join('\n'),
      type: 'graph',
    };
  }

  /**
   * Creates a formatted node label with component info and atomic level.
   * Format: id<br/>name<br/><i>atomicLevel</i> [status] [delta]
   */
  private createNodeLabel(component: ComponentMetadata): string {
    const id = component.id;
    const name = component.name;
    const atomicLevel = component.moduleType;
    const statusIndicator = component.status === 'planned' ? ' [PLANNED]' : '';
    const deltaIndicator = this.getDeltaIndicator(component);

    return `"${id}<br/>${name}<br/><i>${atomicLevel}${statusIndicator}${deltaIndicator}</i>"`;
  }

  /**
   * Gets delta indicator symbol for component changes.
   */
  private getDeltaIndicator(component: ComponentMetadata): string {
    if (component.deltaType === 'addition') {
      return ' ●';
    } else if (component.deltaType === 'modification') {
      return ' ◆';
    }
    return '';
  }

  /**
   * Maps atomic module types to CSS class names for styling.
   */
  private getAtomicLevelClass(atomicLevel: AtomicModuleType, status?: string): string {
    const baseClass = (() => {
      switch (atomicLevel) {
        case 'Atom':
          return 'atom';
        case 'Molecule':
          return 'molecule';
        case 'Organism':
          return 'organism';
        case 'Template':
          return 'template';
        case 'Page':
          return 'page';
        default:
          return 'atom'; // Default fallback
      }
    })();

    // Add planned modifier for planned components
    return status === 'planned' ? `${baseClass}Planned` : baseClass;
  }

  /**
   * Sanitizes component IDs for use as Mermaid node identifiers.
   */
  private sanitizeId(id: string): string {
    // Replace spaces and special characters with underscores
    return id.replace(/[^a-zA-Z0-9]/g, '_');
  }

  /**
   * Adds composition relationships (uses) as solid lines.
   */
  private async addCompositionRelationships(components: ComponentMetadata[], lines: string[]): Promise<void> {
    const addedRelationships = new Set<string>();

    for (const component of components) {
      const uses = component.relationships?.uses || [];

      for (const usedComponentId of uses) {
        // Check if the used component exists in our component set
        const targetExists = components.some(c => c.id === usedComponentId);

        if (targetExists) {
          const sourceId = this.sanitizeId(component.id);
          const targetId = this.sanitizeId(usedComponentId);
          const relationshipKey = `${sourceId}->${targetId}`;

          if (!addedRelationships.has(relationshipKey)) {
            lines.push(`  ${sourceId} --> ${targetId}`);
            addedRelationships.add(relationshipKey);
          }
        } else {
          this.logger.debug(`Component '${component.id}' uses '${usedComponentId}' which is not in the component set`);
        }
      }
    }

    if (addedRelationships.size > 0) {
      lines.push('');
    }
  }

  /**
   * Adds navigation relationships (linksTo) as dashed lines.
   */
  private async addNavigationRelationships(components: ComponentMetadata[], lines: string[]): Promise<void> {
    const addedRelationships = new Set<string>();

    for (const component of components) {
      const linksTo = component.navigation?.linksTo || [];

      for (const linkedComponentId of linksTo) {
        // Check if the linked component exists in our component set
        const targetExists = components.some(c => c.id === linkedComponentId);

        if (targetExists) {
          const sourceId = this.sanitizeId(component.id);
          const targetId = this.sanitizeId(linkedComponentId);
          const relationshipKey = `${sourceId}-.${targetId}`;

          if (!addedRelationships.has(relationshipKey)) {
            lines.push(`  ${sourceId} -.-> ${targetId}`);
            addedRelationships.add(relationshipKey);
          }
        } else {
          this.logger.debug(`Component '${component.id}' links to '${linkedComponentId}' which is not in the component set`);
        }
      }
    }

    if (addedRelationships.size > 0) {
      lines.push('');
    }
  }

  /**
   * Adds legend explaining visual conventions for current vs planned components.
   */
  private addLegend(lines: string[], components: ComponentMetadata[]): void {
    const hasPlanned = components.some(c => c.status === 'planned');
    const hasAdditions = components.some(c => c.deltaType === 'addition');
    const hasModifications = components.some(c => c.deltaType === 'modification');

    if (hasPlanned || hasAdditions || hasModifications) {
      lines.push('');
      lines.push('  subgraph Legend[" "]');
      lines.push('    LegendCurrent["Current Component"]:::atom');
      if (hasPlanned) {
        lines.push('    LegendPlanned["Planned Component"]:::atomPlanned');
      }
      if (hasAdditions) {
        lines.push('    LegendAddition["● New Addition"]:::atomPlanned');
      }
      if (hasModifications) {
        lines.push('    LegendModification["◆ Modification"]:::atom');
      }
      lines.push('    LegendCurrent --> LegendRelation["Uses"]');
      lines.push('    LegendCurrent -.-> LegendNavigation["Navigation"]');
      lines.push('  end');
    }
  }

  /**
   * Adds CSS styling definitions for atomic levels.
   * Uses consistent color scheme matching project patterns.
   * Only adds planned styles if components with planned status exist.
   */
  private addAtomicLevelStyling(lines: string[], components: ComponentMetadata[]): void {
    lines.push('');
    // Current component styles (solid)
    lines.push('  classDef atom fill:#e1f5fe,stroke:#01579b,stroke-width:2px');
    lines.push('  classDef molecule fill:#e8f5e9,stroke:#1b5e20,stroke-width:2px');
    lines.push('  classDef organism fill:#fff3e0,stroke:#e65100,stroke-width:2px');
    lines.push('  classDef template fill:#f3e5f5,stroke:#4a148c,stroke-width:2px');
    lines.push('  classDef page fill:#fce4ec,stroke:#880e4f,stroke-width:2px');

    // Only add planned component styles if planned components exist
    const hasPlannedComponents = components.some(c => c.status === 'planned');
    if (hasPlannedComponents) {
      // Planned component styles (dashed with lighter fill)
      lines.push('  classDef atomPlanned fill:#e1f5fe,stroke:#01579b,stroke-width:2px,stroke-dasharray: 5 5');
      lines.push('  classDef moleculePlanned fill:#e8f5e9,stroke:#1b5e20,stroke-width:2px,stroke-dasharray: 5 5');
      lines.push('  classDef organismPlanned fill:#fff3e0,stroke:#e65100,stroke-width:2px,stroke-dasharray: 5 5');
      lines.push('  classDef templatePlanned fill:#f3e5f5,stroke:#4a148c,stroke-width:2px,stroke-dasharray: 5 5');
      lines.push('  classDef pagePlanned fill:#fce4ec,stroke:#880e4f,stroke-width:2px,stroke-dasharray: 5 5');
    }
  }
}