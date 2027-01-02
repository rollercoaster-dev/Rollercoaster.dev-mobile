/**
 * E2E-only fault injection for #720: makes the first step write of the New
 * Goal wizard fail once per JS runtime, so a Maestro run on a device can show
 * the step-write failure, tap Start Working again, and check that the retry
 * reuses the goal instead of creating a second one.
 *
 * Armed only in a development bundle (`__DEV__`, e.g. the dev client on an
 * emulator) AND when BOTH flags are set at bundle time:
 *   EXPO_PUBLIC_E2E_MODE=true EXPO_PUBLIC_E2E_FAIL_FIRST_STEP_WRITE=true
 * The `__DEV__` check is independent of the env flags: a production bundle
 * built with both flags by mistake still never fires, and Metro inlines
 * `__DEV__` as `false` there so the minifier drops the whole branch.
 * Expo also inlines `process.env.EXPO_PUBLIC_*`; keep the direct
 * `process.env.X` reads, since destructuring defeats that inlining.
 *
 * "Once" is per JS module lifetime, not per native app process: a JS reload
 * (dev menu reload, Metro `r`) re-evaluates this module and re-arms the fault.
 */

let consumed = false;

/** True exactly once per module lifetime when armed; false otherwise. */
export function consumeE2EStepWriteFault(): boolean {
  if (
    !__DEV__ ||
    process.env.EXPO_PUBLIC_E2E_MODE !== "true" ||
    process.env.EXPO_PUBLIC_E2E_FAIL_FIRST_STEP_WRITE !== "true" ||
    consumed
  ) {
    return false;
  }
  consumed = true;
  return true;
}

/** The error the injected failure reports, so it is recognisable in logs. */
export const E2E_STEP_WRITE_FAULT = {
  type: "E2EInjectedStepWriteFault",
} as const;
