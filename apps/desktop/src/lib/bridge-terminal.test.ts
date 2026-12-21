import { afterEach, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(), Channel: vi.fn() }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
  vi.clearAllMocks();
});

it("starts the terminal in the requested folder and passes the Python environment setting", async () => {
  vi.stubGlobal("window", { __TAURI_INTERNALS__: {} });
  const { invoke } = await import("@tauri-apps/api/core");
  const { startTerminal } = await import("./bridge");
  vi.mocked(invoke).mockResolvedValue("session-1");
  await startTerminal("/work/app", 24, 80, () => undefined, "/work/app/sub", false);
  expect(vi.mocked(invoke).mock.calls[0]).toEqual([
    "terminal_start",
    expect.objectContaining({
      workspace: "/work/app",
      workingDirectory: "/work/app/sub",
      activatePythonEnvironment: false,
      rows: 24,
      cols: 80,
    }),
  ]);
});
