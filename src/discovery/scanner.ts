import * as ts from 'typescript';
import { FileSystemUtils } from '@utils/fileSystem';
import { getLogger } from '@utils/logger';
import { ModuleInfo, ModuleType, ImportInfo, ModuleTypeDetector } from './moduleTypes';
import { DependencyAnalyzer } from './dependencies';

export interface ScanOptions {
  srcDir: string;
  parallel: boolean;
  extensions: string[];
}

export interface ScanResult {
  modules: ModuleInfo[];
  errors: ScanError[];
  statistics: ScanStatistics;
}

export interface ScanError {
  filePath: string;
  error: string;
  severity: 'warning' | 'error';
}

export interface ScanStatistics {
  totalFiles: number;
  processedFiles: number;
  skippedFiles: number;
  moduleTypes: Record<ModuleType, number>;
  processingTimeMs: number;
}

export class TypeScriptScanner {
  private logger = getLogger();
  private dependencyAnalyzer = new DependencyAnalyzer();

  async scanDirectory(options: ScanOptions): Promise<ScanResult> {
    const startTime = Date.now();
    this.logger.info(`Scanning directory: ${options.srcDir}`);

    const files = await this.getSourceFiles(options);
    this.logger.verbose(`Found ${files.length} source files`);

    const result: ScanResult = {
      modules: [],
      errors: [],
      statistics: {
        totalFiles: files.length,
        processedFiles: 0,
        skippedFiles: 0,
        moduleTypes: {
          Atom: 0,
          Molecule: 0,
          Organism: 0,
          Template: 0,
          Page: 0,
        },
        processingTimeMs: 0,
      },
    };

    if (options.parallel && files.length > 10) {
      await this.processFilesInParallel(files, options, result);
    } else {
      await this.processFilesSequentially(files, options, result);
    }

    result.statistics.processingTimeMs = Date.now() - startTime;
    this.logger.success(`Scanned ${result.statistics.processedFiles} files in ${result.statistics.processingTimeMs}ms`);

    return result;
  }

  private async getSourceFiles(options: ScanOptions): Promise<string[]> {
    const files = await FileSystemUtils.listFiles(options.srcDir, {
      recursive: true,
      extensions: options.extensions,
    });

    return files
      .filter(file => !file.isDirectory)
      .map(file => file.path)
      .filter(path => this.shouldProcessFile(path));
  }

  private shouldProcessFile(filePath: string): boolean {
    // Skip test files
    if (filePath.includes('.test.') || filePath.includes('.spec.')) {
      return false;
    }

    // Skip stories
    if (filePath.includes('.stories.')) {
      return false;
    }

    // Skip type declaration files
    if (filePath.endsWith('.d.ts')) {
      return false;
    }

    // Skip config files
    if (filePath.includes('config') || filePath.includes('setup')) {
      return false;
    }

    return true;
  }

  private async processFilesSequentially(
    files: string[],
    options: ScanOptions,
    result: ScanResult
  ): Promise<void> {
    for (const filePath of files) {
      try {
        this.logger.progress(`Processing ${FileSystemUtils.getRelativePath(options.srcDir, filePath)}`);
        const module = await this.processFile(filePath, options);
        if (module) {
          result.modules.push(module);
          result.statistics.moduleTypes[module.moduleType]++;
          result.statistics.processedFiles++;
        } else {
          result.statistics.skippedFiles++;
        }
      } catch (error) {
        if (error instanceof Error && error.message === 'SKIP_FILE') {
          result.statistics.skippedFiles++;
        } else {
          result.errors.push({
            filePath,
            error: error instanceof Error ? error.message : String(error),
            severity: 'error',
          });
          this.logger.warn(`Failed to process ${filePath}: ${error}`);
        }
      }
    }
  }

  private async processFilesInParallel(
    files: string[],
    options: ScanOptions,
    result: ScanResult
  ): Promise<void> {
    const BATCH_SIZE = 10;
    const batches: string[][] = [];

    for (let i = 0; i < files.length; i += BATCH_SIZE) {
      batches.push(files.slice(i, i + BATCH_SIZE));
    }

    for (const batch of batches) {
      const promises = batch.map(async (filePath) => {
        try {
          const module = await this.processFile(filePath, options);
          return { module, filePath, error: null };
        } catch (error) {
          return {
            module: null,
            filePath,
            error: error instanceof Error ? error.message : String(error),
          };
        }
      });

      const results = await Promise.all(promises);

      for (const { module, filePath, error } of results) {
        if (error) {
          if (error === 'SKIP_FILE') {
            result.statistics.skippedFiles++;
          } else {
            result.errors.push({
              filePath,
              error,
              severity: 'error',
            });
          }
        } else if (module) {
          result.modules.push(module);
          result.statistics.moduleTypes[module.moduleType]++;
          result.statistics.processedFiles++;
        } else {
          result.statistics.skippedFiles++;
        }
      }

      this.logger.verbose(`Processed batch of ${batch.length} files`);
    }
  }

  async processFile(filePath: string, options: ScanOptions): Promise<ModuleInfo | null> {
    const content = await FileSystemUtils.readFile(filePath);
    const sourceFile = this.parseSourceFile(filePath, content);

    if (!sourceFile) {
      return null;
    }

    const exports = this.extractExports(sourceFile);
    const imports = this.extractImports(sourceFile);

    // Skip files with no exports (likely utility or config files)
    if (exports.length === 0) {
      this.logger.debug(`Skipping ${filePath}: no exports found`);
      throw new Error('SKIP_FILE'); // Use error to signal skip in batch processing
    }

    const moduleType = ModuleTypeDetector.detectModuleType(filePath, exports);
    const name = this.generateModuleName(filePath, exports, moduleType);

    const module: ModuleInfo = {
      name,
      filePath: FileSystemUtils.getRelativePath(options.srcDir, filePath),
      moduleType,
      exports,
      imports,
    };

    // Analyze dependencies
    this.dependencyAnalyzer.analyzeModuleDependencies(module, options.srcDir);

    this.logger.debug(`Processed ${moduleType}: ${name}`);
    return module;
  }

  private parseSourceFile(filePath: string, content: string): ts.SourceFile | null {
    try {
      return ts.createSourceFile(
        filePath,
        content,
        ts.ScriptTarget.Latest,
        true,
        filePath.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
      );
    } catch (error) {
      this.logger.warn(`Failed to parse ${filePath}: ${error}`);
      return null;
    }
  }

  private extractExports(sourceFile: ts.SourceFile): string[] {
    const exports: string[] = [];

    const visit = (node: ts.Node) => {
      // Export declarations
      if (ts.isExportDeclaration(node)) {
        if (node.exportClause && ts.isNamedExports(node.exportClause)) {
          for (const element of node.exportClause.elements) {
            exports.push(element.name.text);
          }
        }
      }

      // Named exports
      if (ts.isFunctionDeclaration(node) && node.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword)) {
        if (node.name) {
          exports.push(node.name.text);
        }
      }

      if (ts.isVariableStatement(node) && node.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword)) {
        for (const declaration of node.declarationList.declarations) {
          if (ts.isIdentifier(declaration.name)) {
            exports.push(declaration.name.text);
          }
        }
      }

      if (ts.isClassDeclaration(node) && node.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword)) {
        if (node.name) {
          exports.push(node.name.text);
        }
      }

      if (ts.isInterfaceDeclaration(node) && node.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword)) {
        exports.push(node.name.text);
      }

      if (ts.isTypeAliasDeclaration(node) && node.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword)) {
        exports.push(node.name.text);
      }

      // Default exports
      if (ts.isExportAssignment(node) && !node.isExportEquals) {
        if (ts.isIdentifier(node.expression)) {
          exports.push('default');
        }
      }

      ts.forEachChild(node, visit);
    };

    visit(sourceFile);
    return [...new Set(exports)]; // Remove duplicates
  }

  private extractImports(sourceFile: ts.SourceFile): ImportInfo[] {
    const imports: ImportInfo[] = [];

    const visit = (node: ts.Node) => {
      if (ts.isImportDeclaration(node)) {
        const source = (node.moduleSpecifier as ts.StringLiteral).text;
        const importedNames: string[] = [];
        let isDefault = false;
        let isTypeOnly = false;

        if (node.importClause) {
          isTypeOnly = node.importClause.isTypeOnly || false;

          // Default import
          if (node.importClause.name) {
            importedNames.push(node.importClause.name.text);
            isDefault = true;
          }

          // Named imports
          if (node.importClause.namedBindings) {
            if (ts.isNamedImports(node.importClause.namedBindings)) {
              for (const element of node.importClause.namedBindings.elements) {
                importedNames.push(element.name.text);
              }
            } else if (ts.isNamespaceImport(node.importClause.namedBindings)) {
              importedNames.push(node.importClause.namedBindings.name.text);
            }
          }
        }

        imports.push({
          source,
          imports: importedNames,
          isTypeOnly,
          isDefault,
        });
      }

      ts.forEachChild(node, visit);
    };

    visit(sourceFile);
    return imports;
  }

  private generateModuleName(filePath: string, exports: string[], moduleType: ModuleType): string {
    const fileName = ModuleTypeDetector.getFileName(filePath);

    // For hooks, prefer the hook export name over file name
    if (moduleType === 'Organism' && fileName.includes('Hook')) {
      const hookExport = exports.find(exp => exp.startsWith('use'));
      if (hookExport) {
        return fileName; // Use file name for hooks for consistency
      }
    }

    // For atomic components, prefer component export if it matches the file name pattern
    if (moduleType === 'Atom' || moduleType === 'Molecule' || moduleType === 'Organism' ||
        moduleType === 'Template' || moduleType === 'Page') {
      const componentExport = exports.find(exp =>
        /^[A-Z][a-zA-Z0-9]*$/.test(exp) && !exp.startsWith('use') && exp === fileName
      );
      if (componentExport) {
        return componentExport;
      }
    }

    // Default to file name for consistency
    return fileName;
  }
}