export type ModuleType = 'Atom' | 'Molecule' | 'Organism' | 'Template' | 'Page';

export interface ModuleInfo {
  name: string;
  filePath: string;
  moduleType: ModuleType;
  exports: string[];
  imports: ImportInfo[];
  routeInfo?: RouteInfo;
  navigationInfo?: NavigationInfo[];
}

export interface ImportInfo {
  source: string;
  imports: string[];
  isTypeOnly: boolean;
  isDefault: boolean;
  alias?: string;
}

export interface RouteInfo {
  path?: string;
  isIndex?: boolean;
  parentLayout?: string;
  element?: string;
}

export interface NavigationInfo {
  name: string;
  type: 'Link' | 'Programmatic';
  targetModule?: string;
  targetPath?: string;
}

export class ModuleTypeDetector {
  static detectModuleType(filePath: string, exports: string[]): ModuleType {
    const fileName = this.getFileName(filePath);
    const fileExt = this.getFileExtension(filePath);

    // Only consider .tsx and .ts files
    if (!['.tsx', '.ts'].includes(fileExt)) {
      return 'Organism';
    }

    // Page detection: files ending with Page.tsx
    if (fileName.endsWith('Page') && fileExt === '.tsx') {
      return 'Page';
    }

    // Routes detection: files ending with Routes.tsx (check before Hook detection)
    if (fileName.endsWith('Routes') && fileExt === '.tsx') {
      return 'Organism'; // Routes are considered organisms (services)
    }

    // Hook detection: files containing Hook.ts or functions starting with 'use'
    if (fileName.includes('Hook') || exports.some(exp => exp.startsWith('use'))) {
      return 'Organism'; // Hooks are organisms
    }

    // Component detection: files ending with UI.tsx
    if (fileName.endsWith('UI') && fileExt === '.tsx') {
      return 'Molecule'; // Components are molecules
    }

    // Layout detection: files containing Layout in name and exporting JSX
    if (fileName.includes('Layout') && fileExt === '.tsx') {
      return 'Template'; // Layouts are templates
    }

    // API/Service detection: files containing Api.ts or service-like patterns
    if (fileName.includes('Api') || fileName.includes('Service') || fileExt === '.ts') {
      return 'Organism'; // Services are organisms
    }

    // Default to Molecule for .tsx files (components)
    if (fileExt === '.tsx') {
      return 'Molecule';
    }

    // Default to Organism for .ts files (services)
    return 'Organism';
  }

  static getFileName(filePath: string): string {
    const parts = filePath.split('/');
    const fullName = parts[parts.length - 1] || '';
    const dotIndex = fullName.lastIndexOf('.');
    return dotIndex > 0 ? fullName.substring(0, dotIndex) : fullName;
  }

  static getFileExtension(filePath: string): string {
    const parts = filePath.split('/');
    const fullName = parts[parts.length - 1] || '';
    const dotIndex = fullName.lastIndexOf('.');
    return dotIndex > 0 ? fullName.substring(dotIndex) : '';
  }

  static getDomainFromPath(filePath: string, srcDir: string): string {
    // Remove srcDir prefix and get the first directory
    const relativePath = filePath.replace(srcDir, '').replace(/^\//, '');
    const parts = relativePath.split('/');

    if (parts.length === 1) {
      return 'Root';
    }

    // Convert kebab-case or camelCase to Title Case
    const domain = parts[0] || 'Unknown';
    return this.toTitleCase(domain);
  }

  private static toTitleCase(str: string): string {
    // Handle kebab-case
    if (str.includes('-')) {
      return str
        .split('-')
        .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
        .join(' ');
    }

    // Handle camelCase
    const result = str.replace(/([A-Z])/g, ' $1');
    return result.charAt(0).toUpperCase() + result.slice(1);
  }

  static isReactComponent(exports: string[], fileContent?: string): boolean {
    // Check if any export looks like a React component (starts with uppercase)
    // Exclude known non-component patterns like models, schemas, etc.
    const hasComponentExport = exports.some(exp =>
      /^[A-Z][a-zA-Z0-9]*$/.test(exp) &&
      !exp.startsWith('use') &&
      !exp.endsWith('Model') &&
      !exp.endsWith('Schema') &&
      !exp.endsWith('Type') &&
      !exp.endsWith('Interface')
    );

    if (hasComponentExport) return true;

    // Check file content for JSX patterns if available
    if (fileContent) {
      return /return\s*\(?\s*</.test(fileContent) || /React\.createElement/.test(fileContent);
    }

    return false;
  }

  static isHook(exports: string[], fileContent?: string): boolean {
    // Check if any export starts with 'use'
    const hasHookExport = exports.some(exp => exp.startsWith('use'));

    if (hasHookExport) return true;

    // Check file content for hook patterns if available
    if (fileContent) {
      return /export\s+function\s+use[A-Z]/.test(fileContent) ||
             /export\s+const\s+use[A-Z]/.test(fileContent);
    }

    return false;
  }
}