# Atomic Design Documentation Output

This directory contains generated frontend documentation from the `frontend-docs` CLI tool using Atomic Design methodology with manual component classification.

## Generated Files

- **atomic-design-documentation.md**: Main documentation with component inventory organized by Atomic Design levels, relationship diagrams, and reuse metrics
- **validation-report.md**: Issues found during metadata validation (generated when validation errors exist)

## Content Structure

### Component Statistics
Shows total components by Atomic Design level:
- **Atoms**: Basic building blocks (buttons, inputs, guards)
- **Molecules**: Simple combinations of atoms (forms, navigation items)
- **Organisms**: Complex UI sections (tables, management interfaces, sidebars)
- **Templates**: Page layout structures (app layouts, feature-specific layouts)
- **Pages**: Complete views with real content (route-rendered components)

Includes reuse metrics showing most-used and unused components.

### Component Inventory
Complete inventory organized by Atomic Design levels with:
- Unique component ID (kebab-case format)
- Component name and purpose description
- File path location
- Atomic classification level
- Current status (✅ Current or 🔄 Planned)

### Visualization Diagrams (Mermaid)
- **Component Entity Relationship**: Shows how components connect with composition lines and dependency relationships
- **Component Hierarchy**: Bottom-up composition hierarchy following Atomic Design principles
- **Navigation Flow**: User navigation paths between pages with programmatic and declarative routes

## Reading the Generated Documentation

### Component Inventory Tables
Each atomic level contains a table with these columns:
- **ID**: Unique kebab-case identifier used in relationships
- **Name**: Component class/function name
- **Description**: Purpose and responsibility (may be truncated with "...")
- **File Path**: Location in source code relative to `src/`
- **Status**: ✅ Current (existing) or 🔄 Planned (future components)

### Understanding Reuse Metrics
- **Most Reused Components**: Highly reusable atoms/molecules (ideal for design system)
- **Unused Components**: Potential candidates for cleanup or refactoring
- **Dependency Patterns**: How components compose from simple to complex

### Visualization Diagrams
- **Component Entity Relationship**: Shows "uses" dependencies between components
- **Component Hierarchy**: Bottom-up composition following Atomic Design
- **Navigation Flow**: User paths between pages and programmatic navigation

**Planned components** appear with dashed borders and [PLANNED] indicators.

### Atomic Design Classification
Components are organized into five levels:
- **Atoms**: Basic building blocks (buttons, guards, loaders)
- **Molecules**: Simple combinations (forms, navigation items)
- **Organisms**: Complex UI sections (tables, management interfaces)
- **Templates**: Page layouts with placeholders
- **Pages**: Complete views rendered by routes

This hierarchy helps understand component complexity and reusability.

## Using the Documentation

### Common Use Cases
- **Finding Dependencies**: Look up a component ID in the inventory to see what it uses
- **Impact Analysis**: Check reuse metrics to understand what depends on a component before changes
- **Architecture Overview**: Use hierarchy diagrams to understand system composition
- **Dead Code Identification**: Review unused components for cleanup opportunities

### Updating Documentation
- **When to Regenerate**: After adding components, changing relationships, or updating metadata
- **Commands**: Use generation commands appropriate for your project setup
- **Planned Changes**: Add `--include-planned` to see future architecture

For metadata creation and editing, see `src-metadata/CLAUDE.md`.