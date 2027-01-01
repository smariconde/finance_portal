import "server-only";

import { randomUUID } from "node:crypto";
import net, { type Socket } from "node:net";

/**
 * Cuánto bajó este proceso de PostgreSQL (`F10-08`,
 * [ADR 0090](../../../docs/architecture/adr/0090-database-transfer-budget.md)).
 *
 * Neon factura la transferencia de red y el plan free trae 5 GB por mes: lo
 * que cuenta es lo que llega por el cable, no las filas que el servidor
 * recorre. postgres.js acepta un socket propio; se abre uno de `node:net` y
 * se lee su `bytesRead`, que cuenta los bytes **cifrados** del socket crudo
 * aunque la sesión TLS lo envuelva (medido: 100 KB de texto leen 100.537 B).
 * No se escucha `data`: postgres.js quita los listeners del socket crudo al
 * subir a TLS.
 */
export type MeteredSocketOptions = {
  readonly host: readonly string[];
  readonly port: readonly number[];
  readonly path?: string | false;
};

export type ByteSource = {
  readonly bytesRead: number;
  once(event: "close", listener: () => void): unknown;
};

export type TransferMeter = {
  track(socket: ByteSource): void;
  bytesRead(): number;
};

export function createTransferMeter(): TransferMeter {
  const open = new Set<ByteSource>();
  let closedBytes = 0;
  return {
    track(socket) {
      open.add(socket);
      socket.once("close", () => {
        if (!open.delete(socket)) return;
        closedBytes += socket.bytesRead;
      });
    },
    bytesRead() {
      let total = closedBytes;
      for (const socket of open) total += socket.bytesRead;
      return total;
    },
  };
}

/**
 * El contador del proceso vive en `globalThis`: el empaquetado puede evaluar
 * este módulo más de una vez, y dos copias contarían cada una lo suyo.
 */
const globalForTransfer = globalThis as typeof globalThis & {
  financePortalTransfer?: { readonly meter: TransferMeter; recorded: number };
};

const runtimeTransfer = (globalForTransfer.financePortalTransfer ??= {
  meter: createTransferMeter(),
  recorded: 0,
});

/** Identifica la instancia en el log: cuántos requests reutilizan un proceso. */
export const PROCESS_INSTANCE_ID = randomUUID().slice(0, 8);

export function runtimeDatabaseBytesRead(): number {
  return runtimeTransfer.meter.bytesRead();
}

/**
 * Lo que este proceso bajó y nadie anotó todavía; queda como anotado
 * (`F15-29`). Incluye lo que un trabajo leyó entre una respuesta y la
 * siguiente: antes cada respuesta contaba desde su propio comienzo y eso se
 * perdía, casi la mitad de lo que medía Neon.
 */
export function takeUnrecordedTransfer(
  state: {
    readonly meter: Pick<TransferMeter, "bytesRead">;
    recorded: number;
  } = runtimeTransfer,
): number {
  const total = state.meter.bytesRead();
  const bytes = Math.max(0, total - state.recorded);
  state.recorded = total;
  return bytes;
}

/**
 * El socket que postgres.js usa en lugar del suyo. Se devuelve sin esperar
 * `connect`: postgres.js escribe enseguida (el pedido de SSL o el arranque) y
 * `net.Socket` encola hasta conectar, así que `connect_timeout` sigue
 * acotando la espera. `host` es lo que TLS manda como SNI: Neon elige el
 * endpoint por ese nombre.
 */
export function openMeteredSocket(options: MeteredSocketOptions): Socket {
  const host = options.host[0] ?? "localhost";
  const socket =
    typeof options.path === "string" && options.path !== ""
      ? net.connect(options.path)
      : net.connect(options.port[0] ?? 5432, host);
  (socket as Socket & { host?: string }).host = host;
  runtimeTransfer.meter.track(socket);
  return socket;
}

/**
 * Lo que le toca a una operación: lo leído desde que empezó, sin contar dos
 * veces lo que ya se atribuyó a otra concurrente del mismo proceso.
 */
export function attributeTransfer(input: {
  readonly startedAt: number;
  readonly total: number;
  readonly alreadyLogged: number;
}): { readonly bytes: number; readonly logged: number } {
  const from = Math.max(input.startedAt, input.alreadyLogged);
  const bytes = Math.max(0, input.total - from);
  return { bytes, logged: Math.max(input.alreadyLogged, input.total) };
}

/**
 * Reparte lo leído entre operaciones que se superponen en el mismo proceso
 * (`F15-27`): dos herramientas del MCP en paralelo esperan la misma lectura, y
 * restar antes y después en cada una la contaba dos veces.
 */
export type TransferAttribution = {
  /** El punto de partida de una operación. */
  readonly start: () => number;
  /** Lo que le toca al terminar, sin lo ya atribuido a otra. */
  readonly finish: (startedAt: number) => number;
};

export function createTransferAttribution(
  bytesRead: () => number,
): TransferAttribution {
  let alreadyLogged = 0;
  return {
    start: bytesRead,
    finish(startedAt) {
      const { bytes, logged } = attributeTransfer({
        startedAt,
        total: bytesRead(),
        alreadyLogged,
      });
      alreadyLogged = logged;
      return bytes;
    },
  };
}
