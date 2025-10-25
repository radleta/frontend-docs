import { ComponentMetadata } from '../types/atomic.js';
import { RelationshipResolver } from '../relationships/RelationshipResolver.js';
import { getLogger, Logger } from '../utils/logger.js';
import type {
  NavigationEnablerInfo,
  NavigationChainDiscoveryOptions
} from '../types/navigation.js';

export interface MermaidDiagram {
  title: string;
  content: string;
  type: 'flowchart' | 'graph' | 'classDiagram';
}

/**
 * Generates Mermaid navigation flow diagrams showing page-to-page navigation
 * with annotations indicating which UI components enable each transition.
 */
export class NavigationGenerator {
  private readonly relationshipResolver: RelationshipResolver;
  private readonly logger: Logger;

  constructor(metadataBaseDir: string = 'src-metadata', logger?: Logger) {
    this.relationshipResolver = new RelationshipResolver(metadataBaseDir, logger);
    this.logger = logger || getLogger();
  }

  /**
   * Generates a navigation flow diagram showing page-to-page navigation paths
   * with annotations indicating which UI components enable each transition.
   *
   * @param components Array of component metadata to analyze for navigation
   * @returns MermaidDiagram with navigation flow visualization
   */
  async generateNavigationFlow(components: ComponentMetadata[]): Promise<MermaidDiagram> {
    this.logger.info('Generating navigation flow diagram');

    // Filter to only Page components
    const pageComponents = components.filter(c => c.moduleType === 'Page');
    this.logger.debug(`Filtered to ${pageComponents.length} Page components from ${components.length} total components`);

    const lines: string[] = [];
    lines.push('```mermaid');
    lines.push('flowchart TB');
    lines.push('');

    // Add page nodes
    for (const page of pageComponents) {
      const nodeId = this.sanitizeId(page.id);
      const label = this.createPageLabel(page);
      const pageClass = page.status === 'planned' ? 'pagePlanned' : 'page';
      lines.push(`  ${nodeId}[${label}]:::${pageClass}`);
    }
    lines.push('');

    // Add navigation relationships with component annotations
    await this.addNavigationRelationships(pageComponents, lines);

    // Add CSS styling for pages
    this.addPageStyling(lines, pageComponents);

    // Add legend explaining visual conventions
    this.addLegend(lines, pageComponents);

    lines.push('```');

    return {
      title: 'Page Navigation Flow',
      content: lines.join('\n'),
      type: 'flowchart',
    };
  }

  /**
   * Creates a formatted page label with page info.
   * Format: id<br/>name<br/><i>Page</i> [status] [delta]
   */
  private createPageLabel(page: ComponentMetadata): string {
    const id = page.id;
    const name = page.name;
    const statusIndicator = page.status === 'planned' ? ' [PLANNED]' : '';
    const deltaIndicator = this.getDeltaIndicator(page);

    return `"${id}<br/>${name}<br/><i>Page${statusIndicator}${deltaIndicator}</i>"`;
  }

  /**
   * Sanitizes component IDs for use as Mermaid node identifiers.
   */
  private sanitizeId(id: string): string {
    // Replace spaces and special characters with underscores
    return id.replace(/[^a-zA-Z0-9]/g, '_');
  }

  /**
   * Adds navigation relationships as arrows with component annotations.
   */
  private async addNavigationRelationships(pageComponents: ComponentMetadata[], lines: string[]): Promise<void> {
    const addedRelationships = new Set<string>();

    for (const page of pageComponents) {
      const linksTo = page.navigation?.linksTo || [];

      for (const linkedPageId of linksTo) {
        // Check if the linked page exists in our page set
        const targetExists = pageComponents.some(p => p.id === linkedPageId);

        if (targetExists) {
          const sourceId = this.sanitizeId(page.id);
          const targetId = this.sanitizeId(linkedPageId);
          const relationshipKey = `${sourceId}->${targetId}`;

          if (!addedRelationships.has(relationshipKey)) {
            // Find enabling components for this navigation using chain discovery
            const enablingComponents = await this.findEnablingComponents(page.id, linkedPageId);
            const annotation = this.createNavigationAnnotationFromEnablers(enablingComponents);

            // Determine if this is planned navigation (either source or target is planned)
            const isPlannedNavigation = this.isPlannedNavigation(page, pageComponents.find(p => p.id === linkedPageId)!);

            // Determine arrow style based on navigation type
            const arrowStyle = this.determineArrowStyle(isPlannedNavigation, enablingComponents);

            if (annotation) {
              lines.push(`  ${sourceId} ${arrowStyle}|${annotation}| ${targetId}`);
            } else {
              lines.push(`  ${sourceId} ${arrowStyle} ${targetId}`);
            }
            addedRelationships.add(relationshipKey);
          }
        } else {
          this.logger.debug(`Page '${page.id}' links to '${linkedPageId}' which is not in the page set`);
        }
      }
    }

    if (addedRelationships.size > 0) {
      lines.push('');
    }
  }

  /**
   * Finds UI components that enable navigation from source page to target page.
   * Uses NavigationChainBuilder to discover multi-level navigation paths.
   */
  private async findEnablingComponents(
    sourcePageId: string,
    targetPageId: string,
    options?: NavigationChainDiscoveryOptions
  ): Promise<NavigationEnablerInfo[]> {
    try {
      // Use the new navigation chain discovery to find enablers
      const enablers = await this.relationshipResolver.findNavigationEnablers(
        sourcePageId,
        targetPageId,
        options
      );

      this.logger.debug(
        `Found ${enablers.length} navigation enablers from '${sourcePageId}' to '${targetPageId}': ` +
        `[${enablers.map(e => `${e.component.id}(${e.enablerType})`).join(', ')}]`
      );

      return enablers;
    } catch (error) {
      this.logger.warn(
        `Failed to find enabling components for navigation ${sourcePageId} -> ${targetPageId}: ` +
        `${error instanceof Error ? error.message : 'Unknown error'}`
      );
      // Fallback to simple approach if chain discovery fails
      return await this.findEnablingComponentsFallback(sourcePageId, targetPageId);
    }
  }

  /**
   * Fallback method using the original simple approach for finding enabling components.
   * Used when chain discovery fails.
   */
  private async findEnablingComponentsFallback(
    sourcePageId: string,
    targetPageId: string
  ): Promise<NavigationEnablerInfo[]> {
    try {
      // Find all components that link to the target page (original approach)
      const allLinkedFrom = await this.relationshipResolver.resolveLinkedFrom(targetPageId);

      // Convert to NavigationEnablerInfo format for consistency
      const componentMap = await this.relationshipResolver.buildComponentMap();
      const enablers: NavigationEnablerInfo[] = [];

      for (const componentId of allLinkedFrom) {
        const component = componentMap.get(componentId);
        if (component) {
          enablers.push({
            component,
            enablerType: 'direct',
            chainDepth: 1,
            visualStyle: 'solid'
          });
        }
      }

      this.logger.debug(`Fallback found ${enablers.length} direct enablers for navigation to '${targetPageId}'`);
      return enablers;
    } catch (error) {
      this.logger.warn(`Fallback navigation discovery also failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
      return [];
    }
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
   * Determines if navigation flow involves planned components.
   * Returns true if either source or target page is planned.
   */
  private isPlannedNavigation(sourcePage: ComponentMetadata, targetPage: ComponentMetadata): boolean {
    return sourcePage.status === 'planned' || targetPage.status === 'planned';
  }

  /**
   * Creates annotation text for navigation edges showing enabling components.
   * Legacy method for backward compatibility.
   */
  private createNavigationAnnotation(enablingComponents: string[]): string {
    if (enablingComponents.length === 0) {
      return '';
    }

    // Limit to first 2 components to avoid overly long annotations
    const displayComponents = enablingComponents.slice(0, 2);
    let annotation = displayComponents.join(', ');

    if (enablingComponents.length > 2) {
      annotation += `, +${enablingComponents.length - 2} more`;
    }

    return annotation;
  }

  /**
   * Creates annotation text from NavigationEnablerInfo objects.
   * Shows component names with their enablement type.
   */
  private createNavigationAnnotationFromEnablers(enablers: NavigationEnablerInfo[]): string {
    if (enablers.length === 0) {
      return '';
    }

    // Group enablers by type for clearer annotation
    const directEnablers = enablers.filter(e => e.enablerType === 'direct');
    const indirectEnablers = enablers.filter(e => e.enablerType === 'indirect');

    const annotationParts: string[] = [];

    // Add direct enablers first
    if (directEnablers.length > 0) {
      const directNames = directEnablers.slice(0, 2).map(e => e.component.id);
      let directAnnotation = directNames.join(', ');
      if (directEnablers.length > 2) {
        directAnnotation += `, +${directEnablers.length - 2} more`;
      }
      annotationParts.push(directAnnotation);
    }

    // Add indirect enablers with visual indicator
    if (indirectEnablers.length > 0) {
      const indirectNames = indirectEnablers.slice(0, 2).map(e => `${e.component.id}*`);
      let indirectAnnotation = indirectNames.join(', ');
      if (indirectEnablers.length > 2) {
        indirectAnnotation += `, +${indirectEnablers.length - 2} more*`;
      }
      annotationParts.push(indirectAnnotation);
    }

    return annotationParts.join('; ');
  }

  /**
   * Determines the appropriate arrow style based on navigation type and enablers.
   */
  private determineArrowStyle(
    isPlannedNavigation: boolean,
    enablers: NavigationEnablerInfo[]
  ): string {
    // If planned navigation, use dotted style
    if (isPlannedNavigation) {
      return '-.->';
    }

    // If any indirect enablers exist, use dashed style
    if (enablers.some(e => e.enablerType === 'indirect')) {
      return '-.->'; // Dashed arrow for indirect navigation
    }

    // Default to solid style for direct navigation
    return '-->'; // Solid arrow for direct navigation
  }

  /**
   * Adds legend explaining visual conventions for current vs planned pages.
   */
  private addLegend(lines: string[], pageComponents: ComponentMetadata[]): void {
    const hasPlanned = pageComponents.some(c => c.status === 'planned');
    const hasAdditions = pageComponents.some(c => c.deltaType === 'addition');
    const hasModifications = pageComponents.some(c => c.deltaType === 'modification');

    if (hasPlanned || hasAdditions || hasModifications) {
      lines.push('');
      lines.push('  subgraph Legend[" "]');
      lines.push('    LegendCurrent["Current Page"]:::page');
      if (hasPlanned) {
        lines.push('    LegendPlanned["Planned Page"]:::pagePlanned');
      }
      if (hasAdditions) {
        lines.push('    LegendAddition["● New Addition"]:::pagePlanned');
      }
      if (hasModifications) {
        lines.push('    LegendModification["◆ Modification"]:::page');
      }
      lines.push('    LegendCurrent --> LegendConnected["Navigation"]');
      lines.push('    LegendCurrent -.-> LegendPlannedNav["Planned Navigation"]');
      lines.push('  end');
    }
  }

  /**
   * Adds CSS styling definitions for page nodes.
   * Only adds planned styles if pages with planned status exist.
   */
  private addPageStyling(lines: string[], pageComponents: ComponentMetadata[]): void {
    lines.push('');
    // Current page style (solid)
    lines.push('  classDef page fill:#fce4ec,stroke:#880e4f,stroke-width:2px');

    // Only add planned page style if planned pages exist
    const hasPlannedPages = pageComponents.some(c => c.status === 'planned');
    if (hasPlannedPages) {
      // Planned page style (dashed)
      lines.push('  classDef pagePlanned fill:#fce4ec,stroke:#880e4f,stroke-width:2px,stroke-dasharray: 5 5');
    }
  }
}