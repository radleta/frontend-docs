# Frontend Metadata Structure

This directory contains human-written metadata that enriches automatically discovered frontend modules.

## Directory Structure

Metadata organization mirrors `frontend/src/` structure exactly by domain:

```
src-metadata/
├── current/                    # Current component metadata (mirrors src/)
│   ├── accounts/              # Account management domain
│   │   ├── invitations/      # Subdomain features
│   │   ├── users/
│   │   └── [other]/
│   ├── auth/                 # Authentication domain
│   ├── common/               # Shared components
│   │   ├── sidebar/
│   │   ├── button/
│   │   └── [other]/
│   └── [your domains]/       # Project-specific domains
└── planned/                   # Future architecture
    ├── additions/            # New components (mirrors domain structure)
    │   ├── accounts/
    │   ├── common/
    │   └── [domains]/
    └── modifications/        # Delta files for existing components
        └── *.delta.json     # Must use .delta.json extension
```

## Schema Quick Reference

### Current Module Metadata (`current/*.json`)

```typescript
{
  id: string                              // Required: unique kebab-case identifier
  name: string                            // Required: component name
  moduleType: AtomicModuleType            // Required: "Atom" | "Molecule" | "Organism" | "Template" | "Page"
  filePath: string                        // Required: relative path from src/
  purpose?: string                        // Component responsibility description
  domain?: string                         // Feature domain (accounts, auth, common, etc.)
  relationships?: {
    uses?: string[]                       // Component IDs this component uses
  }
  navigation?: {
    linksTo?: string[]                    // Page IDs this page navigates to
  }
  businessRules?: string[]                // Key behaviors and constraints
  metadata?: {
    stability?: "stable" | "experimental" | "deprecated"
  }
}
```

### Planned Addition Metadata (`planned/additions/*.json`)

Extends current schema for future components:

```typescript
{
  // All fields from current metadata, plus:
  targetMilestone: string                 // Required: associated task/milestone
  dependencies?: string[]                 // Component IDs this will depend on
  props?: Array<{                         // For components: expected props
    name: string
    type: string
    required?: boolean
    description?: string
  }>
  returns?: {                            // For hooks: return value structure
    type: string
    description: string
  }
}
```

### Planned Modification Metadata (`planned/modifications/*.delta.json`)

Delta files modify existing components. **Must use `.delta.json` extension**.

```typescript
{
  targetModule: string                    // Required: ID of component to modify
  targetMilestone: string                 // Required: associated task/milestone
  rationale: string                       // Required: reason for change
  additions?: {                           // Add new properties
    businessRules?: string[]              // Append to existing array
    relationships?: { uses?: string[] }   // Append to existing relationships
    [field]: any                          // Add any new field
  }
  modifications?: {                       // Replace existing properties
    purpose?: string                      // Replace entire field value
    domain?: string                       // Replace entire field value
    [field]: any                          // Replace any existing field
  }
  removals?: {                           // Remove existing properties
    businessRules?: number[]             // Remove array items by index
    relationships?: { uses?: string[] }  // Remove specific relationship IDs
    [field]: true                        // Remove entire field
  }
}
```

**Operations Order**: removals → modifications → additions

## Atomic Design Levels

- **Atom**: Basic building blocks (ButtonUI, LoadingUI, guards)
- **Molecule**: Simple combinations of atoms (forms, navigation items)
- **Organism**: Complex UI sections (tables, management interfaces)
- **Template**: Page layout structures (layouts with placeholders)
- **Page**: Complete views with real content (route-rendered components)

**Classification**: Manual assignment required. Components start as `moduleType: "unknown"`.

## Relationship Patterns

- **uses**: This module depends on another module
- **renderedBy**: How this Page/Layout appears in routing
- **navigation**: User actions that trigger navigation from this module

## Working with Metadata

- Create metadata files using `./frontend-docs.sh --init <file>` (from project root)
- Validate with `./frontend-docs.sh --validate --src-dir ./frontend/src`
- Generate docs with `./frontend-docs.sh --src-dir ./frontend/src`

## Examples

### Current Component
```json
{
  "id": "user-profile-page",
  "name": "UserProfilePage",
  "moduleType": "Page",
  "filePath": "src/users/UserProfilePage.tsx",
  "purpose": "User profile display and editing interface",
  "domain": "users",
  "relationships": { "uses": ["button-ui", "form-input"] },
  "businessRules": ["Requires authentication"]
}
```

### Planned Addition
```json
{
  "id": "settings-form",
  "name": "SettingsForm",
  "moduleType": "Organism",
  "filePath": "src/settings/SettingsForm.tsx",
  "purpose": "User settings configuration form",
  "domain": "settings",
  "targetMilestone": "v2.1.0",
  "relationships": { "uses": ["form-input", "button-ui"] }
}
```

### Planned Modification (profile-enhancement.delta.json)
```json
{
  "targetModule": "user-profile-page",
  "targetMilestone": "v2.0.1",
  "rationale": "Add avatar upload functionality",
  "additions": {
    "relationships": { "uses": ["avatar-upload"] },
    "businessRules": ["Supports image files up to 5MB"]
  },
  "modifications": {
    "purpose": "Enhanced user profile with avatar upload"
  }
}
```