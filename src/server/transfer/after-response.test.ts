import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

const calls: string[] = [];
const scheduled: (() => Promise<void>)[] = [];

vi.mock("next/server", () => ({
  after: (task: () => Promise<void>) => scheduled.push(task),
}));
vi.mock("./record-database-transfer", () => ({
  flushDatabaseTransfer: async () => {
    calls.push("flush");
  },
}));

import { afterResponse } from "./after-response";

beforeEach(() => {
  calls.length = 0;
  scheduled.length = 0;
});

describe("afterResponse", () => {
  it("records what the job read once it finishes, not before", async () => {
    afterResponse(async () => {
      await Promise.resolve();
      calls.push("job");
    });
    expect(calls).toEqual([]);
    await scheduled[0]!();
    expect(calls).toEqual(["job", "flush"]);
  });

  it("records it even when the job fails", async () => {
    afterResponse(() => Promise.reject(new Error("job")));
    await expect(scheduled[0]!()).rejects.toThrow("job");
    expect(calls).toEqual(["flush"]);
  });

  it("is the only way to run a job after the response", () => {
    // Estos dos anotan por su cuenta: la respuesta y lo que gastó el MCP.
    const allowed = [
      "src/server/config/app-environment.ts",
      "src/server/mcp/owner-mcp.ts",
      "src/server/transfer/after-response.ts",
    ];
    const importers = readdirSync("src", { recursive: true })
      .map((file) => join("src", String(file)))
      .filter((file) => /\.tsx?$/u.test(file) && !/\.test\.tsx?$/u.test(file))
      .filter((file) =>
        /import \{[^}]*\bafter\b[^}]*\} from "next\/server"/u.test(
          readFileSync(file, "utf8"),
        ),
      );
    expect(importers.sort()).toEqual(allowed);
  });
});
