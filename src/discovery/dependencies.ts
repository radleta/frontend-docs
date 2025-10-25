import { ModuleInfo, ImportInfo } from './moduleTypes';
import { FileSystemUtils } from '@utils/fileSystem';
import { getLogger } from '@utils/logger';

export interface DependencyGraph {
  modules: Map<string, ModuleInfo>;
  dependencies: Map<string, string[]>; // module -> dependencies
  dependents: Map<string, string[]>; // module -> dependents
}

export interface CircularDependency {
  cycle: string[];
  severity: 'warning' | 'error';
}

export class DependencyAnalyzer {
  private logger = getLogger();

  analyzeModuleDependencies(module: ModuleInfo, srcDir: string): void {
    // Resolve import paths to actual module names
    for (const importInfo of module.imports) {
      const resolvedPath = this.resolveImportPath(importInfo.source, module.filePath, srcDir);
      if (resolvedPath) {
        importInfo.alias = resolvedPath;
      }
    }
  }

  buildDependencyGraph(modules: ModuleInfo[]): DependencyGraph {
    const moduleMap = new Map<string, ModuleInfo>();
    const dependencies = new Map<string, string[]>();
    const dependents = new Map<string, string[]>();

    // Build module map
    for (const module of modules) {
      moduleMap.set(module.name, module);
      dependencies.set(module.name, []);
      dependents.set(module.name, []);
    }

    // Build dependency relationships
    for (const module of modules) {
      const moduleDeps: string[] = [];

      for (const importInfo of module.imports) {
        const targetModule = this.findModuleByImport(importInfo, modules);
        if (targetModule && targetModule.name !== module.name) {
          moduleDeps.push(targetModule.name);

          // Add to dependents
          const targetDeps = dependents.get(targetModule.name) || [];
          if (!targetDeps.includes(module.name)) {
            targetDeps.push(module.name);
            dependents.set(targetModule.name, targetDeps);
          }
        }
      }

      dependencies.set(module.name, [...new Set(moduleDeps)]);
    }

    return {
      modules: moduleMap,
      dependencies,
      dependents,
    };
  }

  findCircularDependencies(graph: DependencyGraph): CircularDependency[] {
    const visited = new Set<string>();
    const recursionStack = new Set<string>();
    const cycles: CircularDependency[] = [];

    const dfs = (node: string, path: string[]): void => {
      if (recursionStack.has(node)) {
        // Found a cycle
        const cycleStart = path.indexOf(node);
        const cycle = [...path.slice(cycleStart), node];
        cycles.push({
          cycle,
          severity: this.determineCycleSeverity(cycle, graph),
        });
        return;
      }

      if (visited.has(node)) {
        return;
      }

      visited.add(node);
      recursionStack.add(node);

      const dependencies = graph.dependencies.get(node) || [];
      for (const dep of dependencies) {
        dfs(dep, [...path, node]);
      }

      recursionStack.delete(node);
    };

    for (const module of graph.modules.keys()) {
      if (!visited.has(module)) {
        dfs(module, []);
      }
    }

    return cycles;
  }

  private determineCycleSeverity(cycle: string[], graph: DependencyGraph): 'warning' | 'error' {
    // Type-only imports are generally warnings
    for (let i = 0; i < cycle.length - 1; i++) {
      const current = cycle[i];
      const next = cycle[i + 1];

      if (!current || !next) continue;

      const module = graph.modules.get(current);

      if (module) {
        const importToNext = module.imports.find(imp =>
          this.findModuleByImport(imp, Array.from(graph.modules.values()))?.name === next
        );

        if (importToNext && !importToNext.isTypeOnly) {
          return 'error'; // Runtime circular dependency
        }
      }
    }

    return 'warning'; // Type-only or mixed circular dependency
  }

  private resolveImportPath(importPath: string, currentFile: string, srcDir: string): string | null {
    try {
      // Handle relative imports
      if (importPath.startsWith('./') || importPath.startsWith('../')) {
        const currentDir = FileSystemUtils.getDirname(currentFile);
        const resolvedPath = FileSystemUtils.resolvePath(srcDir, currentDir, importPath);
        return FileSystemUtils.getRelativePath(srcDir, resolvedPath);
      }

      // Handle absolute imports from src
      if (importPath.startsWith('@') || importPath.startsWith('/')) {
        // Remove alias prefix and resolve
        const cleanPath = importPath.replace(/^@[^/]*\//, '');
        return cleanPath;
      }

      // External package imports - return as is
      if (!importPath.startsWith('.')) {
        return null; // External dependency
      }

      return null;
    } catch {
      return null;
    }
  }

  private findModuleByImport(importInfo: ImportInfo, modules: ModuleInfo[]): ModuleInfo | null {
    const importPath = importInfo.alias || importInfo.source;

    // Direct path match
    for (const module of modules) {
      if (module.filePath === importPath || module.filePath.startsWith(importPath)) {
        return module;
      }
    }

    // Match by exported names
    if (importInfo.imports.length > 0) {
      for (const module of modules) {
        const hasMatchingExports = importInfo.imports.some(imp =>
          module.exports.includes(imp)
        );
        if (hasMatchingExports) {
          return module;
        }
      }
    }

    return null;
  }

  getModuleDependencies(moduleName: string, graph: DependencyGraph): string[] {
    return graph.dependencies.get(moduleName) || [];
  }

  getModuleDependents(moduleName: string, graph: DependencyGraph): string[] {
    return graph.dependents.get(moduleName) || [];
  }

  getTransitiveDependencies(moduleName: string, graph: DependencyGraph): string[] {
    const visited = new Set<string>();
    const result: string[] = [];

    const dfs = (name: string) => {
      if (visited.has(name)) return;
      visited.add(name);

      const deps = graph.dependencies.get(name) || [];
      for (const dep of deps) {
        if (!visited.has(dep)) {
          result.push(dep);
          dfs(dep);
        }
      }
    };

    dfs(moduleName);
    return [...new Set(result)];
  }

  getTopologicalSort(graph: DependencyGraph): string[] {
    const visited = new Set<string>();
    const stack: string[] = [];

    const dfs = (node: string) => {
      if (visited.has(node)) return;
      visited.add(node);

      const dependencies = graph.dependencies.get(node) || [];
      for (const dep of dependencies) {
        dfs(dep);
      }

      stack.push(node);
    };

    for (const module of graph.modules.keys()) {
      dfs(module);
    }

    return stack.reverse();
  }

  analyzeModuleComplexity(graph: DependencyGraph): Map<string, number> {
    const complexity = new Map<string, number>();

    for (const [moduleName] of graph.modules) {
      const dependencies = graph.dependencies.get(moduleName) || [];
      const dependents = graph.dependents.get(moduleName) || [];

      // Simple complexity metric: sum of in-degree and out-degree
      const score = dependencies.length + dependents.length;
      complexity.set(moduleName, score);
    }

    return complexity;
  }
}