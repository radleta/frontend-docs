# Planned Changes Examples

This directory contains example files demonstrating how to use the frontend-docs tool's planned changes feature.

## Purpose

These examples show realistic use cases for planning frontend architecture changes before implementation. They are referenced in the `TUTORIAL-Planning-Frontend-Architecture-Changes.md` tutorial.

## Structure

```
examples/planned-changes/
├── planned/                      # Planned changes directory
│   ├── additions/                # Example planned new components
│   │   ├── atoms/
│   │   │   └── sped-status-badge.json        # Simple status indicator
│   │   ├── molecules/
│   │   │   └── sped-priority-selector.json   # Priority dropdown component
│   │   ├── organisms/
│   │   │   └── sped-schedule-manager.json    # Complex scheduling interface
│   │   └── pages/
│   │       └── sped-case-management-page.json # Full page component
│   └── modifications/            # Example planned component changes
│       ├── app-side-bar-ui.delta.json       # Add SPED navigation
│       └── button-ui.delta.json             # Enhance button variants
└── README.md                     # This file
```

## Usage

These examples demonstrate:

1. **Atomic Design Hierarchy**: From simple atoms to complex page components
2. **Realistic Dependencies**: How components reference each other
3. **Domain-Focused Planning**: SPED (Special Education) management features
4. **Delta Modifications**: How to plan changes to existing components

## Important Notes

- ⚠️ **These are examples only** - They represent fictional SPED management features
- 🎯 **SPED Domain**: Examples use Special Education as a realistic business domain
- 📚 **Tutorial Reference**: Used in the planning tutorial for hands-on learning
- 🔧 **Tool Demonstration**: Shows frontend-docs planned changes capabilities

## Using These Examples

1. **Study the Structure**: Examine how metadata is organized across atomic levels
2. **Follow the Tutorial**: Use these as reference when following the planning tutorial
3. **Adapt for Your Domain**: Use similar patterns for your own planned components
4. **Test the Tool**: Try generating documentation with `--include-planned` flag

## Related Documentation

- `../../TUTORIAL-Planning-Frontend-Architecture-Changes.md` - Complete tutorial
- `../../CLAUDE.md` - CLI command reference
- `../../SPEC-ATOMIC.md` - Metadata schema specifications
- `../../README.md` - Tool overview and usage