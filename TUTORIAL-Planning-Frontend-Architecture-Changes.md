# Tutorial: Planning Frontend Architecture Changes

This tutorial demonstrates how to use the frontend-docs tool's planned changes feature to document and visualize future frontend components before implementation.

## Overview

The planned changes feature enables you to:
- Document future UI components and their relationships
- Plan modifications to existing components
- Generate unified documentation showing current and planned architecture
- Validate architectural decisions before implementation

## When to Use Planned Changes

Use planned changes when you need to:
- **Plan major feature additions** that involve multiple new components
- **Coordinate team development** by documenting upcoming work
- **Validate architectural decisions** before committing to implementation
- **Maintain documentation consistency** during iterative development
- **Communicate architecture changes** to stakeholders

## Tutorial Scenario

We'll plan a SPED (Special Education) management feature that includes:
- A new case management page
- Priority selection component
- Status indicator badges
- Modifications to existing navigation

## Step 1: Setting Up the Environment

First, ensure your frontend-docs tool is ready:

```bash
cd frontend-docs
npm install
npm run build
```

Verify the directory structure exists:
```bash
mkdir -p ../frontend/src-metadata/planned/{additions,modifications}
```

**Note**: This tutorial uses example files located in `examples/planned-changes/` within this frontend-docs project to demonstrate the feature.

## Step 2: Planning New Components

### 2.1 Create a Simple Atom Component

Plan a status badge component first:

```bash
node dist/cli.js --init-planned-addition src/sped/components/SpedStatusBadgeUI.tsx
```

This creates `frontend/src-metadata/planned/additions/sped/components/SpedStatusBadgeUI.json`. (You can see a complete example at `examples/planned-changes/additions/sped/components/sped-status-badge.json`). Edit it to add:

```json
{
  "id": "sped-status-badge-ui",
  "name": "SpedStatusBadgeUI",
  "moduleType": "Component",
  "purpose": "Visual status indicator for SPED cases with color coding",
  "domain": "SPED Management",
  "targetMilestone": "task-0009.02",
  "props": [
    {
      "name": "status",
      "type": "SpedCaseStatus",
      "required": true,
      "description": "Current SPED case status"
    }
  ],
  "businessRules": [
    "Use consistent color scheme for all status indicators",
    "Support accessibility with screen reader descriptions"
  ]
}
```

### 2.2 Create a Complex Molecule Component

Plan a priority selector that uses the status badge:

```bash
node dist/cli.js --init-planned-addition src/sped/components/SpedPrioritySelectorUI.tsx
```

Edit the generated metadata to establish relationships (see complete example at `examples/planned-changes/additions/sped/components/sped-priority-selector.json`):

```json
{
  "id": "sped-priority-selector-ui",
  "name": "SpedPrioritySelectorUI",
  "moduleType": "Component",
  "purpose": "Priority selection dropdown for SPED case management",
  "domain": "SPED Management",
  "targetMilestone": "task-0009.03",
  "dependencies": ["dropdown-ui", "sped-status-badge-ui"],
  "relationships": {
    "uses": [
      {
        "type": "Component",
        "name": "SpedStatusBadgeUI"
      }
    ]
  }
}
```

### 2.3 Create a Page Component

Plan the main page that orchestrates these components:

```bash
node dist/cli.js --init-planned-addition src/sped/pages/SpedCaseManagementPage.tsx
```

Define the page with routing and navigation (see complete example at `examples/planned-changes/additions/sped/pages/sped-case-management-page.json`):

```json
{
  "id": "sped-case-management-page",
  "name": "SpedCaseManagementPage",
  "moduleType": "Page",
  "purpose": "Main dashboard for SPED case management",
  "domain": "SPED Management",
  "targetMilestone": "task-0009.01",
  "relationships": {
    "uses": [
      {
        "type": "Component",
        "name": "SpedPrioritySelectorUI"
      },
      {
        "type": "Component",
        "name": "SpedStatusBadgeUI"
      }
    ],
    "renderedBy": [
      {
        "type": "Route",
        "path": "/sped/cases",
        "parentLayout": "AppLayout"
      }
    ]
  }
}
```

## Step 3: Planning Modifications to Existing Components

### 3.1 Modify Navigation

Plan to add SPED navigation to the existing sidebar:

```bash
node dist/cli.js --init-planned-modification app-side-bar-ui
```

This creates a delta file. Edit `planned/modifications/app-side-bar-ui.delta.json` (see complete example at `examples/planned-changes/modifications/app-side-bar-ui.delta.json`):

```json
{
  "targetModule": "app-side-bar-ui",
  "targetMilestone": "task-0009.01",
  "rationale": "Add SPED navigation section for coordinators",
  "additions": {
    "navigation": {
      "spedCases": {
        "type": "Link",
        "targetModule": "sped-case-management-page",
        "description": "Navigate to SPED case dashboard",
        "permissions": ["sped-coordinator"]
      }
    }
  },
  "modifications": {
    "businessRules": {
      "operation": "append",
      "value": [
        "Show SPED section only for authorized users"
      ]
    }
  }
}
```

## Step 4: Generating Documentation with Planned Changes

### 4.1 Generate Current Documentation

First, see the current state without planned changes:

```bash
node dist/cli.js --src-dir ../frontend/src --metadata-dir ../frontend/src-metadata --output-dir ./output/current
```

### 4.2 Generate with Planned Changes

Now include your planned architecture:

```bash
node dist/cli.js --src-dir ../frontend/src --metadata-dir ../frontend/src-metadata --output-dir ./output/planned --include-planned
```

Compare the two outputs:
- **Current**: Shows only existing components
- **Planned**: Shows existing components plus your planned additions and modifications

### 4.3 Examine the Visual Differences

In the planned documentation, look for:
- **Dashed borders** around planned components in ERD diagrams
- **[PLANNED]** labels in component lists
- **Dotted arrows** for planned navigation flows
- **Delta indicators** (△) for modified components
- **Legend** explaining visual conventions

## Step 5: Validation and Iteration

### 5.1 Validate Your Architecture

Review the generated documentation to check:
- Are component relationships logical?
- Do navigation flows make sense?
- Are there any missing dependencies?
- Does the planned architecture align with business requirements?

### 5.2 Iterate on Your Plan

Modify the JSON files based on your review:

```bash
# Edit planned addition
nano ../frontend/src-metadata/planned/additions/sped/pages/SpedCaseManagementPage.json

# Regenerate documentation
node dist/cli.js --src-dir ../frontend/src --metadata-dir ../frontend/src-metadata --output-dir ./output/planned --include-planned
```

### 5.3 Share with Your Team

The generated documentation serves as:
- **Architecture review material** for team discussions
- **Implementation specifications** for developers
- **Progress tracking** against milestones
- **Stakeholder communication** for planned features

## Step 6: Implementation and Transition

### 6.1 Implement Planned Components

As you build each component:
1. Follow the specifications in your planned metadata
2. Create the actual component files
3. Run the metadata initialization for the real files:

```bash
node dist/cli.js --init src/sped/components/SpedStatusBadgeUI.tsx
```

### 6.2 Update Current Metadata

Move information from planned to current metadata:
- Copy relevant details from planned addition JSON
- Update with actual implementation details
- Remove the planned file once implemented

### 6.3 Apply Modifications

For delta files:
1. Apply the changes to the target component
2. Update the current metadata file with the modifications
3. Remove the delta file once applied

## Advanced Patterns

### Milestone-Based Planning

Organize planned changes by milestones:
```json
{
  "targetMilestone": "task-0009.01",
  "dependencies": ["task-0008.completion"]
}
```

### Complex Dependency Management

Plan components that depend on other planned components:
```json
{
  "dependencies": ["sped-status-badge-ui", "dropdown-ui"],
  "relationships": {
    "uses": [
      {
        "type": "Component",
        "name": "SpedStatusBadgeUI"
      }
    ]
  }
}
```

### Permission-Based Architecture

Plan components with role-based access:
```json
{
  "metadata": {
    "accessLevel": "sped-coordinator",
    "permissions": ["read-sped-cases", "modify-priorities"]
  }
}
```

## Best Practices

1. **Start Small**: Begin with simple components before planning complex organisms
2. **Validate Dependencies**: Ensure planned components reference real or other planned modules
3. **Use Realistic Milestones**: Tie planned changes to actual development tasks
4. **Keep Documentation Current**: Remove planned files as you implement components
5. **Review Regularly**: Regenerate documentation frequently to catch issues early
6. **Collaborate**: Share planned documentation with team members for feedback

## Troubleshooting

### Common Issues

**Q: CLI commands fail with validation errors**
A: Check that file paths end with proper extensions (.tsx, .ts) and module IDs use kebab-case

**Q: Planned components don't appear in documentation**
A: Ensure you're using the `--include-planned` flag when generating documentation

**Q: Delta modifications aren't applied**
A: Verify the `targetModule` ID exactly matches an existing component's ID

**Q: Relationships show errors**
A: Check that referenced components exist in current metadata or planned additions

### Getting Help

- Review `CLAUDE.md` for complete command reference
- Check `SPEC-ATOMIC.md` for metadata schema details
- Examine example files in `examples/planned-changes/` directory
- Use `--validate` flag to check metadata without generating docs

## Conclusion

The planned changes feature transforms frontend architecture planning from abstract discussions into concrete, visual documentation. By documenting your architectural intentions before implementation, you can:

- Catch design issues early
- Coordinate team development effectively
- Maintain clear architectural documentation
- Communicate changes to stakeholders
- Track implementation progress against plans

Start with simple examples like this tutorial, then apply the patterns to your own frontend architecture planning needs.