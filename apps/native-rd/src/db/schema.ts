/**
 * Evolu database schema for all core entities
 *
 * Maps to docs/architecture/data-model.md Iteration A
 * Follows ADR-0003 (Evolu sync layer) and ADR-0004 (ULID strategy)
 *
 * System columns (createdAt, updatedAt, isDeleted, ownerId) are auto-added by Evolu.
 * All IDs are ULIDs generated via id('TableName') branded types.
 * Soft-delete pattern used for CRDT sync compatibility.
 */
import {
  id,
  NonEmptyString1000,
  NonEmptyString,
  nullOr,
  DateIso,
  Int,
} from "@evolu/common";

/** Goal ULID identifier */
export const GoalId = id("Goal");
export type GoalId = typeof GoalId.Type;

/**
 * Goal status enum.
 * Values are pre-branded NonEmptyString1000 so consumers can use them directly
 * in Evolu inserts/updates and Kysely where-clauses without re-wrapping.
 */
export const GoalStatus = {
  active: NonEmptyString1000.orThrow("active"),
  completed: NonEmptyString1000.orThrow("completed"),
} as const;

/** Step ULID identifier */
export const StepId = id("Step");
export type StepId = typeof StepId.Type;

/**
 * Step status enum.
 * Values are pre-branded NonEmptyString1000 so consumers can use them directly
 * in Evolu inserts/updates and Kysely where-clauses without re-wrapping.
 *
 * `paused` ("set aside") is an additive value (#417): Evolu stores status as a
 * schemaless string, so existing `pending`/`completed` rows are unaffected and
 * no migration is needed — same pattern as the `parentStepId` column below.
 */
export const StepStatus = {
  pending: NonEmptyString1000.orThrow("pending"),
  paused: NonEmptyString1000.orThrow("paused"),
  completed: NonEmptyString1000.orThrow("completed"),
} as const;

/** Evidence ULID identifier */
export const EvidenceId = id("Evidence");
export type EvidenceId = typeof EvidenceId.Type;

/**
 * Evidence type enum
 * Supports multiple media types for documenting progress
 */
export const EvidenceType = {
  photo: "photo",
  text: "text",
  voice_memo: "voice_memo",
  video: "video",
  link: "link",
  file: "file",
} as const;

/** URI prefix for inline text evidence (text content stored in the URI field) */
export const TEXT_EVIDENCE_PREFIX = "content:text;";

/**
 * Maximum length (UTF-16 code units, i.e. JS `string.length`) of every
 * `NonEmptyString1000` column. Mirrors Evolu's `maxLength(1000)` brand so UI
 * inputs can cap themselves at what the column will actually accept; a schema
 * test pins this against the real validator.
 */
export const STRING_1000_MAX_LENGTH = 1000;

/**
 * Longest note body a text evidence row can hold. Text notes live in the
 * `uri` column behind {@link TEXT_EVIDENCE_PREFIX}, so the prefix eats into the
 * column's capacity — a UI that allowed the full 1000 characters produced
 * notes that `createEvidence` then rejected.
 */
export const TEXT_EVIDENCE_MAX_CONTENT_LENGTH =
  STRING_1000_MAX_LENGTH - TEXT_EVIDENCE_PREFIX.length;

/** Badge ULID identifier */
export const BadgeId = id("Badge");
export type BadgeId = typeof BadgeId.Type;

/** UserSettings ULID identifier */
export const UserSettingsId = id("UserSettings");
export type UserSettingsId = typeof UserSettingsId.Type;

/**
 * Evolu database schema
 *
 * All tables use ULID IDs and soft-delete pattern (isDeleted).
 * System columns (createdAt, updatedAt, isDeleted, ownerId) are auto-added.
 */
export const Schema = {
  /**
   * Goal table
   *
   * Represents a user's goal with optional steps, evidence, and badge.
   * Goals can be active or completed, with completion timestamp.
   */
  goal: {
    id: GoalId,
    title: NonEmptyString1000,
    description: nullOr(NonEmptyString1000),
    status: NonEmptyString1000, // 'active' | 'completed'
    completedAt: nullOr(DateIso),
    icon: nullOr(NonEmptyString1000), // Emoji or icon identifier
    color: nullOr(NonEmptyString1000), // Hex color code
    sortOrder: nullOr(Int), // Custom ordering
    design: nullOr(NonEmptyString), // BadgeDesign JSON — pre-bake source of truth; mirrors badge.design
    // Provenance: id of the code-defined template this goal was seeded from
    // (#593), null for a goal the user built by hand. Additive column: Evolu
    // reads existing rows as null, so no migration is needed. Free text, not a
    // branded id — templates are static code (`src/templates/`), not DB rows.
    templateId: nullOr(NonEmptyString1000),
  },

  /**
   * Step table
   *
   * Represents a step within a goal. Steps are ordered by ordinal.
   * Steps can be pending or completed, with completion timestamp.
   */
  step: {
    id: StepId,
    goalId: GoalId, // Foreign key to goal
    // Optional parent step for one-level sub-steps (#290). Additive column:
    // Evolu reads existing rows as null, so no migration is needed. Depth is
    // capped at one level — a step with a non-null parentStepId is a leaf.
    parentStepId: nullOr(StepId),
    title: NonEmptyString1000,
    // Optional longer text under the title: how to do the step, in the
    // author's words (#593). Additive column, same pattern as parentStepId.
    description: nullOr(NonEmptyString1000),
    ordinal: nullOr(Int), // Sibling-scoped ordering: top-level steps within the goal, sub-steps within their parent
    status: NonEmptyString1000, // 'pending' | 'paused' | 'completed'
    completedAt: nullOr(DateIso),
    plannedEvidenceTypes: nullOr(NonEmptyString1000), // JSON-encoded string[] of EvidenceType values, null = no evidence requirement
    // Step dependency + due-date metadata backing the timeline dependency/due-date
    // band (#454; "Set C · Set B" in the plan). All four
    // are additive columns: Evolu reads existing rows as null, so no migration
    // is needed — same pattern as `parentStepId` above.
    afterStepId: nullOr(StepId), // Intra-goal dependency: this step comes after the referenced sibling
    waitingOnLabel: nullOr(NonEmptyString1000), // Free-text external blocker label
    waitingOnExpectedAt: nullOr(DateIso), // Optional expected-resolution date for the external wait
    dueAt: nullOr(DateIso), // Due date
  },

  /**
   * Evidence table
   *
   * Flexible attachment of evidence to Goal OR Step (exactly one).
   * Supports multiple media types: photo, text, voice_memo, video, link, file.
   * Application must validate exactly one of goalId/stepId is set.
   */
  evidence: {
    id: EvidenceId,
    goalId: nullOr(GoalId), // Exactly one of goalId/stepId must be set
    stepId: nullOr(StepId), // Exactly one of goalId/stepId must be set
    type: NonEmptyString1000, // EvidenceType enum
    uri: NonEmptyString1000, // Local file path or URL
    description: nullOr(NonEmptyString1000), // Caption
    metadata: nullOr(NonEmptyString1000), // JSON string for additional data
  },

  /**
   * Badge table
   *
   * Stores OB3 Verifiable Credential for completed goals.
   * One badge per goal. Badge creation triggered by goal completion.
   * Credential is full OB3 JSON, imageUri is local path to baked badge image.
   */
  badge: {
    id: BadgeId,
    goalId: GoalId, // One badge per goal
    credential: NonEmptyString, // Full OB3 Verifiable Credential JSON (typically 1500-10000+ chars)
    imageUri: NonEmptyString1000, // Local file path to baked badge image
    design: nullOr(NonEmptyString), // BadgeDesign JSON — visual configuration for the badge designer
  },

  /**
   * UserSettings table
   *
   * Singleton table (one row per user/device) for app preferences.
   * All fields are optional and can be updated independently.
   */
  userSettings: {
    id: UserSettingsId,
    theme: nullOr(NonEmptyString1000), // Theme name
    density: nullOr(NonEmptyString1000), // 'compact' | 'default' | 'comfortable'
    animationPref: nullOr(NonEmptyString1000), // 'full' | 'reduced' | 'none'
    fontScale: nullOr(Int), // Integer percentage: 100 = default, 80-150 range
    keyId: nullOr(NonEmptyString1000), // UUID referencing Ed25519 keypair in SecureStore
    hasSeenWelcome: nullOr(Int), // 1 = seen, null = first launch
    // Retired (#525): backed the old Focus Mode MiniTimeline eye-toggle, removed
    // in #466. Nothing reads or writes it. The column stays because Evolu
    // schemas are additive and existing local DBs may still hold 1 values.
    focusTimelineHidden: nullOr(Int),
    // 1 = the Goals-screen tutorial offer was dismissed or the tutorial was
    // started; null = still offered. Never cleared, so the offer cannot come
    // back after the tutorial goal is completed or deleted.
    tutorialOfferHidden: nullOr(Int),
    // The goal pinned to the cockpit hero slot, or null for the #381 default
    // (most-recently-worked). A single nullable FK here — rather than a flag on
    // `goal` — makes "two goals pinned at once" structurally impossible (#396 D1).
    pinnedGoalId: nullOr(GoalId),
  },
};
