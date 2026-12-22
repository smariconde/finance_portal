import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  ensureLocation: vi.fn(),
  runLocation: vi.fn(),
  requestEvaluation: vi.fn(),
}));

vi.mock("./listing-location-refresh", () => ({
  ensureLocationRefreshForRequest: mocks.ensureLocation,
  startLocationRefreshWorker: mocks.runLocation,
}));
vi.mock("./real-estate-evaluation", () => ({
  requestEvaluation: mocks.requestEvaluation,
}));

import { startLocatedEvaluation } from "./located-evaluation";

describe("startLocatedEvaluation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.runLocation.mockResolvedValue(undefined);
    mocks.ensureLocation.mockResolvedValue({
      status: { state: "fresh" },
      runWorker: false,
    });
  });

  it("no termina hasta que la evaluación terminó: `after()` espera esta promesa", async () => {
    let finish = () => {};
    const worker = new Promise<void>((resolve) => {
      finish = resolve;
    });
    mocks.requestEvaluation.mockImplementation(
      async (
        _trigger: string,
        schedule: (task: () => Promise<void>) => void,
      ) => {
        schedule(() => worker);
        return { state: "running" };
      },
    );
    let ended = false;
    const chain = startLocatedEvaluation("sweep_end").then(() => {
      ended = true;
    });
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(mocks.requestEvaluation).toHaveBeenCalledWith(
      "sweep_end",
      expect.any(Function),
    );
    expect(ended).toBe(false);
    finish();
    await chain;
    expect(ended).toBe(true);
  });

  it("sin nada que evaluar termina enseguida", async () => {
    mocks.requestEvaluation.mockResolvedValue({ state: "fresh" });
    await expect(startLocatedEvaluation("sweep_end")).resolves.toBeUndefined();
  });
});
