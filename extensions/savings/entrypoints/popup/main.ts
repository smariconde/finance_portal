import { browser } from "wxt/browser";

import type { MeasuredResponse } from "../../measure/page-responses";
import { BALANZ_MEASURE_VERSION } from "../../measure/reduce";

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (element === null) throw new Error(`missing #${id}`);
  return element as T;
}

const KIND_LABELS: Record<MeasuredResponse["kind"], string> = {
  values: "cartera",
  shape: "sólo la forma",
  unread: "sin leer",
};

async function readMeasure(): Promise<MeasuredResponse[] | null> {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) return null;
  try {
    return (
      ((await browser.tabs.sendMessage(tab.id, {
        type: "read_measure",
      })) as MeasuredResponse[] | undefined) ?? null
    );
  } catch {
    return null;
  }
}

function save(responses: readonly MeasuredResponse[]) {
  const measuredAt = new Date().toISOString();
  const blob = new Blob(
    [
      JSON.stringify(
        { version: BALANZ_MEASURE_VERSION, measuredAt, responses },
        null,
        2,
      ),
    ],
    { type: "application/json" },
  );
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `balanz-medicion-${measuredAt.replace(/[:.]/gu, "-")}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
}

const measured = await readMeasure();
const status = byId("status");
const button = byId<HTMLButtonElement>("save");
if (measured === null) {
  status.textContent =
    "Abrí Balanz en esta pestaña y recargala si ya estaba abierta.";
} else {
  const portfolio = measured.filter((entry) => entry.kind === "values").length;
  status.textContent =
    portfolio === 0
      ? "Todavía no se vio la cartera: abrila y volvé a tocar acá."
      : `Respuestas de cartera: ${portfolio}. Otras: ${measured.length - portfolio}.`;
  button.disabled = measured.length === 0;
  button.addEventListener("click", () => save(measured));
  for (const entry of measured) {
    const item = document.createElement("li");
    item.textContent = `${entry.path} · ${KIND_LABELS[entry.kind]}`;
    byId("paths").append(item);
  }
}
