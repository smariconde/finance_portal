import { describe, expect, it } from "vitest";

import {
  calendarAsKnown,
  type CalendarHistoryRevision,
} from "./calendar-as-known";
import type { CalendarEvent } from "./calendar-publication";

const event = (date: string): CalendarEvent => ({
  kind: "economic",
  publication: {
    id: "10",
    title: "IPC",
    date,
    period: null,
    status: "scheduled",
  },
});

const revision = (
  key: string,
  number: number,
  date: string,
  recordedAt: string,
  finishedAt: string | null = recordedAt,
): CalendarHistoryRevision => ({
  key,
  revision: number,
  event: event(date),
  recordedAt,
  finishedAt,
});

const history = [
  revision("a", 1, "2026-12-08", "2026-11-26T11:00:00Z"),
  revision("a", 3, "2026-12-11", "2026-11-28T11:00:00Z"),
  revision("a", 2, "2026-12-09", "2026-11-27T11:00:00Z"),
  revision("b", 1, "2026-12-15", "2026-11-27T11:00:00Z"),
];

describe("calendarAsKnown", () => {
  it("takes the latest known revision and the one before it", () => {
    expect(calendarAsKnown(history, "2026-12-01T00:00:00Z")).toEqual([
      {
        key: "a",
        event: event("2026-12-11"),
        previous: event("2026-12-09"),
        observedAt: "2026-11-28T11:00:00Z",
      },
      {
        key: "b",
        event: event("2026-12-15"),
        previous: null,
        observedAt: "2026-11-27T11:00:00Z",
      },
    ]);
  });

  it("never sees a revision recorded or finished after the cutoff", () => {
    const at = "2026-11-27T11:00:00Z";
    expect(calendarAsKnown(history, at)).toMatchObject([
      { key: "a", event: event("2026-12-09"), previous: event("2026-12-08") },
      { key: "b", previous: null },
    ]);
    expect(
      calendarAsKnown(
        [
          revision(
            "c",
            1,
            "2026-12-01",
            "2026-11-26T00:00:00Z",
            "2026-11-28T00:00:00Z",
          ),
        ],
        at,
      ),
    ).toEqual([]);
    expect(calendarAsKnown(history, "2026-11-25T00:00:00Z")).toEqual([]);
  });

  it("ignores a revision whose run never finished", () => {
    expect(
      calendarAsKnown(
        [revision("d", 1, "2026-12-01", "2026-11-26T00:00:00Z", null)],
        "2026-12-01T00:00:00Z",
      ),
    ).toEqual([]);
  });

  it("refuses a cutoff that is not an instant", () => {
    expect(() => calendarAsKnown(history, "not a date")).toThrow(RangeError);
  });

  it("does not reorder the history it was given", () => {
    const copy = [...history];
    calendarAsKnown(history, "2026-12-01T00:00:00Z");
    expect(history).toEqual(copy);
  });
});
