import { browser } from "wxt/browser";

import { historyIsComplete } from "../../capture/history-plan";
import type { WorkerMessage } from "../../capture/messages";
import { isToriiBase, type ToriiSettings } from "../../capture/torii";
import { EMPTY_STATE, type SavingsState } from "../../capture/worker";

const FAILURE_LABELS: Record<
  NonNullable<SavingsState["failure"]>["code"],
  string
> = {
  balanz_refused: "Balanz rechazó el pedido",
  session_expired: "Se cerró la sesión de Balanz",
  balanz_unavailable: "Balanz no contestó",
  not_readable: "Balanz cambió su respuesta",
  unauthorized: "Clave o bypass inválido",
  not_served: "Torii no recibe lecturas (falta su clave)",
  budget_exhausted: "Tope diario alcanzado",
  disabled: "Lectura apagada en Torii",
  server_unavailable: "Torii no disponible",
  network_error: "Sin conexión con Torii",
  response_invalid: "Respuesta inesperada de Torii",
  reading_rejected: "Torii rechazó la lectura",
  mass_change: "La historia cambió demasiado: no se guardó",
  other_account: "Es otra cuenta de Balanz",
};

const byId = <T extends HTMLElement>(id: string) =>
  document.getElementById(id) as T;

function time(instant: string | null): string {
  if (instant === null) return "—";
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(instant));
}

async function storedSettings(): Promise<ToriiSettings | null> {
  return (
    ((await browser.storage.local.get("settings")).settings as
      ToriiSettings | undefined) ?? null
  );
}

async function render() {
  const stored = await browser.storage.local.get("state");
  const state: SavingsState = {
    ...EMPTY_STATE,
    ...(stored.state as SavingsState | undefined),
  };
  byId("last-read").textContent = time(state.lastReadAt);
  byId("last-sent").textContent = time(state.lastSentAt);
  byId("history").textContent = historyIsComplete(state.history)
    ? "Completa"
    : state.history.from === null
      ? "—"
      : `Desde el ${state.history.from.split("-").reverse().join("/")}`;
  const { failure, notBefore } = state;
  byId("state").textContent =
    failure !== null
      ? [
          FAILURE_LABELS[failure.code],
          failure.detail,
          failure.code === "balanz_refused" && notBefore !== null
            ? `vuelve a pedir el ${time(notBefore)}`
            : null,
        ]
          .filter((part) => part !== null)
          .join(" · ")
      : (await storedSettings()) === null
        ? "Falta la conexión con Torii"
        : state.lastReadAt === null
          ? "Entrá a Balanz"
          : "Al día";
}

/** Se le pide a la pestaña que se está mirando; si no es Balanz, se dice. */
async function readNow() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  try {
    if (tab?.id === undefined) throw new Error("no_tab");
    const asked = await browser.tabs.sendMessage(tab.id, { type: "read_now" });
    if (asked === true) byId("state").textContent = "Leyendo…";
    else await render();
  } catch {
    byId("state").textContent = "Abrí Balanz en esta pestaña y recargala";
  }
}

byId("read").addEventListener("click", () => void readNow());
byId<HTMLFormElement>("settings").addEventListener("submit", (event) => {
  event.preventDefault();
  void (async () => {
    const said = byId("settings-state");
    const endpointBase = byId<HTMLInputElement>("endpoint").value.trim();
    if (!isToriiBase(endpointBase)) {
      said.textContent = "Esa dirección no es de Torii";
      return;
    }
    const previous = await storedSettings();
    // Un campo vacío conserva lo guardado: las claves no se vuelven a mostrar.
    const kept = (id: string, before: string | undefined) =>
      byId<HTMLInputElement>(id).value.trim() || (before ?? "");
    const settings: ToriiSettings = {
      endpointBase,
      token: kept("token", previous?.token),
      vercelBypass: kept("bypass", previous?.vercelBypass),
    };
    await browser.storage.local.set({ settings });
    byId<HTMLInputElement>("token").value = "";
    byId<HTMLInputElement>("bypass").value = "";
    said.textContent = "Guardado";
    await browser.runtime.sendMessage({
      type: "connection_saved",
    } satisfies WorkerMessage);
    await render();
  })();
});
browser.storage.onChanged.addListener(() => void render());

const settings = await storedSettings();
if (settings === null) byId<HTMLDetailsElement>("settings-box").open = true;
else byId<HTMLInputElement>("endpoint").value = settings.endpointBase;
await render();
