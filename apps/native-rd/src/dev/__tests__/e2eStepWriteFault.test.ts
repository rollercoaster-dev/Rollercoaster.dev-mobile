const FLAGS = ["EXPO_PUBLIC_E2E_MODE", "EXPO_PUBLIC_E2E_FAIL_FIRST_STEP_WRITE"];
const original = FLAGS.map((key) => process.env[key]);

/** A fresh module instance, so each case starts with the fault unconsumed. */
function loadInjector(): () => boolean {
  let consume!: () => boolean;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- fresh module per case
    consume = require("../e2eStepWriteFault").consumeE2EStepWriteFault;
  });
  return consume;
}

function setFlags(e2e: string | undefined, fault: string | undefined) {
  [e2e, fault].forEach((value, i) => {
    if (value === undefined) delete process.env[FLAGS[i]];
    else process.env[FLAGS[i]] = value;
  });
}

const originalDev = __DEV__;

/** `__DEV__` is declared as a global const, so it is not on `typeof globalThis`. */
function setDev(value: boolean) {
  (globalThis as typeof globalThis & { __DEV__: boolean }).__DEV__ = value;
}

afterEach(() => {
  setFlags(original[0], original[1]);
  setDev(originalDev);
});

describe("consumeE2EStepWriteFault", () => {
  it("fires exactly once per module lifetime when both flags are set", () => {
    setFlags("true", "true");
    const consume = loadInjector();
    expect(consume()).toBe(true);
    expect(consume()).toBe(false);
    expect(consume()).toBe(false);
  });

  it.each([
    ["neither flag", undefined, undefined],
    ["only E2E mode", "true", undefined],
    ["only the fault flag", undefined, "true"],
    ["E2E mode off", "false", "true"],
  ])("never fires with %s", (_label, e2e, fault) => {
    setFlags(e2e, fault);
    expect(loadInjector()()).toBe(false);
  });

  it("never fires in a production bundle even with both flags set", () => {
    setFlags("true", "true");
    setDev(false);
    expect(loadInjector()()).toBe(false);
  });
});
