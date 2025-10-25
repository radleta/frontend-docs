import { ModuleInfo } from '@discovery/moduleTypes';
import { DependencyGraph } from '@discovery/dependencies';
import { CurrentModuleMetadata, PlannedAdditionMetadata } from '@metadata/schemas';
import { getLogger } from '@utils/logger';

export interface MermaidGeneratorOptions {
  includePlanned: boolean;
  includeOrphaned: boolean;
  groupByDomain: boolean;
  showRelationships: boolean;
}

export interface MermaidDiagram {
  title: string;
  content: string;
  type: 'flowchart' | 'graph' | 'classDiagram';
}

export class MermaidGenerator {
  private logger = getLogger();

  generateModuleRelationshipDiagram(
    modules: ModuleInfo[],
    metadata: Map<string, CurrentModuleMetadata>,
    options: MermaidGeneratorOptions
  ): MermaidDiagram {
    this.logger.info('Generating module relationship diagram');

    const lines: string[] = [];
    lines.push('```mermaid');
    lines.push('graph TB');
    lines.push('');

    // Group modules by domain if requested
    if (options.groupByDomain) {
      const modulesByDomain = this.groupModulesByDomain(modules, metadata);

      for (const [domain, domainModules] of modulesByDomain) {
        lines.push(`  subgraph ${this.sanitizeId(domain)}["${domain}"]`);

        for (const module of domainModules) {
          const meta = metadata.get(module.name);
          const nodeClass = this.getNodeClass(module.moduleType);
          const label = this.createNodeLabel(module, meta);
          lines.push(`    ${this.sanitizeId(module.name)}[${label}]::${nodeClass}`);
        }

        lines.push('  end');
        lines.push('');
      }
    } else {
      // Add all nodes without grouping
      for (const module of modules) {
        const meta = metadata.get(module.name);
        const nodeClass = this.getNodeClass(module.moduleType);
        const label = this.createNodeLabel(module, meta);
        lines.push(`  ${this.sanitizeId(module.name)}[${label}]::${nodeClass}`);
      }
      lines.push('');
    }

    // Add relationships if requested
    if (options.showRelationships) {
      this.addRelationships(modules, metadata, lines);
    }

    // Add styling
    lines.push('');
    lines.push('  classDef page fill:#e1f5fe,stroke:#01579b,stroke-width:2px');
    lines.push('  classDef template fill:#fce4ec,stroke:#880e4f,stroke-width:2px');
    lines.push('  classDef organism fill:#e8f5e9,stroke:#1b5e20,stroke-width:2px');
    lines.push('  classDef molecule fill:#fff3e0,stroke:#e65100,stroke-width:2px');
    lines.push('  classDef atom fill:#f3e5f5,stroke:#4a148c,stroke-width:2px');
    lines.push('```');

    return {
      title: 'Module Relationships',
      content: lines.join('\n'),
      type: 'graph',
    };
  }

  generateNavigationFlowDiagram(
    modules: ModuleInfo[],
    metadata: Map<string, CurrentModuleMetadata>
  ): MermaidDiagram {
    this.logger.info('Generating navigation flow diagram');

    const lines: string[] = [];
    lines.push('```mermaid');
    lines.push('flowchart TD');
    lines.push('');

    // Find all pages and their navigation
    const pages = modules.filter(m => m.moduleType === 'Page');
    const pageMetadata = new Map<string, CurrentModuleMetadata>();

    for (const page of pages) {
      const meta = metadata.get(page.name);
      if (meta) {
        pageMetadata.set(page.name, meta);
      }
    }

    // Add page nodes
    for (const [name, meta] of pageMetadata) {
      const label = meta.purpose || name;
      lines.push(`  ${this.sanitizeId(name)}["${label}"]`);
    }
    lines.push('');

    // Add navigation flows
    for (const [name, meta] of pageMetadata) {
      if (meta.navigation?.linksTo) {
        for (const linkedPageId of meta.navigation.linksTo) {
          const arrow = '-->';
          lines.push(`  ${this.sanitizeId(name)} ${arrow} ${this.sanitizeId(linkedPageId)}`);
        }
      }
    }

    lines.push('```');

    return {
      title: 'Navigation Flows',
      content: lines.join('\n'),
      type: 'flowchart',
    };
  }

  generatePageHierarchyDiagram(
    modules: ModuleInfo[],
    _metadata: Map<string, CurrentModuleMetadata>
  ): MermaidDiagram {
    this.logger.info('Generating page hierarchy diagram');

    const lines: string[] = [];
    lines.push('```mermaid');
    lines.push('graph TD');
    lines.push('');

    // Find all pages and templates
    const pages = modules.filter(m => m.moduleType === 'Page');
    const templates = modules.filter(m => m.moduleType === 'Template');

    // Build hierarchy
    const rootPages: ModuleInfo[] = [];

    // For now, just add all pages as root pages since the old route structure doesn't exist
    for (const page of pages) {
      rootPages.push(page);
    }

    // Add root node
    lines.push('  Root["/"]');

    // Add root pages
    for (const page of rootPages) {
      lines.push(`  Root --> ${this.sanitizeId(page.name)}["${page.name}"]`);
    }

    // Add templates and their relationships
    for (const template of templates) {
      lines.push(`  ${this.sanitizeId(template.name)}["${template.name} (Template)"]`);
    }

    lines.push('```');

    return {
      title: 'Page Hierarchy',
      content: lines.join('\n'),
      type: 'graph',
    };
  }

  generateDependencyGraphDiagram(
    graph: DependencyGraph,
    _options: { showComplexity?: boolean } = {}
  ): MermaidDiagram {
    this.logger.info('Generating dependency graph diagram');

    const lines: string[] = [];
    lines.push('```mermaid');
    lines.push('graph LR');
    lines.push('');

    // Add nodes
    for (const [moduleName, module] of graph.modules) {
      const nodeClass = this.getNodeClass(module.moduleType);
      lines.push(`  ${this.sanitizeId(moduleName)}["${moduleName}"]::${nodeClass}`);
    }
    lines.push('');

    // Add dependencies
    for (const [moduleName, dependencies] of graph.dependencies) {
      for (const dep of dependencies) {
        lines.push(`  ${this.sanitizeId(moduleName)} --> ${this.sanitizeId(dep)}`);
      }
    }

    // Add styling
    lines.push('');
    lines.push('  classDef page fill:#e1f5fe,stroke:#01579b,stroke-width:2px');
    lines.push('  classDef template fill:#fce4ec,stroke:#880e4f,stroke-width:2px');
    lines.push('  classDef organism fill:#e8f5e9,stroke:#1b5e20,stroke-width:2px');
    lines.push('  classDef molecule fill:#fff3e0,stroke:#e65100,stroke-width:2px');
    lines.push('  classDef atom fill:#f3e5f5,stroke:#4a148c,stroke-width:2px');
    lines.push('```');

    return {
      title: 'Module Dependencies',
      content: lines.join('\n'),
      type: 'graph',
    };
  }

  private groupModulesByDomain(
    modules: ModuleInfo[],
    metadata: Map<string, CurrentModuleMetadata>
  ): Map<string, ModuleInfo[]> {
    const grouped = new Map<string, ModuleInfo[]>();

    for (const module of modules) {
      const meta = metadata.get(module.name);
      const domain = meta?.domain || 'Unknown';

      const domainModules = grouped.get(domain) || [];
      domainModules.push(module);
      grouped.set(domain, domainModules);
    }

    return grouped;
  }

  private createNodeLabel(module: ModuleInfo, metadata?: CurrentModuleMetadata): string {
    if (metadata?.purpose) {
      // Truncate long purposes
      const purpose = metadata.purpose.length > 50
        ? metadata.purpose.substring(0, 47) + '...'
        : metadata.purpose;
      return `"${module.name}<br/><i>${purpose}</i>"`;
    }
    return `"${module.name}"`;
  }

  private addRelationships(
    modules: ModuleInfo[],
    metadata: Map<string, CurrentModuleMetadata>,
    lines: string[]
  ): void {
    const addedRelationships = new Set<string>();

    for (const module of modules) {
      const meta = metadata.get(module.name);

      if (meta?.relationships?.uses) {
        for (const componentId of meta.relationships.uses) {
          const relationshipKey = `${module.name}->${componentId}`;
          if (!addedRelationships.has(relationshipKey)) {
            lines.push(`  ${this.sanitizeId(module.name)} --> ${this.sanitizeId(componentId)}`);
            addedRelationships.add(relationshipKey);
          }
        }
      }
    }
  }

  private sanitizeId(id: string): string {
    // Replace spaces and special characters with underscores
    return id.replace(/[^a-zA-Z0-9]/g, '_');
  }

  private getNodeClass(moduleType: string): string {
    switch (moduleType) {
      case 'Page':
        return 'page';
      case 'Template':
        return 'template';
      case 'Organism':
        return 'organism';
      case 'Molecule':
        return 'molecule';
      case 'Atom':
        return 'atom';
      default:
        return 'molecule';
    }
  }

  generatePlannedChangesDiagram(
    currentModules: ModuleInfo[],
    currentMetadata: Map<string, CurrentModuleMetadata>,
    plannedAdditions: Map<string, PlannedAdditionMetadata>
  ): MermaidDiagram {
    this.logger.info('Generating planned changes diagram');

    const lines: string[] = [];
    lines.push('```mermaid');
    lines.push('graph TB');
    lines.push('');

    // Add current modules
    lines.push('  subgraph Current["Current Architecture"]');
    for (const module of currentModules) {
      const nodeClass = this.getNodeClass(module.moduleType);
      lines.push(`    ${this.sanitizeId(module.name)}["${module.name}"]::${nodeClass}`);
    }
    lines.push('  end');
    lines.push('');

    // Add planned additions
    if (plannedAdditions.size > 0) {
      lines.push('  subgraph Planned["Planned Additions"]');
      for (const [name, addition] of plannedAdditions) {
        const nodeClass = this.getNodeClass(addition.moduleType);
        lines.push(`    ${this.sanitizeId(name)}["${name}<br/><i>${addition.purpose}</i>"]::${nodeClass}::planned`);
      }
      lines.push('  end');
      lines.push('');

      // Show dependencies from planned to current
      for (const [name, addition] of plannedAdditions) {
        if (addition.dependencies) {
          for (const dep of addition.dependencies) {
            lines.push(`  ${this.sanitizeId(name)} -.-> ${this.sanitizeId(dep)}`);
          }
        }
      }
    }

    // Add styling
    lines.push('');
    lines.push('  classDef page fill:#e1f5fe,stroke:#01579b,stroke-width:2px');
    lines.push('  classDef template fill:#fce4ec,stroke:#880e4f,stroke-width:2px');
    lines.push('  classDef organism fill:#e8f5e9,stroke:#1b5e20,stroke-width:2px');
    lines.push('  classDef molecule fill:#fff3e0,stroke:#e65100,stroke-width:2px');
    lines.push('  classDef atom fill:#f3e5f5,stroke:#4a148c,stroke-width:2px');
    lines.push('  classDef planned stroke:#ff5722,stroke-width:3px,stroke-dasharray: 5 5');
    lines.push('```');

    return {
      title: 'Planned Changes',
      content: lines.join('\n'),
      type: 'graph',
    };
  }
}