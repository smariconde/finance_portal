import { describe, expect, it } from "vitest";

import { iolConnectionStatus } from "./iol-connection-status";
import { holderFieldsSchema } from "./wealth-holder";

const NOW = "2026-12-23T15:00:00.000Z";
const at = (
  refreshExpiresAt: string | null,
  rejectedAt: string | null = null,
) => iolConnectionStatus({ refreshExpiresAt, rejectedAt }, NOW);

describe("iolConnectionStatus", () => {
  it("reads each state at its edge", () => {
    expect(iolConnectionStatus(null, NOW)).toBe("not_connected");
    expect(at("2026-12-23T15:00:00.001Z")).toBe("connected");
    // El MCP no dice cuándo vence.
    expect(at(null)).toBe("connected");
    expect(at(null, NOW)).toBe("rejected");
    expect(at(NOW)).toBe("expired");
    expect(at("2027-01-22T15:00:00.000Z", NOW)).toBe("rejected");
  });
});

describe("holderFieldsSchema", () => {
  it("trims a name and refuses empty, long or control characters", () => {
    expect(
      holderFieldsSchema.parse({ name: " Titular A ", currency: "USD" }),
    ).toEqual({ name: "Titular A", currency: "USD" });
    for (const name of ["", "  ", "a".repeat(41), "a\u0000b", "a\u202eb"]) {
      expect(
        holderFieldsSchema.safeParse({ name, currency: "ARS" }).success,
      ).toBe(false);
    }
    expect(
      holderFieldsSchema.safeParse({ name: "A", currency: "EUR" }).success,
    ).toBe(false);
  });
});
