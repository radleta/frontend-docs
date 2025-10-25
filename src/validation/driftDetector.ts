import { ModuleInfo } from "@discovery/moduleTypes";
import {
  CurrentModuleMetadata,
} from "@metadata/schemas";
import { getLogger } from "@utils/logger";

export interface DriftChange {
  type: "added" | "removed" | "modified";
  moduleName: string;
  field?: string;
  oldValue?: unknown;
  newValue?: unknown;
  severity: "info" | "warning" | "critical";
  description: string;
}

export interface DriftDetectionResult {
  hasDrift: boolean;
  changes: DriftChange[];
  summary: {
    added: number;
    removed: number;
    modified: number;
    total: number;
  };
}

export class DriftDetector {
  private logger = getLogger();

  detectDrift(
    previousModules: ModuleInfo[],
    currentModules: ModuleInfo[],
    previousMetadata: Map<string, CurrentModuleMetadata>,
    currentMetadata: Map<string, CurrentModuleMetadata>
  ): DriftDetectionResult {
    this.logger.info("Detecting architectural drift");

    const changes: DriftChange[] = [];

    // Create lookup maps for efficient comparison
    const prevModuleMap = new Map(previousModules.map((m) => [m.name, m]));
    const currModuleMap = new Map(currentModules.map((m) => [m.name, m]));

    // Detect added modules
    this.detectAddedModules(prevModuleMap, currModuleMap, changes);

    // Detect removed modules
    this.detectRemovedModules(prevModuleMap, currModuleMap, changes);

    // Detect modified modules
    this.detectModifiedModules(prevModuleMap, currModuleMap, changes);

    // Detect metadata changes
    this.detectMetadataChanges(previousMetadata, currentMetadata, changes);

    const summary = this.calculateSummary(changes);

    this.logger.info(
      `Drift detection complete: ${summary.total} changes found`
    );

    return {
      hasDrift: changes.length > 0,
      changes,
      summary,
    };
  }

  private detectAddedModules(
    prevModuleMap: Map<string, ModuleInfo>,
    currModuleMap: Map<string, ModuleInfo>,
    changes: DriftChange[]
  ): void {
    for (const [name, module] of currModuleMap) {
      if (!prevModuleMap.has(name)) {
        changes.push({
          type: "added",
          moduleName: name,
          severity: "info",
          description: `New ${module.moduleType} module added: ${name}`,
          newValue: module,
        });
      }
    }
  }

  private detectRemovedModules(
    prevModuleMap: Map<string, ModuleInfo>,
    currModuleMap: Map<string, ModuleInfo>,
    changes: DriftChange[]
  ): void {
    for (const [name, module] of prevModuleMap) {
      if (!currModuleMap.has(name)) {
        changes.push({
          type: "removed",
          moduleName: name,
          severity: "warning",
          description: `${module.moduleType} module removed: ${name}`,
          oldValue: module,
        });
      }
    }
  }

  private detectModifiedModules(
    prevModuleMap: Map<string, ModuleInfo>,
    currModuleMap: Map<string, ModuleInfo>,
    changes: DriftChange[]
  ): void {
    for (const [name, currentModule] of currModuleMap) {
      const previousModule = prevModuleMap.get(name);
      if (!previousModule) continue;

      // Check for module type changes
      if (previousModule.moduleType !== currentModule.moduleType) {
        changes.push({
          type: "modified",
          moduleName: name,
          field: "moduleType",
          oldValue: previousModule.moduleType,
          newValue: currentModule.moduleType,
          severity: "critical",
          description: `Module type changed from ${previousModule.moduleType} to ${currentModule.moduleType}`,
        });
      }

      // Check for file path changes
      if (previousModule.filePath !== currentModule.filePath) {
        changes.push({
          type: "modified",
          moduleName: name,
          field: "filePath",
          oldValue: previousModule.filePath,
          newValue: currentModule.filePath,
          severity: "info",
          description: `File path changed from ${previousModule.filePath} to ${currentModule.filePath}`,
        });
      }

      // Check for export changes
      this.detectExportChanges(previousModule, currentModule, changes);
    }
  }

  private detectExportChanges(
    previousModule: ModuleInfo,
    currentModule: ModuleInfo,
    changes: DriftChange[]
  ): void {
    const prevExports = new Set(previousModule.exports);
    const currExports = new Set(currentModule.exports);

    // Detect added exports
    for (const exportName of currExports) {
      if (!prevExports.has(exportName)) {
        changes.push({
          type: "modified",
          moduleName: previousModule.name,
          field: "exports",
          newValue: exportName,
          severity: "info",
          description: `New export added: ${exportName}`,
        });
      }
    }

    // Detect removed exports
    for (const exportName of prevExports) {
      if (!currExports.has(exportName)) {
        changes.push({
          type: "modified",
          moduleName: previousModule.name,
          field: "exports",
          oldValue: exportName,
          severity: "warning",
          description: `Export removed: ${exportName}`,
        });
      }
    }
  }

  private detectMetadataChanges(
    previousMetadata: Map<string, CurrentModuleMetadata>,
    currentMetadata: Map<string, CurrentModuleMetadata>,
    changes: DriftChange[]
  ): void {
    // Detect added metadata
    for (const [name] of currentMetadata) {
      if (!previousMetadata.has(name)) {
        changes.push({
          type: "added",
          moduleName: name,
          field: "metadata",
          severity: "info",
          description: `Metadata added for module: ${name}`,
        });
      }
    }

    // Detect removed metadata
    for (const [name] of previousMetadata) {
      if (!currentMetadata.has(name)) {
        changes.push({
          type: "removed",
          moduleName: name,
          field: "metadata",
          severity: "warning",
          description: `Metadata removed for module: ${name}`,
        });
      }
    }

    // Detect modified metadata
    for (const [name, currentMeta] of currentMetadata) {
      const previousMeta = previousMetadata.get(name);
      if (!previousMeta) continue;

      this.detectMetadataFieldChanges(name, previousMeta, currentMeta, changes);
    }
  }

  private detectMetadataFieldChanges(
    moduleName: string,
    previousMeta: CurrentModuleMetadata,
    currentMeta: CurrentModuleMetadata,
    changes: DriftChange[]
  ): void {
    // Check purpose changes
    if (previousMeta.purpose !== currentMeta.purpose) {
      changes.push({
        type: "modified",
        moduleName,
        field: "purpose",
        oldValue: previousMeta.purpose,
        newValue: currentMeta.purpose,
        severity: "info",
        description: `Purpose changed for ${moduleName}`,
      });
    }

    // Check domain changes
    if (previousMeta.domain !== currentMeta.domain) {
      changes.push({
        type: "modified",
        moduleName,
        field: "domain",
        oldValue: previousMeta.domain,
        newValue: currentMeta.domain,
        severity: "warning",
        description: `Domain changed from ${previousMeta.domain} to ${currentMeta.domain}`,
      });
    }

    // Check module type changes
    if (previousMeta.moduleType !== currentMeta.moduleType) {
      changes.push({
        type: "modified",
        moduleName,
        field: "moduleType",
        oldValue: previousMeta.moduleType,
        newValue: currentMeta.moduleType,
        severity: "critical",
        description: `Module type changed from ${previousMeta.moduleType} to ${currentMeta.moduleType}`,
      });
    }

    // Check relationship changes
    this.detectRelationshipChanges(
      moduleName,
      previousMeta,
      currentMeta,
      changes
    );

    // Check business rules changes
    this.detectBusinessRulesChanges(
      moduleName,
      previousMeta,
      currentMeta,
      changes
    );
  }

  private detectRelationshipChanges(
    moduleName: string,
    previousMeta: CurrentModuleMetadata,
    currentMeta: CurrentModuleMetadata,
    changes: DriftChange[]
  ): void {
    const prevUses = previousMeta.relationships?.uses || [];
    const currUses = currentMeta.relationships?.uses || [];

    const prevUsesSet = new Set(prevUses);
    const currUsesSet = new Set(currUses);

    // Detect added relationships
    for (const rel of currUsesSet) {
      if (!prevUsesSet.has(rel)) {
        changes.push({
          type: "modified",
          moduleName,
          field: "relationships.uses",
          newValue: rel,
          severity: "info",
          description: `New relationship added: ${rel}`,
        });
      }
    }

    // Detect removed relationships
    for (const rel of prevUsesSet) {
      if (!currUsesSet.has(rel)) {
        changes.push({
          type: "modified",
          moduleName,
          field: "relationships.uses",
          oldValue: rel,
          severity: "warning",
          description: `Relationship removed: ${rel}`,
        });
      }
    }
  }

  private detectBusinessRulesChanges(
    moduleName: string,
    previousMeta: CurrentModuleMetadata,
    currentMeta: CurrentModuleMetadata,
    changes: DriftChange[]
  ): void {
    const prevRules = new Set(previousMeta.businessRules || []);
    const currRules = new Set(currentMeta.businessRules || []);

    // Detect added rules
    for (const rule of currRules) {
      if (!prevRules.has(rule)) {
        changes.push({
          type: "modified",
          moduleName,
          field: "businessRules",
          newValue: rule,
          severity: "info",
          description: `Business rule added: ${rule}`,
        });
      }
    }

    // Detect removed rules
    for (const rule of prevRules) {
      if (!currRules.has(rule)) {
        changes.push({
          type: "modified",
          moduleName,
          field: "businessRules",
          oldValue: rule,
          severity: "warning",
          description: `Business rule removed: ${rule}`,
        });
      }
    }
  }

  private calculateSummary(
    changes: DriftChange[]
  ): DriftDetectionResult["summary"] {
    const summary = {
      added: 0,
      removed: 0,
      modified: 0,
      total: changes.length,
    };

    for (const change of changes) {
      switch (change.type) {
        case "added":
          summary.added++;
          break;
        case "removed":
          summary.removed++;
          break;
        case "modified":
          summary.modified++;
          break;
      }
    }

    return summary;
  }

  generateDriftReport(result: DriftDetectionResult): string {
    const lines: string[] = [];

    lines.push("# Architectural Drift Report");
    lines.push("");

    if (!result.hasDrift) {
      lines.push("✅ **No architectural drift detected**");
      lines.push("");
      lines.push(
        "The current frontend architecture matches the previous state."
      );
      return lines.join("\n");
    }

    lines.push("## Summary");
    lines.push("");
    lines.push(`- **Total Changes**: ${result.summary.total}`);
    lines.push(`- **Added**: ${result.summary.added}`);
    lines.push(`- **Removed**: ${result.summary.removed}`);
    lines.push(`- **Modified**: ${result.summary.modified}`);
    lines.push("");

    // Group changes by severity
    const criticalChanges = result.changes.filter(
      (c) => c.severity === "critical"
    );
    const warningChanges = result.changes.filter(
      (c) => c.severity === "warning"
    );
    const infoChanges = result.changes.filter((c) => c.severity === "info");

    if (criticalChanges.length > 0) {
      lines.push("## 🚨 Critical Changes");
      lines.push("");
      for (const change of criticalChanges) {
        lines.push(`- **${change.moduleName}**: ${change.description}`);
      }
      lines.push("");
    }

    if (warningChanges.length > 0) {
      lines.push("## ⚠️ Warning Changes");
      lines.push("");
      for (const change of warningChanges) {
        lines.push(`- **${change.moduleName}**: ${change.description}`);
      }
      lines.push("");
    }

    if (infoChanges.length > 0) {
      lines.push("## ℹ️ Informational Changes");
      lines.push("");
      for (const change of infoChanges) {
        lines.push(`- **${change.moduleName}**: ${change.description}`);
      }
      lines.push("");
    }

    return lines.join("\n");
  }
}
