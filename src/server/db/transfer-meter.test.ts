import { EventEmitter } from "node:events";

import { describe, expect, it } from "vitest";

import {
  attributeTransfer,
  createTransferAttribution,
  createTransferMeter,
  takeUnrecordedTransfer,
} from "./transfer-meter";

class FakeSocket extends EventEmitter {
  bytesRead = 0;
}

describe("createTransferMeter", () => {
  it("sums open sockets and keeps what closed ones read", () => {
    const meter = createTransferMeter();
    const a = new FakeSocket();
    const b = new FakeSocket();
    meter.track(a);
    meter.track(b);
    a.bytesRead = 100;
    b.bytesRead = 40;
    expect(meter.bytesRead()).toBe(140);

    a.emit("close");
    a.bytesRead = 999; // a closed socket no longer moves the total
    b.bytesRead = 50;
    expect(meter.bytesRead()).toBe(150);
  });

  it("counts a socket once even if close fires twice", () => {
    const meter = createTransferMeter();
    const a = new FakeSocket();
    meter.track(a);
    a.bytesRead = 10;
    a.emit("close");
    a.emit("close");
    expect(meter.bytesRead()).toBe(10);
  });
});

describe("attributeTransfer", () => {
  it("attributes what was read since the request started", () => {
    expect(
      attributeTransfer({ startedAt: 100, total: 350, alreadyLogged: 0 }),
    ).toEqual({ bytes: 250, logged: 350 });
  });

  it("never logs twice what an overlapping request already logged", () => {
    // A and B start at 0; A ends at 300, B at 500: 300 + 200 = 500.
    const first = attributeTransfer({
      startedAt: 0,
      total: 300,
      alreadyLogged: 0,
    });
    const second = attributeTransfer({
      startedAt: 0,
      total: 500,
      alreadyLogged: first.logged,
    });
    expect(first.bytes + second.bytes).toBe(500);
  });

  it("logs zero when nothing was read", () => {
    expect(
      attributeTransfer({ startedAt: 80, total: 80, alreadyLogged: 80 }).bytes,
    ).toBe(0);
  });
});

describe("createTransferAttribution", () => {
  it("counts a read shared by parallel operations once", () => {
    let total = 10;
    const attribution = createTransferAttribution(() => total);
    const first = attribution.start();
    const second = attribution.start();
    total = 110;
    expect(attribution.finish(first)).toBe(100);
    expect(attribution.finish(second)).toBe(0);

    const third = attribution.start();
    total = 140;
    expect(attribution.finish(third)).toBe(30);
  });
});

describe("takeUnrecordedTransfer", () => {
  it("adds up to everything read, including between two responses", () => {
    let total = 0;
    const state = { meter: { bytesRead: () => total }, recorded: 0 };
    total = 100; // la respuesta
    expect(takeUnrecordedTransfer(state)).toBe(100);
    total = 9_100; // un trabajo, sin ningún request abierto
    total += 50; // la respuesta siguiente
    expect(takeUnrecordedTransfer(state)).toBe(9_050);
    expect(takeUnrecordedTransfer(state)).toBe(0);
  });
});
