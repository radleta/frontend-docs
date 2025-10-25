import { z } from 'zod';

// Atomic design module types
export const AtomicModuleTypeSchema = z.enum(['Atom', 'Molecule', 'Organism', 'Template', 'Page']);

// Base schemas for relationships (updated for atomic design)
export const RelationshipItemSchema = z.object({
  type: z.string(),
  name: z.string(),
});

export const RouteRelationshipSchema = z.object({
  type: z.literal('Route'),
  path: z.string(),
  isIndex: z.boolean().optional(),
  parentLayout: z.string().optional(),
});

export const RelationshipsSchema = z.object({
  uses: z.array(z.string()).optional(), // Component IDs this uses (manually maintained)
  renderedBy: z.array(RouteRelationshipSchema).optional(),
});

// Navigation schemas (updated for atomic design)
export const NavigationSchema = z.object({
  linksTo: z.array(z.string()).optional(), // Page IDs this navigates to (manually maintained)
});

export const NavigationItemSchema = z.object({
  type: z.enum(['Link', 'Programmatic']),
  targetModule: z.string(),
  description: z.string(),
});

// Current module metadata schema (aligned with SPEC-ATOMIC.md)
export const CurrentModuleMetadataSchema = z.object({
  id: z.string(), // User-defined kebab-case identifier
  name: z.string(),
  moduleType: AtomicModuleTypeSchema, // Use atomic design types
  filePath: z.string(), // Current file location
  purpose: z.string().optional(),
  domain: z.string().optional(),
  relationships: RelationshipsSchema.optional(),
  navigation: NavigationSchema.optional(),
  businessRules: z.array(z.string()).optional(),
  metadata: z.object({
    stability: z.enum(['stable', 'experimental', 'deprecated']).optional(),
  }).optional(),
});

// Component-specific schemas
export const ComponentPropSchema = z.object({
  name: z.string(),
  type: z.string(),
  required: z.boolean().default(false),
  description: z.string().optional(),
  defaultValue: z.string().optional(),
});

export const HookReturnSchema = z.object({
  type: z.string(),
  description: z.string(),
});

// Planned additions schema
export const PlannedAdditionMetadataSchema = CurrentModuleMetadataSchema.extend({
  targetMilestone: z.string(),
  props: z.array(ComponentPropSchema).optional(),
  returns: HookReturnSchema.optional(),
  dependencies: z.array(z.string()).optional(),
});

// Planned modifications schema
export const PlannedModificationMetadataSchema = z.object({
  targetModule: z.string(),
  targetMilestone: z.string(),
  rationale: z.string(),
  additions: z.record(z.any()).optional(),
  modifications: z.record(z.any()).optional(),
  removals: z.record(z.any()).optional(),
});

// Collection schemas for metadata files
export const CurrentMetadataCollectionSchema = z.record(CurrentModuleMetadataSchema);
export const PlannedAdditionsCollectionSchema = z.record(PlannedAdditionMetadataSchema);
export const PlannedModificationsCollectionSchema = z.record(PlannedModificationMetadataSchema);

// Type exports
export type AtomicModuleType = z.infer<typeof AtomicModuleTypeSchema>;
export type RelationshipItem = z.infer<typeof RelationshipItemSchema>;
export type RouteRelationship = z.infer<typeof RouteRelationshipSchema>;
export type Relationships = z.infer<typeof RelationshipsSchema>;
export type Navigation = z.infer<typeof NavigationSchema>;
export type NavigationItem = z.infer<typeof NavigationItemSchema>;
export type CurrentModuleMetadata = z.infer<typeof CurrentModuleMetadataSchema>;
export type ComponentProp = z.infer<typeof ComponentPropSchema>;
export type HookReturn = z.infer<typeof HookReturnSchema>;
export type PlannedAdditionMetadata = z.infer<typeof PlannedAdditionMetadataSchema>;
export type PlannedModificationMetadata = z.infer<typeof PlannedModificationMetadataSchema>;
export type CurrentMetadataCollection = z.infer<typeof CurrentMetadataCollectionSchema>;
export type PlannedAdditionsCollection = z.infer<typeof PlannedAdditionsCollectionSchema>;
export type PlannedModificationsCollection = z.infer<typeof PlannedModificationsCollectionSchema>;

// Validation functions
export function validateCurrentMetadata(data: unknown): CurrentModuleMetadata {
  return CurrentModuleMetadataSchema.parse(data);
}

export function validatePlannedAddition(data: unknown): PlannedAdditionMetadata {
  return PlannedAdditionMetadataSchema.parse(data);
}

export function validatePlannedModification(data: unknown): PlannedModificationMetadata {
  return PlannedModificationMetadataSchema.parse(data);
}

export function validateCurrentCollection(data: unknown): CurrentMetadataCollection {
  return CurrentMetadataCollectionSchema.parse(data);
}

export function validatePlannedAdditionsCollection(data: unknown): PlannedAdditionsCollection {
  return PlannedAdditionsCollectionSchema.parse(data);
}

export function validatePlannedModificationsCollection(data: unknown): PlannedModificationsCollection {
  return PlannedModificationsCollectionSchema.parse(data);
}

// Schema type guards
export function isCurrentMetadata(data: unknown): data is CurrentModuleMetadata {
  const parseResult = CurrentModuleMetadataSchema.safeParse(data);
  if (!parseResult.success) return false;

  // Must not have targetMilestone to be current metadata only
  return !(typeof data === 'object' && data !== null && 'targetMilestone' in data);
}

export function isPlannedAddition(data: unknown): data is PlannedAdditionMetadata {
  const parseResult = PlannedAdditionMetadataSchema.safeParse(data);
  if (!parseResult.success) return false;

  // Must have targetMilestone and not have targetModule
  return (typeof data === 'object' && data !== null && 'targetMilestone' in data && !('targetModule' in data));
}

export function isPlannedModification(data: unknown): data is PlannedModificationMetadata {
  const parseResult = PlannedModificationMetadataSchema.safeParse(data);
  if (!parseResult.success) return false;

  // Must have targetModule
  return (typeof data === 'object' && data !== null && 'targetModule' in data);
}

// Default values (updated for atomic design)
export function createDefaultCurrentMetadata(
  id: string,
  name: string,
  moduleType: AtomicModuleType,
  filePath: string,
  purpose?: string,
  domain?: string
): CurrentModuleMetadata {
  return {
    id,
    name,
    moduleType,
    filePath,
    purpose: purpose || '',
    domain: domain || 'unknown',
  };
}

export function createDefaultPlannedAddition(
  id: string,
  name: string,
  moduleType: AtomicModuleType,
  filePath: string,
  targetMilestone: string,
  purpose?: string,
  domain?: string
): PlannedAdditionMetadata {
  return {
    id,
    name,
    moduleType,
    filePath,
    targetMilestone,
    purpose: purpose || '',
    domain: domain || 'unknown',
  };
}

export function createDefaultPlannedModification(
  targetModule: string,
  targetMilestone: string
): PlannedModificationMetadata {
  return {
    targetModule,
    targetMilestone,
    rationale: 'TODO: Describe the reason for this modification and what it will accomplish',
    additions: {},
    modifications: {},
    removals: {},
  };
}