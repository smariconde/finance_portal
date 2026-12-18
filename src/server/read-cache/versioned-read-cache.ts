import type { DataVersionedTable } from "@/server/db/data-versioned-tables";

/**
 * Caché de lectura por versión de datos (`F10-11`,
 * [ADR 0090](../../../docs/architecture/adr/0090-database-transfer-budget.md)).
 *
 * Guarda **filas** —lo que devuelve un repositorio—, nunca una lectura ya
 * calculada: el dominio recalcula con el `now` del request. Una entrada vale
 * mientras las tablas de las que salió tengan la misma versión que cuando se
 * leyó; `data_versions` la sube un trigger en cualquier escritura (`F10-10`).
 *
 * - La versión se lee **antes** que las filas: si una escritura cae en el
 *   medio, las filas quedan guardadas bajo la versión vieja y el request
 *   siguiente, que ve la nueva, relee. Nunca sirve un dato viejo.
 * - Un lugar (`dataset` + parámetros) guarda una sola entrada: una versión
 *   nueva reemplaza la anterior.
 * - Un solo vuelo por lugar y versión: dos requests a la vez leen una vez.
 * - LRU por bytes estimados; un error no se guarda.
 * - Lo guardado se congela: un valor compartido entre requests que alguien
 *   mutara corrompería otra página en silencio; congelado, falla a la vista.
 */
export type VersionedReadRequest<T> = {
  /** Qué lectura es: `listing-store.readMarket`. */
  readonly dataset: string;
  /** Lo que distingue dos lecturas del mismo dataset; se serializa a JSON. */
  readonly params?: unknown;
  /** Las tablas de las que salen las filas: su versión invalida la entrada. */
  readonly tables: readonly DataVersionedTable[];
  readonly load: () => Promise<T>;
  /**
   * Lectura por diferencia (`F15-05`, ADR 0090): con una entrada guardada de
   * otra versión, construye el valor nuevo a partir del anterior y de las
   * tablas cuya versión se movió, bajando sólo lo que cambió. `null` pide la
   * lectura entera. Tiene que dar exactamente lo que daría `load`.
   */
  readonly refresh?: (
    previous: T,
    changed: readonly DataVersionedTable[],
  ) => Promise<T | null>;
};

export type VersionedReadCacheEvent = {
  readonly dataset: string;
  readonly outcome: "hit" | "miss" | "shared" | "delta";
  readonly bytes: number;
};

export type VersionedReadCache = {
  read<T>(request: VersionedReadRequest<T>): Promise<T>;
  /** Para pruebas y diagnóstico: entradas y bytes estimados retenidos. */
  stats(): { readonly entries: number; readonly bytes: number };
};

type Entry = {
  readonly versionKey: string;
  readonly versions: ReadonlyMap<DataVersionedTable, number | null>;
  readonly value: unknown;
  readonly bytes: number;
};

export function createVersionedReadCache(dependencies: {
  readonly maxBytes: number;
  readonly readVersions: (
    tables: readonly DataVersionedTable[],
  ) => Promise<ReadonlyMap<DataVersionedTable, number | null>>;
  /** Carga y estima cuánto ocupa **todo** lo cargado, también tras una diferencia. */
  readonly measure: <T>(
    load: () => Promise<T>,
  ) => Promise<{ readonly value: T; readonly bytes: number }>;
  readonly onEvent?: (event: VersionedReadCacheEvent) => void;
}): VersionedReadCache {
  const entries = new Map<string, Entry>();
  const inFlight = new Map<string, Promise<unknown>>();
  let retained = 0;

  const evict = (slot: string) => {
    const entry = entries.get(slot);
    if (entry === undefined) return;
    entries.delete(slot);
    retained -= entry.bytes;
  };

  const store = (slot: string, entry: Entry) => {
    evict(slot);
    // Una lectura más grande que toda la caché no se guarda.
    if (entry.bytes > dependencies.maxBytes) return;
    entries.set(slot, entry);
    retained += entry.bytes;
    for (const oldest of entries.keys()) {
      if (retained <= dependencies.maxBytes) break;
      evict(oldest);
    }
  };

  return {
    async read<T>(request: VersionedReadRequest<T>): Promise<T> {
      const tables = [...new Set(request.tables)].sort();
      const slot = `${request.dataset}\u0000${JSON.stringify(request.params ?? null)}`;
      const versions = await dependencies.readVersions(tables);
      const versionKey = tables
        .map((table) => `${table}=${versions.get(table) ?? "null"}`)
        .join(",");

      const cached = entries.get(slot);
      if (cached !== undefined && cached.versionKey === versionKey) {
        // Recién usada: al final del orden de desalojo.
        entries.delete(slot);
        entries.set(slot, cached);
        dependencies.onEvent?.({
          dataset: request.dataset,
          outcome: "hit",
          bytes: cached.bytes,
        });
        return cached.value as T;
      }

      const flightKey = `${slot}\u0000${versionKey}`;
      const pending = inFlight.get(flightKey);
      if (pending !== undefined) {
        dependencies.onEvent?.({
          dataset: request.dataset,
          outcome: "shared",
          bytes: 0,
        });
        return pending as Promise<T>;
      }

      const loading = (async () => {
        if (cached !== undefined && request.refresh !== undefined) {
          const changed = tables.filter(
            (table) => cached.versions.get(table) !== versions.get(table),
          );
          const refresh = request.refresh;
          const previous = cached.value as T;
          const delta = await dependencies.measure(() =>
            refresh(previous, changed),
          );
          if (delta.value !== null) {
            const value = delta.value;
            deepFreeze(value);
            store(slot, { versionKey, versions, value, bytes: delta.bytes });
            dependencies.onEvent?.({
              dataset: request.dataset,
              outcome: "delta",
              bytes: delta.bytes,
            });
            return value;
          }
        }
        const { value, bytes } = await dependencies.measure(request.load);
        deepFreeze(value);
        store(slot, { versionKey, versions, value, bytes });
        dependencies.onEvent?.({
          dataset: request.dataset,
          outcome: "miss",
          bytes,
        });
        return value;
      })();
      inFlight.set(flightKey, loading);
      try {
        return await loading;
      } finally {
        inFlight.delete(flightKey);
      }
    },
    stats() {
      return { entries: entries.size, bytes: retained };
    },
  };
}

/**
 * Congela objetos y arreglos en profundidad. Un `Map` o un `Set` no se pueden
 * congelar por dentro: se recorren sus valores, que sí.
 */
export function deepFreeze(value: unknown, seen = new Set<object>()): void {
  if (value === null || typeof value !== "object" || seen.has(value)) return;
  seen.add(value);
  if (value instanceof Map) {
    for (const [key, item] of value) {
      deepFreeze(key, seen);
      deepFreeze(item, seen);
    }
  } else if (value instanceof Set) {
    for (const item of value) deepFreeze(item, seen);
  } else if (ArrayBuffer.isView(value)) {
    return;
  } else {
    for (const item of Object.values(value)) deepFreeze(item, seen);
  }
  Object.freeze(value);
}

/**
 * Cuánto retiene un valor, estimado por su forma (`F15-05`): textos a dos
 * bytes por carácter, números y booleanos a ocho, y un encabezado por objeto,
 * arreglo o entrada de un `Map`. Antes se estimaba por lo que bajó el socket
 * mientras cargaba, y con cargas en paralelo —las 70 series de un sector—
 * cada una se anotaba con lo de todas: 70 series sumaban 212 MB y la caché
 * desalojaba todo lo demás.
 */
export function estimateRetainedBytes(
  value: unknown,
  seen = new Set<object>(),
): number {
  if (value === null || value === undefined) return 0;
  switch (typeof value) {
    case "string":
      return 16 + 2 * value.length;
    case "number":
    case "boolean":
    case "bigint":
      return 8;
    case "object":
      break;
    default:
      return 0;
  }
  const object = value as object;
  if (seen.has(object)) return 0;
  seen.add(object);
  if (ArrayBuffer.isView(object)) return 32 + object.byteLength;
  if (object instanceof Date) return 32;
  let total = 32;
  if (object instanceof Map) {
    for (const [key, item] of object)
      total +=
        16 +
        estimateRetainedBytes(key, seen) +
        estimateRetainedBytes(item, seen);
  } else if (object instanceof Set) {
    for (const item of object) total += 8 + estimateRetainedBytes(item, seen);
  } else if (Array.isArray(object)) {
    for (const item of object) total += 8 + estimateRetainedBytes(item, seen);
  } else {
    for (const [key, item] of Object.entries(object))
      total += 8 + 2 * key.length + estimateRetainedBytes(item, seen);
  }
  return total;
}
