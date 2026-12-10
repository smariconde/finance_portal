import { evalAnswerSchema, type EvalAnswer } from "./eval-question";

/** Lo que el asistente hizo en una pregunta, leído de la salida de Claude Code. */
export type EvalTranscript = {
  readonly calls: readonly {
    readonly tool: string;
    readonly response: string | null;
    readonly failed: boolean;
  }[];
  readonly answer: EvalAnswer | null;
  /** Por qué no hay respuesta, o `null` si la hay. */
  readonly failure: string | null;
  readonly model: string | null;
  readonly costUsd: number | null;
  readonly durationMs: number | null;
  /** Los servidores MCP que la sesión conectó. */
  readonly connected: readonly string[];
};

const MCP_PREFIX = /^mcp__[^_]+(?:_[^_]+)*__/u;

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function textOf(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((block) =>
      isObject(block) && typeof block.text === "string" ? block.text : "",
    )
    .join("\n");
}

const numberOrNull = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

/** La salida `stream-json` de `claude -p`: un evento JSON por línea. */
export function parseTranscript(stream: string): EvalTranscript {
  const calls = new Map<
    string,
    { tool: string; response: string | null; failed: boolean }
  >();
  let result: Json | null = null;
  let model: string | null = null;
  let connected: string[] = [];

  for (const line of stream.split("\n")) {
    if (line.trim() === "") continue;
    let event: unknown;
    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }
    if (!isObject(event)) continue;
    if (event.type === "system" && event.subtype === "init") {
      model = typeof event.model === "string" ? event.model : null;
      connected = (
        Array.isArray(event.mcp_servers) ? event.mcp_servers : []
      ).flatMap((server: unknown) =>
        isObject(server) &&
        server.status === "connected" &&
        typeof server.name === "string"
          ? [server.name]
          : [],
      );
    }
    if (event.type === "result") result = event;
    const message = isObject(event.message) ? event.message : null;
    for (const block of Array.isArray(message?.content)
      ? message.content
      : []) {
      if (!isObject(block)) continue;
      if (
        block.type === "tool_use" &&
        typeof block.id === "string" &&
        typeof block.name === "string" &&
        MCP_PREFIX.test(block.name)
      )
        calls.set(block.id, {
          tool: block.name.replace(MCP_PREFIX, ""),
          response: null,
          failed: false,
        });
      if (block.type === "tool_result") {
        const call = calls.get(String(block.tool_use_id));
        if (call === undefined) continue;
        call.response = textOf(block.content);
        call.failed = block.is_error === true;
      }
    }
  }

  const answer = evalAnswerSchema.safeParse(result?.structured_output);
  return {
    calls: [...calls.values()],
    answer: answer.success ? answer.data : null,
    failure: answer.success
      ? null
      : result === null
        ? "no_result"
        : String(result.subtype ?? "unknown"),
    model,
    costUsd: numberOrNull(result?.total_cost_usd),
    durationMs: numberOrNull(result?.duration_ms),
    connected,
  };
}
