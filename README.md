# Frontend Docs

A CLI tool for generating conceptual documentation for TypeScript/React frontend applications. This tool automatically discovers your frontend modules (pages, components, hooks, services) and creates a high-level architectural map with enriched metadata.

## Features

- **Automatic Discovery**: Scans your TypeScript/React source code using the TypeScript Compiler API
- **Metadata Enrichment**: Enhances discovered modules with human-written context and documentation
- **Conceptual Mapping**: Generates relationship diagrams showing how your modules connect
- **Planned Architecture**: Support for documenting future features and modifications
- **Validation**: Detects drift between source code and documentation
- **Multiple Outputs**: Markdown documentation with Mermaid diagrams
- **CI/CD Ready**: Validation mode for continuous integration workflows

## Installation

```bash
git clone https://github.com/radleta/frontend-docs
cd frontend-docs
npm install
npm run build
npm link  # For global CLI access
```

## Requirements

- Node.js >= 18.0.0
- TypeScript project with React components

## Quick Start

1. **Generate documentation for your project:**
   ```bash
   frontend-docs --src-dir ./src --output-dir ./docs
   ```

2. **Initialize metadata for an existing component:**
   ```bash
   frontend-docs --init src/components/MyComponent.tsx
   ```

3. **Validate metadata against source code:**
   ```bash
   frontend-docs --src-dir ./src --validate
   ```

## Initialization Commands

The tool supports three types of metadata initialization:

### Initialize Existing Component Metadata
Creates metadata for an existing source file:
```bash
frontend-docs --init src/components/MyComponent.tsx
```

### Initialize Planned Addition
Creates metadata for a future component (doesn't need to exist yet):
```bash
frontend-docs --init-planned-addition src/pages/NewFeaturePage.tsx
```

### Initialize Planned Modification
Creates a delta file to modify an existing component's metadata:
```bash
frontend-docs --init-planned-modification existing-component-id
```

## Directory Structure

The tool expects and creates the following structure:

```
your-project/
├── src/                     # Your source code
│   ├── pages/
│   ├── components/
│   ├── hooks/
│   └── services/
├── src-metadata/            # Metadata (created by tool)
│   ├── current/             # Current module documentation
│   │   ├── accounts/        # Organized by domain/feature
│   │   ├── components/      # Or by source structure
│   │   └── pages/
│   └── planned/             # Future features and changes
│       ├── additions/       # New modules to be built (mirrors src structure)
│       │   ├── accounts/    # Domain-based organization
│       │   ├── components/
│       │   └── pages/
│       └── modifications/   # Changes to existing modules
└── src-docs/               # Generated documentation (output)
    └── conceptual-map.md
```

## CLI Usage

### Basic Commands

```bash
# Generate documentation
frontend-docs --src-dir ./src --output-dir ./docs

# Generate with planned changes included
frontend-docs --src-dir ./src --output-dir ./docs --include-planned

# Validate only (no file generation)
frontend-docs --src-dir ./src --validate

# Initialize metadata for an existing module
frontend-docs --init src/pages/HomePage.tsx

# Initialize planned addition metadata
frontend-docs --init-planned-addition src/pages/NewPage.tsx

# Initialize planned modification metadata
frontend-docs --init-planned-modification existing-component-id

# Fast mode (skip diagram generation)
frontend-docs --src-dir ./src --fast-mode
```

### Command Options

| Option | Description | Default |
|--------|-------------|---------|
| `--src-dir <path>` | Source directory to scan | `./src` |
| `--metadata-dir <path>` | Metadata directory | `./src-metadata` |
| `--output-dir <path>` | Output directory for generated files | `./src-docs` |
| `--include-planned` | Include planned changes in output | `false` |
| `--validate` | Validate only, do not generate files | `false` |
| `--init <path>` | Initialize metadata for an existing module | - |
| `--init-planned-addition <path>` | Initialize planned addition metadata | - |
| `--init-planned-modification <id>` | Initialize planned modification metadata | - |
| `--overwrite` | Overwrite existing files when using --init | `false` |
| `--verbosity <level>` | Logging verbosity (quiet\|normal\|verbose\|debug) | `normal` |
| `--parallel` | Enable parallel processing | `true` |
| `--fast-mode` | Skip diagram generation | `false` |

## Metadata Schemas

### Current Modules (`current/*.json`)

Documents existing modules with high-level summaries:

```json
{
  "name": "HomePage",
  "moduleType": "Page",
  "purpose": "Main landing page displaying dashboard overview",
  "domain": "Dashboard",
  "relationships": {
    "uses": [
      { "type": "Hook", "name": "useUserData" },
      { "type": "Component", "name": "MetricsCard" }
    ],
    "renderedBy": [
      {
        "type": "Route",
        "path": "/",
        "isIndex": true,
        "parentLayout": "AppLayout"
      }
    ]
  },
  "navigation": {
    "settingsLink": {
      "type": "Link",
      "targetModule": "Page:SettingsPage",
      "description": "Navigation to user settings"
    }
  },
  "businessRules": [
    "Accessible only to authenticated users"
  ]
}
```

### Planned Additions (`planned/additions/*.json`)

Defines new modules to be built:

```json
{
  "name": "UserProfilePage",
  "moduleType": "Page",
  "purpose": "User profile management interface",
  "domain": "User Management",
  "targetMilestone": "v2.1.0",
  "dependencies": ["Hook:useUserProfile", "Component:ProfileForm"],
  "relationships": {
    "uses": [
      { "type": "Hook", "name": "useUserProfile" },
      { "type": "Component", "name": "ProfileForm" }
    ]
  }
}
```

### Planned Modifications (`planned/modifications/*.delta.json`)

Defines changes to existing modules using delta files. **Important**: Files must use the `.delta.json` extension.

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
    "businessRules": [0, 2],  // Remove array items by index
    "relationships": { "uses": ["component-to-remove"] }  // Remove specific relationships
  }
}
```

**Key Requirements:**
- File extension must be `.delta.json` (not `.json`)
- `targetModule` must match an existing component ID
- Supports `additions`, `modifications`, and `removals` operations
- Arrays can be modified by appending (additions) or removing by index (removals)
- Objects are merged (additions) or replaced (modifications)

**Removals Examples:**
```json
{
  "removals": {
    "businessRules": [0, 2],        // Remove first and third business rules
    "relationships": {
      "uses": ["old-component-id"]   // Remove specific component relationships
    },
    "navigation": {                 // Remove entire navigation section
      "settingsLink": true
    }
  }
}
```

**Validation Behavior:**
- Invalid array indexes are ignored (no error thrown)
- Non-existent object keys in removals are ignored
- Removal operations are applied before additions to avoid conflicts

## Module Types

The tool supports two classification systems for organizing your frontend modules:

### Traditional Classification
- **Page**: Route-rendered components (pages)
- **Component**: Reusable UI components
- **Hook**: Custom React hooks
- **Service**: API services and utilities
- **Layout**: Layout wrapper components
- **unknown**: Default value for unclassified components (requires manual classification)

### Atomic Design Classification
For projects following Atomic Design methodology:
- **Atom**: Basic building blocks (buttons, inputs, labels)
- **Molecule**: Simple combinations of atoms (search bars, form groups)
- **Organism**: Complex UI sections (headers, sidebars, data tables)
- **Template**: Page layout structures with content placeholders
- **Page**: Complete views with real content
- **unknown**: Default value for unclassified components (requires manual classification)

Choose the classification system that best fits your project's architecture. Both are valid and the tool supports either approach.

## Integration

### Package.json Scripts

```json
{
  "scripts": {
    "docs:generate": "frontend-docs --src-dir ./src --output-dir ./docs",
    "docs:validate": "frontend-docs --src-dir ./src --validate",
    "docs:init": "frontend-docs --init"
  }
}
```

### CI/CD Integration

```yaml
# .github/workflows/frontend-docs.yml
name: Frontend Documentation

on: [push, pull_request]

jobs:
  validate-docs:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: '18'
      - run: npm install
      - run: npm run docs:validate
```

## Generated Output

The tool generates:

1. **conceptual-map.md**: Main documentation with:
   - Module inventory by type and domain
   - Relationship diagrams (Mermaid)
   - Navigation flow diagrams
   - Business rules and constraints

2. **module-details/**: Individual module documentation files

3. **diagrams/**: Standalone Mermaid diagram files

## Development

### Setup

```bash
git clone https://github.com/radleta/frontend-docs
cd frontend-docs
npm install
```

### Testing

```bash
npm test                 # Run all tests
npm run test:unit        # Unit tests only
npm run test:integration # Integration tests only
npm run test:coverage    # With coverage report
```

### Building

```bash
npm run build     # Compile TypeScript
npm run dev       # Development mode with file watching
```

## Examples

### Basic Project Setup

1. Create metadata directory:
   ```bash
   mkdir -p src-metadata/current src-metadata/planned/additions src-metadata/planned/modifications
   ```

2. Initialize metadata for existing components:
   ```bash
   frontend-docs --init src/pages/HomePage.tsx
   frontend-docs --init src/components/UserCard.tsx
   ```

3. Generate documentation:
   ```bash
   frontend-docs --src-dir ./src --output-dir ./docs
   ```

### Workflow for New Features

1. Document planned feature:
   ```bash
   # Create planned addition metadata
   frontend-docs --init-planned-addition src/features/NewFeaturePage.tsx
   ```

2. Generate documentation with planned features:
   ```bash
   frontend-docs --include-planned
   ```

3. Implement feature and move metadata to current:
   ```bash
   mv src-metadata/planned/additions/new-feature.json src-metadata/current/
   ```

## Atomic Design Best Practices

This tool now supports Atomic Design methodology with user-driven classification. Follow these guidelines for proper component organization:

### Atomic Design Levels

#### Atoms (Basic Elements)
- **Purpose**: Fundamental UI building blocks that cannot be broken down further
- **Examples**: ButtonUI, Badge, LoadingUI, form inputs
- **Characteristics**: Self-contained, no dependencies on other components, highly reusable

```json
{
  "id": "button-ui",
  "name": "ButtonUI",
  "moduleType": "Atom",
  "purpose": "Standardized button with consistent styling and behavior"
}
```

#### Molecules (Simple Groups)
- **Purpose**: Combinations of atoms that work together as a unit
- **Examples**: SideBarItemUI, NavDropDownUI, form groups, search bars
- **Characteristics**: Composed of atoms, single responsibility, reusable

```json
{
  "id": "side-bar-item-ui",
  "name": "SideBarItemUI",
  "moduleType": "Molecule",
  "purpose": "Interactive sidebar navigation item with accessibility features",
  "relationships": {
    "uses": ["button-ui", "badge"]
  }
}
```

#### Organisms (Complex Groups)
- **Purpose**: Complex UI components composed of molecules and/or atoms
- **Examples**: AppSideBarUI, data tables, complex forms, management interfaces
- **Characteristics**: Distinct sections of interface, composed of molecules/atoms

```json
{
  "id": "app-side-bar-ui",
  "name": "AppSideBarUI",
  "moduleType": "Organism",
  "purpose": "Application-level sidebar composing navigation sections",
  "relationships": {
    "uses": ["side-bar-item-ui", "side-bar-section-ui"]
  }
}
```

#### Templates (Page Layouts)
- **Purpose**: Layout components that provide structure for pages
- **Examples**: AppLayout, GenEdMasterScheduleLayout
- **Characteristics**: Define page structure, composition of organisms

```json
{
  "id": "app-layout",
  "name": "AppLayout",
  "moduleType": "Template",
  "purpose": "Root layout establishing application visual structure"
}
```

#### Pages (Complete Views)
- **Purpose**: Route-level components that represent complete user interfaces
- **Examples**: HomePage, LoginPage, SchoolYearsAdminPage
- **Characteristics**: Rendered by routes, compose templates/organisms, handle page logic

```json
{
  "id": "home-page",
  "name": "HomePage",
  "moduleType": "Page",
  "purpose": "Main landing page with welcome message and navigation",
  "relationships": {
    "uses": ["app-layout", "loading-ui"]
  }
}
```

### Core Principles

1. **User-Driven Documentation**: All decisions are made by users, not guessed by the tool
2. **Manual Classification**: Component detection and atomic level assignment are explicitly specified
3. **No Magic**: The tool validates and visualizes, but doesn't make assumptions about your architecture. ID suggestions are just that—suggestions that you can override
4. **Stable Organization**: Metadata mirrors source structure for stability

### Component Identification

#### ID Requirements
1. **Format**: Kebab-case (e.g., `sidebar-item`, `nav-dropdown`, `account-home-page`)
2. **Uniqueness**: IDs must be unique across the entire system
3. **Generation**: When initializing metadata, the tool suggests an ID based on the component filename converted to kebab-case
4. **Manual Override**: Users can override suggested IDs by editing the metadata file
5. **Validation**: System validates for:
   - Duplicate IDs (error)
   - Referenced IDs that don't exist (error)
   - IDs not in kebab-case (warning)

#### Classification Guidelines

- **Start Small**: When unsure, classify components at the lowest appropriate level
- **Atoms**: 2-5 child components max
- **Molecules**: 2-5 child components typically
- **Organisms**: Multiple molecules or 5+ components
- **Templates**: Page-level layout structures with `<Outlet/>` for nested routes
- **Pages**: Specific instances with real content, route endpoints

### Migration Strategy

#### For Existing Projects
1. **Manual Component Selection**: User identifies which files are UI components
2. **Metadata Creation**: For each selected component:
   - Tool creates basic metadata file template in mirrored location
   - User edits file to add ID, atomic level, relationships
3. **Validation**: Run validation to check all IDs are unique and references exist
4. **Documentation**: Generate design system docs

#### Metadata Initialization
```bash
# Initialize metadata for a component (creates template file)
frontend-docs --init src/common/sidebar/SideBarItemUI.tsx

# Creates: src-metadata/current/common/sidebar/SideBarItemUI.json
# With template content requiring user completion:
{
  "id": "sidebar-item-ui",  // Auto-suggested from filename (SideBarItemUI.tsx → sidebar-item-ui)
  "name": "SideBarItemUI",  // Extracted from filename
  "moduleType": "unknown",  // User must classify manually
  "filePath": "src/common/sidebar/SideBarItemUI.tsx",
  "purpose": "",            // User must complete
  "domain": "unknown",      // User must specify
  "relationships": {
    "uses": []             // User must define
  }
}
```

### Validation Rules

#### ID Validation
- **Uniqueness Check**: Error if duplicate IDs found
- **Format Check**: Warning if not in kebab-case
- **Reference Check**: Error if referenced ID doesn't exist

#### Metadata Validation
- **Required Fields**: ID, name, moduleType, filePath must be present
- **Type Validation**: moduleType must be valid AtomicModuleType
- **File Existence**: filePath must point to existing file

#### Relationship Validation
- **Circular Dependencies**: Warning for circular references
- **Orphaned Components**: Warning for components with no relationships
- **Missing References**: Error for IDs in relationships that don't exist

### Common Mistakes

- ❌ Classifying pages as "Atom" instead of "Page"
- ❌ Using duplicate IDs across components
- ❌ Referencing non-existent component IDs
- ❌ Over-complicating simple components (atoms classified as organisms)
- ❌ Using component names instead of IDs in relationships
- ❌ Auto-detecting components instead of manual metadata creation

Use `frontend-docs --validate` to catch these issues before generating documentation.

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests for new functionality
5. Ensure all tests pass: `npm test`
6. Submit a pull request

## License

MIT License - see LICENSE file for details.

## Support

- Report issues: [GitHub Issues](https://github.com/radleta/frontend-docs/issues)
- Documentation: See this README and inline code documentation