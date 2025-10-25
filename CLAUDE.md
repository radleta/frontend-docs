# CLAUDE.md - Frontend Documentation Generator

This file provides guidance to Claude Code (claude.ai/code) when working with the frontend-docs tool.

## Project Overview

The frontend-docs tool generates conceptual documentation for frontend React/TypeScript applications using Atomic Design principles. It scans source code, manages metadata, and creates structured documentation with planned changes support.

## Essential Commands

```bash
# Development
npm install              # Install dependencies
npm run build           # Build TypeScript to dist/
npm run dev             # Run CLI in development mode
npm run test            # Run all tests
npm run lint            # Run ESLint

# Documentation Generation
npm run dump-frontend-docs      # Generate documentation for frontend/src
npm run validate-frontend-docs  # Validate metadata without generating
npm run init-frontend-metadata  # Initialize metadata for a component

# CLI Usage
node dist/cli.js --help                                    # Show help
node dist/cli.js --init <path>                            # Initialize metadata for existing component
node dist/cli.js --init-planned-addition <path>           # Initialize planned addition metadata
node dist/cli.js --init-planned-modification <module-id>  # Initialize planned modification metadata
```

## Project Decisions

### CLI Planned Commands Validation Strategy (2025-09-17)

**Context:** Implementation of --init-planned-addition and --init-planned-modification CLI options (task-0008.02.01)

**Decisions Made:**

1. **Mutual Exclusivity Enforcement**
   - Validation occurs at the options level (validateOptions function)
   - Hard error (not warning) when multiple init options are used
   - Error message: "Cannot use multiple init options simultaneously. Please use only one of: --init, --init-planned-addition, or --init-planned-modification"

2. **Parameter Validation Specifications**
   - **Path parameters (--init-planned-addition):**
     - Accept both relative and absolute paths
     - Use FileSystemUtils.resolvePath() for normalization (prevents path traversal)
     - Do NOT require file existence (future paths allowed)
     - Must end with .ts, .tsx, .js, or .jsx extension
   - **Module ID parameters (--init-planned-modification):**
     - Must match kebab-case pattern: `/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/`
     - Validation uses existing isValidKebabCase() utility
     - Examples: account-sidebar, login-form, sidebar-item-v2

3. **Empty Value Handling**
   - All parameters validated with .trim() to handle whitespace
   - Specific error messages for empty values after trimming

4. **Source Directory Validation Skip**
   - All init commands skip source directory existence check
   - Updated condition in setupContext (lines 85-90 of commands.ts)
   - Allows initialization before source structure exists

5. **Implementation Files Modified**
   - `src/cli/options.ts`: Interface fields and validation logic
   - `src/cli/commands.ts`: CLI option declarations and parsing
   - `tests/unit/cli/options.test.ts`: 20 new comprehensive test cases

**Impact:** Future command handlers (tasks 0008.02.03, 0008.02.04) must use:
- `options.initPlannedAddition` for addition command
- `options.initPlannedModification` for modification command
- Validation is already enforced, no additional checks needed

## Testing Strategy

### Test Organization
- **Unit tests** in `tests/unit/` - Individual component and utility testing
- **Integration tests** in `tests/integration/` - End-to-end workflow testing
- **Planned Changes Integration Tests** - Comprehensive workflow validation

### Running Tests
- `npm test` - Run all tests (unit + integration)
- `npm test -- <file>` - Run specific test file
- `npm test tests/integration/planned-*` - Run all planned changes tests

### Planned Changes Test Coverage (task-0008.09)
**Comprehensive integration tests for the planned changes workflow:**

#### Core Test Files
- **`planned-changes-workflow.test.ts`** - CLI creation and documentation generation (AC #1-4)
- **`planned-validation-integration.test.ts`** - Error handling and validation (AC #5)
- **`planned-visualization-integration.test.ts`** - Visual distinction in diagrams (AC #6)

#### Test Scenarios Matrix
| Test Category | Coverage | Key Validations |
|---------------|----------|-----------------|
| **CLI Addition** | `--init-planned-addition` | File creation, metadata structure, kebab-case IDs |
| **CLI Modification** | `--init-planned-modification` | Delta files, target validation, existing module check |
| **Documentation (Excluded)** | Generate without `--include-planned` | Planned items excluded, current items present |
| **Documentation (Included)** | Generate with `--include-planned` | Planned items merged, visual distinctions |
| **Validation Errors** | Invalid JSON, missing fields, conflicts | Error detection, graceful failure modes |
| **Visual Distinction** | Mermaid diagrams | Dashed borders, [PLANNED] indicators, legends |

#### Test Infrastructure Patterns
```typescript
// Unique test isolation per QA recommendations
testId = `planned-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
tempDir = await FileSystemUtils.createTempDirectory(`test-${testId}`);

// CLI command execution pattern
const command = `node ${cliPath} --init-planned-addition ${path} --metadata-dir ${metadataDir}`;
const { stdout } = await execAsync(command, { cwd: tempDir });

// File structure validation
expect(await FileSystemUtils.exists(expectedPath)).toBe(true);
const content = JSON.parse(await FileSystemUtils.readFile(expectedPath));
```

#### Quality Gates
- **Performance**: Individual tests < 30s, total suite < 2 minutes
- **Isolation**: Each test uses unique temporary directories
- **Cleanup**: Automatic cleanup even on test failure
- **Coverage**: All 6 acceptance criteria validated with multiple scenarios each

#### Test Data Structure
```
test-environment/
├── src/components/           # Sample React components
├── metadata/current/         # Existing component metadata
├── metadata/planned/         # Planned changes metadata
│   ├── additions/           # Future components (mirrors source structure)
│   │   ├── components/      # Domain-based organization
│   │   ├── pages/
│   │   └── accounts/
│   └── modifications/       # Delta files for existing components
└── output/                  # Generated documentation
```

**Documentation**: See `tests/integration/README.md` for detailed test scenarios and debugging guidelines.

## File Organization

```
frontend-docs/
├── src/
│   ├── cli/               # CLI infrastructure
│   │   ├── options.ts     # CliOptions interface and validation
│   │   └── commands.ts    # Command parser and context setup
│   ├── commands/          # Command handlers
│   ├── discovery/         # Source code scanning
│   ├── generation/        # Documentation generation
│   ├── metadata/          # Metadata management
│   ├── types/             # TypeScript types and Atomic Design
│   ├── utils/             # Utilities (stringUtils, fileSystem)
│   └── validation/        # Validation logic
└── tests/
    ├── unit/             # Unit tests
    └── integration/      # Integration tests
```

## Key Patterns

1. **Command Options:** All CLI options defined in CliOptions interface
2. **Validation:** Centralized in validateOptions() function
3. **Command Routing:** Main router in src/index.ts checks options in order
4. **Error Messages:** Clear, actionable, with examples when appropriate
5. **Test Coverage:** Comprehensive tests for all validation scenarios
6. **PlannedMetadataLoader:** Merges planned changes with current metadata using atomic operations and conflict detection

### Planned Metadata Merging (task-0008.07 - 2025-09-17)

**Context:** Implementation of planned metadata merging in DocumentationGenerator for unified documentation

**Architecture:**

- **PlannedMetadataLoader class** (`src/metadata/PlannedMetadataLoader.ts`):
  - Scans `planned/additions/` and `planned/modifications/` directories
  - Applies merge algorithms for additions and delta modifications
  - Validates relationship integrity and detects circular dependencies
  - Returns unified ComponentMetadata[] with status indicators

- **Merge Algorithm:**
  1. **Validation Phase**: Validate planned directory structure
  2. **Load Phase**: Load current + planned metadata via MetadataReader
  3. **Merge Phase**: Apply additions as 'planned' status, apply delta modifications to existing components
  4. **Verification Phase**: Check relationship integrity and circular dependencies

- **Delta Modifications**: Support for `additions`, `modifications`, and `removals` on existing components:
  - `additions.relationships.uses`: Append to existing relationships
  - `modifications.purpose`: Replace field values
  - `removals.businessRules`: Remove specific array items

- **Status Tracking**: Extended ComponentMetadata with `status?: 'current' | 'planned'` field

- **Visualization Support**: All generators (ERD, Hierarchy, Navigation) support planned components:
  - Planned components shown with dashed borders
  - `[PLANNED]` indicators in component labels
  - Separate CSS classes for planned vs current styling

- **DocumentationGenerator Integration**:
  - When `includePlanned: true`, uses PlannedMetadataLoader for unified metadata
  - Statistics show current vs planned component breakdown
  - Component inventory includes status column with visual indicators

**Usage:**
```typescript
const loader = new PlannedMetadataLoader();
const result = await loader.loadAndMerge({
  metadataDir: 'src-metadata',
  includeValidation: true
});
// result.mergedComponents contains unified current + planned components
```

## Delta Files and Planned Modifications (2025-09-18)

**Context:** Task-0009 fixes for planned modifications handling

**Delta File Structure:**
Planned modifications use `.delta.json` files with the following structure:
```json
{
  "targetModule": "component-id-to-modify",
  "targetMilestone": "task-xxxx",
  "rationale": "Reason for the modification",
  "additions": {
    "businessRules": ["New rule to add"],
    "relationships": { "uses": ["new-component-id"] }
  },
  "modifications": {
    "purpose": "Updated purpose description"
  },
  "removals": {
    "businessRules": [0]  // Remove by array index
  }
}
```

**Important Notes:**
- Delta files must use `.delta.json` extension (not `.json`)
- Files go in `planned/modifications/` directory
- Validation now properly handles delta files via MetadataReader
- Loading failures are reported as validation errors

## Validation Improvements (2025-09-18)

**Enhanced Error Reporting:**
- Metadata loading failures now count as validation errors
- Circular dependency errors show full dependency path with resolution suggestions
- Loading statistics included in validation output
- Separate error counts for current vs planned vs modification files

**Troubleshooting Common Issues:**

1. **"Invalid metadata structure" for delta files**:
   - Ensure file uses `.delta.json` extension
   - Verify `targetModule` field exists and matches existing component ID
   - Check JSON structure matches delta format above

2. **Delta files not found during validation**:
   - Ensure correct directory structure: `metadata-dir/planned/modifications/`
   - Delta files must be in `planned/modifications/` not directly in `modifications/`
   - Use proper filename: `component-name.delta.json`

3. **Validation reports success despite loading failures**:
   - Fixed in task-0009: loading failures now count as validation errors
   - Run with `--verbosity verbose` to see detailed loading information

4. **Circular dependency detected**:
   - Error now shows full dependency path (A → B → C → A)
   - Resolution suggestions included in error message
   - Consider refactoring shared logic into separate components

5. **Planned modifications count shows 0**:
   - Check that delta files are in correct `planned/modifications/` directory
   - Verify files use `.delta.json` extension (not just `.json`)
   - Ensure files contain valid JSON with required `targetModule` field