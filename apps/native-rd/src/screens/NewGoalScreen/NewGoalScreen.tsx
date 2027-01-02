/**
 * NewGoalScreen — the `NewGoal` route's container ([Integrate] #444, Epic #384).
 *
 * Mounts the storied NewGoalWizard (#443/#462/#464/#465/#482) as-is and supplies
 * the three things Storybook couldn't: real navigation, real Evolu writes, and
 * real i18n for its copy props. No wizard internals are touched (D6) — the step
 * list lives in `useNewGoalSteps`, the copy in `newGoalWizardCopy`.
 *
 * The whole flow — goal title, first step, and the full build list — is **local
 * React state**. Nothing is written to Evolu until "Start Working" on the ready
 * step, which persists the goal, its steps and their sub-steps in one batch
 * (D2). Leaving an unfinished wizard requires an explicit discard decision;
 * the confirmation does not persist an orphan goal, and discarding after a
 * failed partial save soft-deletes the goal that save left behind (#720).
 */
import React, { useRef, useState } from "react";
import { Alert, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useTranslation } from "react-i18next";
import {
  NewGoalWizard,
  type NewGoalWizardStep,
} from "../../components/NewGoalWizard";
import {
  createGoal,
  createStep,
  createSubStep,
  deleteGoal,
  deleteStep,
  EvidenceType,
  updateGoal,
  type GoalId,
  type StepId,
} from "../../db";
import { reportError } from "../../services/sentry-report";
import { runEvoluMutation } from "../../utils/evoluMutation";
import {
  consumeE2EStepWriteFault,
  E2E_STEP_WRITE_FAULT,
} from "../../dev/e2eStepWriteFault";
import { useUnsavedExitGuard } from "../../hooks/useUnsavedExitGuard";
import type { GoalsStackParamList } from "../../navigation/types";
import { newGoalWizardCopy } from "./newGoalWizardCopy";
import { buildStepRowCopy } from "../EditModeScreen/editGoalCopy";
import { useNewGoalSteps } from "./useNewGoalSteps";
import { styles } from "./NewGoalScreen.styles";

/**
 * Linear forward transitions, mirroring NewGoalWizard's own STEP_ORDER (which
 * isn't exported). `ready` has no successor — its footer CTA is Start Working,
 * not Next — so the map bottoms out rather than wrapping.
 */
const NEXT_STEP: Record<NewGoalWizardStep, NewGoalWizardStep | undefined> = {
  name: "step",
  step: "build",
  build: "ready",
  ready: undefined,
};

export function NewGoalScreen() {
  const navigation =
    useNavigation<NativeStackNavigationProp<GoalsStackParamList, "NewGoal">>();
  const { t } = useTranslation(["newGoal", "common"]);
  // The build step renders Edit Goal's own rows, so their screen-reader labels
  // come from the same editGoal keys as on Edit Goal (#548).
  const { t: tEditGoal } = useTranslation(["editGoal", "common"]);

  /**
   * Visited-screens stack with the current step on top — one state, not a
   * `currentStep` plus a separate history, so a double-tapped Back or Next can
   * never read a stale half of the pair and drop a transition. It's a stack
   * rather than a flat index into NEXT_STEP because quick-add jumps
   * name → build, and the back arrow has to return to *name*, not to the
   * skipped first-step screen.
   */
  const [stack, setStack] = useState<NewGoalWizardStep[]>(["name"]);
  const currentStep = stack[stack.length - 1];
  const [goalTitle, setGoalTitle] = useState("");
  const [addStepDraft, setAddStepDraft] = useState("");
  const [evidencePickerOpen, setEvidencePickerOpen] = useState(false);
  const { steps, stepProps } = useNewGoalSteps();

  /**
   * The goal a failed Start Working attempt left behind (#720), plus the step
   * rows it got through, in insertion order (each parent before its children).
   * See handleStartWorking.
   */
  const persistedRef = useRef<{
    goalId: GoalId;
    title: string;
    stepIds: StepId[];
  } | null>(null);
  // Mirrors `persistedRef` as state so the exit guard re-renders with the
  // cleanup hook; a pristine Discard keeps the guard's synchronous path.
  const [hasLeftoverGoal, setHasLeftoverGoal] = useState(false);

  /**
   * Discard after a partial save soft-deletes the leftover goal, the same
   * single write Goals and Edit Goal use to delete one, so it doesn't linger
   * as an active goal the user chose to throw away. Best-effort: the guard
   * leaves either way once the user chose Discard, so a failure is reported.
   */
  function discardPersistedGoal() {
    const persisted = persistedRef.current;
    if (!persisted) return;
    const ok = runEvoluMutation(
      () => deleteGoal(persisted.goalId),
      (error) => reportError(error, { area: "goal.mutate", kind: "delete" }),
    );
    if (ok) persistedRef.current = null;
  }

  const { requestExit, exitAfterSave } = useUnsavedExitGuard({
    onDiscard: hasLeftoverGoal ? discardPersistedGoal : undefined,
    // A leftover goal counts on its own, so clearing the draft can't skip the
    // prompt and its cleanup.
    isDirty:
      hasLeftoverGoal ||
      goalTitle.length > 0 ||
      addStepDraft.length > 0 ||
      steps.length > 0 ||
      stepProps.plannedEvidenceType !== EvidenceType.text,
    copy: {
      title: t("common:unsavedChanges.title"),
      message: t("common:unsavedChanges.message"),
      keep: t("common:unsavedChanges.keep"),
      discard: t("common:unsavedChanges.discard"),
    },
  });

  function handleNext() {
    // "I'm ready" commits any step still in the add row. Otherwise the ready
    // summary and Start Working would silently omit text the user just typed.
    if (currentStep === "build" && addStepDraft.trim()) {
      stepProps.onAddStep?.(addStepDraft.trim());
      setAddStepDraft("");
    }
    setStack((prev) => {
      const next = NEXT_STEP[prev[prev.length - 1]];
      return next ? [...prev, next] : prev;
    });
  }

  /** Quiet fast path: straight to the build list, `steps` untouched (D5). */
  function handleQuickAdd() {
    setStack((prev) => [...prev, "build"]);
  }

  function handleBack() {
    setStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
  }

  function reportCreateFailure(error: unknown) {
    reportError(error, { area: "goal.mutate", kind: "create" });
    Alert.alert(
      t("newGoal:errors.createFailedTitle"),
      t("newGoal:errors.createFailedMessage"),
    );
  }

  /**
   * Sends the user back to step 1 for the one field the wizard can't do without.
   * Reachable because quick add is a *quiet* fast path — it skips the first-step
   * screen without gating on the title the way the Next button does — so the
   * ready step can be reached with the title still blank. Without this, Start
   * Working would hand "" to createGoal, whose validation guard throws, and the
   * user would get the generic create-failed alert (plus a Sentry report) for
   * what is really an empty field on a screen they can still get to.
   */
  function returnToNameStep() {
    setStack(["name"]);
    Alert.alert(
      t("newGoal:errors.missingTitleTitle"),
      t("newGoal:errors.missingTitleMessage"),
    );
  }

  /**
   * Persists the whole wizard in one pass: the goal, then each build-list step
   * with its ordinal + planned evidence, then each of that step's sub-steps with
   * `parentStepId` set. Every row is created complete — never title-only then
   * patched.
   *
   * Evolu reports a failed write two ways (a throw from db/queries.ts's
   * validation guards, and a `{ ok: false }` Result from the engine), so both
   * are handled; the batch stops at the first failure and stays on the ready
   * step with the draft intact.
   *
   * The mutation layer has no transaction to roll back with, so a failure after
   * createGoal leaves the goal row behind. `persistedRef` remembers it, and a
   * retry reuses that goal instead of creating a second one (#720): it syncs
   * the title if the user edited it, soft-deletes the step rows the failed
   * attempt got through, and re-inserts the current draft's steps.
   */
  function handleStartWorking() {
    if (!goalTitle.trim()) return returnToNameStep();
    try {
      let persisted = persistedRef.current;
      if (!persisted) {
        const goalResult = createGoal(goalTitle);
        if (!goalResult.ok) return reportCreateFailure(goalResult.error);
        persisted = {
          goalId: goalResult.value.id as GoalId,
          title: goalTitle.trim(),
          stepIds: [],
        };
        persistedRef.current = persisted;
        setHasLeftoverGoal(true);
      } else {
        if (persisted.title !== goalTitle.trim()) {
          const updateResult = updateGoal(persisted.goalId, {
            title: goalTitle,
          });
          if (!updateResult.ok) return reportCreateFailure(updateResult.error);
          persisted.title = goalTitle.trim();
        }
        // Drop the failed attempt's partial rows, newest first so sub-steps go
        // before their parent: a failure part-way never leaves a live sub-step
        // under a deleted parent. A row stays tracked until its delete
        // succeeds, so a failure here is retried next time too.
        while (persisted.stepIds.length > 0) {
          const lastId = persisted.stepIds[persisted.stepIds.length - 1];
          const deleteResult = deleteStep(lastId);
          if (!deleteResult.ok) return reportCreateFailure(deleteResult.error);
          persisted.stepIds.pop();
        }
      }
      const { goalId, stepIds } = persisted;

      for (const [index, step] of steps.entries()) {
        // E2E-only (#720): no-op unless both E2E flags are set; see the module.
        if (consumeE2EStepWriteFault()) {
          return reportCreateFailure(E2E_STEP_WRITE_FAULT);
        }
        const stepResult = createStep(
          goalId,
          step.title,
          index,
          step.plannedEvidenceTypes,
        );
        if (!stepResult.ok) return reportCreateFailure(stepResult.error);
        const parentStepId = stepResult.value.id as StepId;
        stepIds.push(parentStepId);

        for (const [subIndex, sub] of (step.subSteps ?? []).entries()) {
          const subResult = createSubStep(
            goalId,
            parentStepId,
            sub.title,
            subIndex,
            sub.plannedEvidenceTypes,
          );
          if (!subResult.ok) return reportCreateFailure(subResult.error);
          stepIds.push(subResult.value.id as StepId);
        }
      }

      // replace, not navigate: back from Focus Mode returns to the Goals list,
      // never into a stale wizard whose goal already exists (D7).
      exitAfterSave(() => navigation.replace("FocusMode", { goalId }));
    } catch (error) {
      reportCreateFailure(error);
    }
  }

  return (
    <View style={styles.container}>
      <NewGoalWizard
        currentStep={currentStep}
        goalTitle={goalTitle}
        onGoalTitleChange={setGoalTitle}
        addStepDraft={addStepDraft}
        onAddStepDraftChange={setAddStepDraft}
        stepCount={steps.length}
        onBack={handleBack}
        onClose={requestExit}
        onNext={handleNext}
        onQuickAdd={handleQuickAdd}
        onStartWorking={handleStartWorking}
        evidencePickerOpen={evidencePickerOpen}
        onOpenEvidencePicker={() => setEvidencePickerOpen(true)}
        onCloseEvidencePicker={() => setEvidencePickerOpen(false)}
        {...stepProps}
        {...newGoalWizardCopy(t)}
        {...buildStepRowCopy(tEditGoal)}
      />
    </View>
  );
}
