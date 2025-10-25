import { ModuleInfo } from '@discovery/moduleTypes';
import { DependencyGraph, CircularDependency } from '@discovery/dependencies';
import { CurrentModuleMetadata, PlannedAdditionMetadata, PlannedModificationMetadata } from '@metadata/schemas';
import { MermaidDiagram } from './mermaidGenerator';
import { getLogger } from '@utils/logger';

export interface MarkdownGeneratorOptions {
  includePlanned: boolean;
  includeStatistics: boolean;
  includeModuleInventory: boolean;
  includeDiagrams: boolean;
  includeTableOfContents: boolean;
}

export interface DocumentSection {
  title: string;
  content: string;
  level: number;
}

export class MarkdownGenerator {
  private logger = getLogger();

  generateCompleteDocument(
    modules: ModuleInfo[],
    metadata: Map<string, CurrentModuleMetadata>,
    plannedAdditions: Map<string, PlannedAdditionMetadata>,
    plannedModifications: Map<string, PlannedModificationMetadata>,
    dependencyGraph: DependencyGraph,
    circularDependencies: CircularDependency[],
    diagrams: MermaidDiagram[],
    options: MarkdownGeneratorOptions
  ): string {
    this.logger.info('Generating complete markdown documentation');

    const sections: DocumentSection[] = [];

    // Title and overview
    sections.push({
      title: '# Frontend Conceptual Map',
      content: this.generateOverview(modules, metadata, options),
      level: 1,
    });

    // Table of contents
    if (options.includeTableOfContents) {
      sections.push({
        title: '## Table of Contents',
        content: this.generateTableOfContents(modules, metadata, options),
        level: 2,
      });
    }

    // Statistics
    if (options.includeStatistics) {
      sections.push({
        title: '## Project Statistics',
        content: this.generateStatistics(modules, metadata, plannedAdditions, dependencyGraph),
        level: 2,
      });
    }

    // Diagrams
    if (options.includeDiagrams && diagrams.length > 0) {
      for (const diagram of diagrams) {
        sections.push({
          title: `## ${diagram.title}`,
          content: diagram.content,
          level: 2,
        });
      }
    }

    // Module inventory
    if (options.includeModuleInventory) {
      sections.push({
        title: '## Module Inventory',
        content: this.generateModuleInventory(modules, metadata),
        level: 2,
      });
    }

    // Domain breakdown
    sections.push({
      title: '## Domain Breakdown',
      content: this.generateDomainBreakdown(modules, metadata),
      level: 2,
    });

    // Planned changes
    if (options.includePlanned && (plannedAdditions.size > 0 || plannedModifications.size > 0)) {
      sections.push({
        title: '## Planned Changes',
        content: this.generatePlannedChanges(plannedAdditions, plannedModifications),
        level: 2,
      });
    }

    // Dependency analysis
    sections.push({
      title: '## Dependency Analysis',
      content: this.generateDependencyAnalysis(dependencyGraph, circularDependencies),
      level: 2,
    });

    // Recommendations
    sections.push({
      title: '## Recommendations',
      content: this.generateRecommendations(modules, metadata, circularDependencies),
      level: 2,
    });

    // Generation metadata
    sections.push({
      title: '## Generation Metadata',
      content: this.generateMetadata(),
      level: 2,
    });

    return sections.map(section => section.content).join('\n\n');
  }

  private generateOverview(
    modules: ModuleInfo[],
    metadata: Map<string, CurrentModuleMetadata>,
    _options: MarkdownGeneratorOptions
  ): string {
    const totalModules = modules.length;
    const moduleTypes = modules.reduce((acc, module) => {
      acc[module.moduleType] = (acc[module.moduleType] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const domains = new Set<string>();
    for (const module of modules) {
      const meta = metadata.get(module.name);
      if (meta?.domain) {
        domains.add(meta.domain);
      }
    }

    const lines = [
      '# Frontend Conceptual Map',
      '',
      'This document provides a high-level overview of the frontend application architecture,',
      'showing the relationships between modules, their purposes, and how they work together.',
      '',
      '## Quick Overview',
      '',
      `- **Total Modules**: ${totalModules}`,
      `- **Domains**: ${domains.size}`,
      `- **Pages**: ${moduleTypes.Page || 0}`,
      `- **Components**: ${moduleTypes.Component || 0}`,
      `- **Hooks**: ${moduleTypes.Hook || 0}`,
      `- **Services**: ${moduleTypes.Service || 0}`,
      `- **Layouts**: ${moduleTypes.Layout || 0}`,
    ];

    return lines.join('\n');
  }

  private generateTableOfContents(
    modules: ModuleInfo[],
    metadata: Map<string, CurrentModuleMetadata>,
    options: MarkdownGeneratorOptions
  ): string {
    const lines = [
      '## Table of Contents',
      '',
      '- [Project Statistics](#project-statistics)',
    ];

    if (options.includeDiagrams) {
      lines.push(
        '- [Module Relationships](#module-relationships)',
        '- [Navigation Flows](#navigation-flows)',
        '- [Page Hierarchy](#page-hierarchy)',
        '- [Module Dependencies](#module-dependencies)'
      );
    }

    if (options.includeModuleInventory) {
      lines.push('- [Module Inventory](#module-inventory)');
    }

    lines.push('- [Domain Breakdown](#domain-breakdown)');

    if (options.includePlanned) {
      lines.push('- [Planned Changes](#planned-changes)');
    }

    lines.push(
      '- [Dependency Analysis](#dependency-analysis)',
      '- [Recommendations](#recommendations)',
      '- [Generation Metadata](#generation-metadata)'
    );

    return lines.join('\n');
  }

  private generateStatistics(
    modules: ModuleInfo[],
    metadata: Map<string, CurrentModuleMetadata>,
    plannedAdditions: Map<string, PlannedAdditionMetadata>,
    dependencyGraph: DependencyGraph
  ): string {
    const moduleTypes = modules.reduce((acc, module) => {
      acc[module.moduleType] = (acc[module.moduleType] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const documentsWithMetadata = modules.filter(m => metadata.has(m.name)).length;
    const documentationCoverage = Math.round((documentsWithMetadata / modules.length) * 100);

    const avgDependencies = Array.from(dependencyGraph.dependencies.values())
      .reduce((sum, deps) => sum + deps.length, 0) / dependencyGraph.dependencies.size;

    const lines = [
      '## Project Statistics',
      '',
      '### Module Distribution',
      '',
      '| Type | Count | Percentage |',
      '|------|-------|------------|',
    ];

    for (const [type, count] of Object.entries(moduleTypes)) {
      const percentage = Math.round((count / modules.length) * 100);
      lines.push(`| ${type} | ${count} | ${percentage}% |`);
    }

    lines.push(
      '',
      '### Documentation Coverage',
      '',
      `- **Modules with metadata**: ${documentsWithMetadata}/${modules.length} (${documentationCoverage}%)`,
      `- **Planned additions**: ${plannedAdditions.size}`,
      '',
      '### Complexity Metrics',
      '',
      `- **Average dependencies per module**: ${avgDependencies.toFixed(1)}`,
      `- **Total dependency relationships**: ${Array.from(dependencyGraph.dependencies.values()).reduce((sum, deps) => sum + deps.length, 0)}`,
    );

    return lines.join('\n');
  }

  private generateModuleInventory(
    modules: ModuleInfo[],
    metadata: Map<string, CurrentModuleMetadata>
  ): string {
    const lines = [
      '## Module Inventory',
      '',
      'Complete list of all discovered modules with their types and purposes.',
      '',
      '| Module | Type | Domain | Purpose | File Path |',
      '|--------|------|--------|---------|-----------|',
    ];

    // Sort modules by type, then by name
    const sortedModules = modules.sort((a, b) => {
      if (a.moduleType !== b.moduleType) {
        return a.moduleType.localeCompare(b.moduleType);
      }
      return a.name.localeCompare(b.name);
    });

    for (const module of sortedModules) {
      const meta = metadata.get(module.name);
      const domain = meta?.domain || 'Unknown';
      const purpose = meta?.purpose || '*No description*';
      const truncatedPurpose = purpose.length > 80 ? purpose.substring(0, 77) + '...' : purpose;

      lines.push(`| ${module.name} | ${module.moduleType} | ${domain} | ${truncatedPurpose} | \`${module.filePath}\` |`);
    }

    return lines.join('\n');
  }

  private generateDomainBreakdown(
    modules: ModuleInfo[],
    metadata: Map<string, CurrentModuleMetadata>
  ): string {
    const lines = [
      '## Domain Breakdown',
      '',
      'Modules organized by their business domains.',
      '',
    ];

    // Group modules by domain
    const modulesByDomain = new Map<string, ModuleInfo[]>();

    for (const module of modules) {
      const meta = metadata.get(module.name);
      const domain = meta?.domain || 'Unknown';

      const domainModules = modulesByDomain.get(domain) || [];
      domainModules.push(module);
      modulesByDomain.set(domain, domainModules);
    }

    // Sort domains alphabetically
    const sortedDomains = Array.from(modulesByDomain.keys()).sort();

    for (const domain of sortedDomains) {
      const domainModules = modulesByDomain.get(domain)!;
      lines.push(`### ${domain}`);
      lines.push('');

      // Group by module type within domain
      const modulesByType = domainModules.reduce((acc, module) => {
        const type = module.moduleType;
        acc[type] = acc[type] || [];
        acc[type].push(module);
        return acc;
      }, {} as Record<string, ModuleInfo[]>);

      for (const [type, typeModules] of Object.entries(modulesByType)) {
        if (typeModules.length > 0) {
          lines.push(`**${type}s** (${typeModules.length}):`);
          for (const module of typeModules) {
            const meta = metadata.get(module.name);
            const purpose = meta?.purpose ? ` - ${meta.purpose}` : '';
            lines.push(`- \`${module.name}\`${purpose}`);
          }
          lines.push('');
        }
      }
    }

    return lines.join('\n');
  }

  private generatePlannedChanges(
    plannedAdditions: Map<string, PlannedAdditionMetadata>,
    plannedModifications: Map<string, PlannedModificationMetadata>
  ): string {
    const lines = [
      '## Planned Changes',
      '',
      'Future modifications and additions to the frontend architecture.',
      '',
    ];

    if (plannedAdditions.size > 0) {
      lines.push('### Planned Additions');
      lines.push('');
      lines.push('| Module | Type | Purpose | Target Milestone |');
      lines.push('|--------|------|---------|------------------|');

      for (const [name, addition] of plannedAdditions) {
        lines.push(`| ${name} | ${addition.moduleType} | ${addition.purpose} | ${addition.targetMilestone} |`);
      }
      lines.push('');
    }

    if (plannedModifications.size > 0) {
      lines.push('### Planned Modifications');
      lines.push('');

      for (const [_key, modification] of plannedModifications) {
        lines.push(`#### ${modification.targetModule}`);
        lines.push('');
        lines.push(`**Target Milestone**: ${modification.targetMilestone}`);
        lines.push('');
        lines.push(`**Rationale**: ${modification.rationale}`);
        lines.push('');

        if (modification.additions) {
          lines.push('**Additions**:');
          for (const [addKey, addValue] of Object.entries(modification.additions)) {
            lines.push(`- ${addKey}: ${JSON.stringify(addValue, null, 2)}`);
          }
          lines.push('');
        }

        if (modification.modifications) {
          lines.push('**Modifications**:');
          for (const [modKey, modValue] of Object.entries(modification.modifications)) {
            lines.push(`- ${modKey}: ${JSON.stringify(modValue, null, 2)}`);
          }
          lines.push('');
        }

        if (modification.removals) {
          lines.push('**Removals**:');
          for (const [remKey, remValue] of Object.entries(modification.removals)) {
            lines.push(`- ${remKey}: ${JSON.stringify(remValue, null, 2)}`);
          }
          lines.push('');
        }
      }
    }

    return lines.join('\n');
  }

  private generateDependencyAnalysis(
    dependencyGraph: DependencyGraph,
    circularDependencies: CircularDependency[]
  ): string {
    const lines = [
      '## Dependency Analysis',
      '',
      'Analysis of module dependencies and potential issues.',
      '',
    ];

    // Most connected modules
    const connectionCounts = new Map<string, number>();
    for (const [module, deps] of dependencyGraph.dependencies) {
      const dependents = dependencyGraph.dependents.get(module) || [];
      connectionCounts.set(module, deps.length + dependents.length);
    }

    const mostConnected = Array.from(connectionCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10);

    if (mostConnected.length > 0) {
      lines.push('### Most Connected Modules');
      lines.push('');
      lines.push('| Module | Total Connections | Dependencies | Dependents |');
      lines.push('|--------|-------------------|--------------|------------|');

      for (const [module, totalConnections] of mostConnected) {
        const deps = dependencyGraph.dependencies.get(module) || [];
        const dependents = dependencyGraph.dependents.get(module) || [];
        lines.push(`| ${module} | ${totalConnections} | ${deps.length} | ${dependents.length} |`);
      }
      lines.push('');
    }

    // Circular dependencies
    if (circularDependencies.length > 0) {
      lines.push('### Circular Dependencies');
      lines.push('');
      lines.push('⚠️ **Warning**: Circular dependencies detected. These should be reviewed and potentially refactored.');
      lines.push('');

      for (const cycle of circularDependencies) {
        const severity = cycle.severity === 'error' ? '🚨' : '⚠️';
        lines.push(`${severity} **${cycle.severity.toUpperCase()}**: ${cycle.cycle.join(' → ')}`);
      }
      lines.push('');
    }

    return lines.join('\n');
  }

  private generateRecommendations(
    modules: ModuleInfo[],
    metadata: Map<string, CurrentModuleMetadata>,
    circularDependencies: CircularDependency[]
  ): string {
    const lines = [
      '## Recommendations',
      '',
      'Suggested improvements based on the current architecture analysis.',
      '',
    ];

    const recommendations: string[] = [];

    // Documentation coverage
    const undocumentedModules = modules.filter(m => !metadata.has(m.name));
    if (undocumentedModules.length > 0) {
      recommendations.push(`📝 **Add metadata** for ${undocumentedModules.length} undocumented modules to improve architecture understanding.`);
    }

    // Circular dependencies
    if (circularDependencies.length > 0) {
      const errorCycles = circularDependencies.filter(c => c.severity === 'error').length;
      if (errorCycles > 0) {
        recommendations.push(`🔄 **Resolve ${errorCycles} circular dependencies** to improve maintainability and avoid potential runtime issues.`);
      }
    }

    // Domain organization
    const unknownDomainModules = modules.filter(m => {
      const meta = metadata.get(m.name);
      return !meta?.domain || meta.domain === 'Unknown';
    });

    if (unknownDomainModules.length > 0) {
      recommendations.push(`🏗️ **Organize ${unknownDomainModules.length} modules** into proper business domains for better code organization.`);
    }

    // Module complexity
    const largeDomains = new Map<string, number>();
    for (const module of modules) {
      const meta = metadata.get(module.name);
      const domain = meta?.domain || 'Unknown';
      largeDomains.set(domain, (largeDomains.get(domain) || 0) + 1);
    }

    const oversizedDomains = Array.from(largeDomains.entries()).filter(([, count]) => count > 20);
    if (oversizedDomains.length > 0) {
      recommendations.push(`📦 **Consider breaking down large domains** (${oversizedDomains.map(([name, count]) => `${name}: ${count} modules`).join(', ')}) into smaller, more focused domains.`);
    }

    if (recommendations.length === 0) {
      recommendations.push('✅ **Architecture looks good!** No major issues detected.');
    }

    lines.push(...recommendations.map(rec => `- ${rec}`));

    return lines.join('\n');
  }

  private generateMetadata(): string {
    const lines = [
      '## Generation Metadata',
      '',
      `**Generator**: Frontend Docs CLI v1.0.0`,
      `**Format**: Markdown with Mermaid diagrams`,
      '',
      '---',
      '',
      '*This document was automatically generated. Do not edit manually.*',
    ];

    return lines.join('\n');
  }
}