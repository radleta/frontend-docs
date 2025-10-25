# Integration Tests for Frontend-docs Tool

This directory contains comprehensive integration tests for the frontend-docs tool, with special focus on the planned changes workflow feature.

## Test Structure

### Core Test Files

- **`planned-changes-workflow.test.ts`** - End-to-end workflow tests (AC #1-4)
- **`planned-validation-integration.test.ts`** - Error handling and validation tests (AC #5)
- **`planned-visualization-integration.test.ts`** - Visual distinction tests for Mermaid diagrams (AC #6)

### Existing Integration Tests
- **`end-to-end.test.ts`** - General CLI functionality
- **`validation.test.ts`** - Basic metadata validation
- **`full-scan.test.ts`** - Complete project scanning
- **`atomic-generate.test.ts`** - Atomic design documentation generation

## Planned Changes Workflow Overview

The planned changes feature allows documenting future frontend architecture before implementation:

1. **Creation**: Use CLI commands to create planned additions and modifications
2. **Validation**: Validate planned metadata for errors and conflicts
3. **Generation**: Generate unified documentation showing current + planned components
4. **Visualization**: Display planned components with visual distinctions in diagrams

## Test Data Architecture

### Directory Structure
```
test-environment/
├── src/                          # Sample project source code
│   └── components/
│       ├── atoms/                # Button, Input, etc.
│       ├── molecules/            # SearchBox, LoginForm, etc.
│       └── organisms/            # UserProfile, Navigation, etc.
├── metadata/                     # Component metadata
│   ├── current/                  # Existing component metadata
│   │   └── components/
│   │       ├── atoms/            # Button.json, Input.json
│   │       ├── molecules/        # SearchBox.json, LoginForm.json
│   │       └── organisms/        # UserProfile.json, Navigation.json
│   └── planned/                  # Planned changes metadata
│       ├── additions/            # Future components
│       │   ├── atoms/            # NewButton.json
│       │   ├── molecules/        # FutureWidget.json
│       │   └── pages/            # SettingsPage.json
│       └── modifications/        # Deltas for existing components
│           └── search-box.delta.json
└── output/                       # Generated documentation
    └── atomic-design-documentation.md
```

### Sample Components

#### Current Components
- **Button** (Atom): Basic reusable button component
- **SearchBox** (Molecule): Search input with button
- **UserProfile** (Organism): User profile display with search

#### Planned Components
- **FuturePlannedComponent** (Molecule): Planned addition for v2.0
- **SettingsPage** (Page): Planned navigation page
- **SearchBox** (Modified): Enhanced with autocomplete functionality

### Test Scenarios Coverage

#### AC #1: CLI Planned Addition Creation
- **Scenario**: Create planned addition via `--init-planned-addition`
- **Validation**: Metadata file creation in correct structure
- **Data**: `planned/additions/{moduleType}/{name}.json`

#### AC #2: CLI Planned Modification Creation
- **Scenario**: Create planned modification via `--init-planned-modification`
- **Validation**: Delta file creation for existing components
- **Data**: `planned/modifications/{module-id}.delta.json`

#### AC #3: Documentation Without Planned Items
- **Scenario**: Generate docs without `--include-planned` flag
- **Validation**: Planned components excluded from output
- **Expected**: Only current components in documentation

#### AC #4: Documentation With Planned Items
- **Scenario**: Generate docs with `--include-planned` flag
- **Validation**: Planned components merged into output
- **Expected**: Combined current + planned documentation

#### AC #5: Validation Error Scenarios
- **Invalid JSON**: Malformed metadata files
- **Missing Fields**: Incomplete component definitions
- **ID Conflicts**: Duplicate IDs between current and planned
- **Circular Dependencies**: Components depending on each other
- **File System Issues**: Missing directories, permission errors

#### AC #6: Visual Distinction in Diagrams
- **Dashed Borders**: Planned components with `stroke-dasharray`
- **Text Indicators**: `[PLANNED]` labels on components
- **Legends**: Visual convention explanations
- **Modification Markers**: Delta indicators for modified components
- **Navigation Arrows**: Dotted arrows for planned navigation flows

## Test Infrastructure Patterns

### Test Isolation
Each test creates a unique temporary environment:
```typescript
testId = `planned-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
tempDir = await FileSystemUtils.createTempDirectory(`test-${testId}`);
```

### CLI Command Execution
```typescript
const command = `node ${cliPath} --init-planned-addition ${path} --metadata-dir ${metadataDir}`;
const { stdout } = await execAsync(command, { cwd: tempDir });
```

### File System Validation
```typescript
expect(await FileSystemUtils.exists(expectedPath)).toBe(true);
const content = JSON.parse(await FileSystemUtils.readFile(expectedPath));
expect(content).toMatchObject({ id: expect.stringMatching(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/) });
```

### Documentation Content Validation
```typescript
const outputFiles = await FileSystemUtils.listFiles(outputDir);
const docFiles = outputFiles.filter(f => f.name.endsWith('.md') && f.name.includes('atomic'));
const docContent = await FileSystemUtils.readFile(docFiles[0].path);
expect(docContent).toContain('FuturePlannedComponent');
expect(docContent).toContain('[PLANNED]');
```

## Performance Requirements

- **Individual Test Timeout**: 30 seconds maximum
- **Total Suite Timeout**: 2 minutes maximum
- **Test Isolation**: Each test uses unique temporary directories
- **Cleanup**: Automatic cleanup even on test failure

## Debugging Integration Tests

### Common Issues

1. **File Path Mismatches**: CLI creates files in different structure than expected
   - Check actual CLI output logs for file paths
   - Verify expected paths match CLI behavior

2. **Content Format Differences**: Generated documentation format differs from expectations
   - Examine actual generated files in temp directories
   - Update test expectations to match real output

3. **Timing Issues**: File system operations not completing before assertions
   - Increase timeouts for slow operations
   - Add explicit waits for file creation

4. **Permission Errors**: Tests failing due to file system permissions
   - Use temp directories with proper permissions
   - Ensure cleanup runs even on failures

### Debugging Commands

```bash
# Run specific test file
npm test tests/integration/planned-changes-workflow.test.ts

# Run with verbose output
npm test tests/integration/planned-changes-workflow.test.ts -- --reporter=verbose

# Run single test case
npm test tests/integration/planned-changes-workflow.test.ts -- --grep "should create planned addition"

# Debug CLI commands manually
node dist/index.js --init-planned-addition src/test.tsx --metadata-dir /tmp/debug-metadata
find /tmp/debug-metadata -name "*.json" -exec cat {} \;
```

## Maintenance Guidelines

### Updating Test Data
When adding new test scenarios:
1. Create realistic component examples
2. Ensure proper ID formats (kebab-case)
3. Include comprehensive relationships
4. Validate against actual CLI behavior

### Test Coverage Expansion
Future test areas to consider:
- Performance testing with large metadata sets
- Cross-platform path handling (Windows/Unix)
- Unicode character support in component names
- Concurrent CLI command execution
- Memory usage validation during generation

### CI/CD Integration
These integration tests should be run:
- On every pull request
- Before releases
- Nightly for performance regression testing
- After dependency updates

---

*This documentation was created as part of task-0008.09 to ensure comprehensive integration test coverage for the planned changes workflow feature.*