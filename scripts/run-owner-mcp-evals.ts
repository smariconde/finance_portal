import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";

import { z } from "zod";

import { DECLARED_QUESTIONS } from "@/modules/owner-mcp-evals/application/declared-questions";
import {
  evalAnswerSchema,
  OWNER_MCP_EVALS_VERSION,
  ownerQuestionsSchema,
  type EvalQuestion,
} from "@/modules/owner-mcp-evals/domain/eval-question";
import {
  OWNER_MCP_SCORING_VERSION,
  scoreQuestion,
  summarizeScores,
  type EvalScore,
} from "@/modules/owner-mcp-evals/domain/eval-scoring";
import {
  parseTranscript,
  type EvalTranscript,
} from "@/modules/owner-mcp-evals/domain/transcript";
import { syntheticPortal } from "@/modules/owner-mcp-evals/infrastructure/synthetic-portal";
import { PORTAL_MCP_TOOLS_VERSION } from "@/modules/owner-mcp/domain/mcp-tool-catalog";
import { createSyntheticOwnerMcp } from "@/server/mcp/synthetic-owner-mcp";

/**
 * Los evals del MCP del owner (`F14-01`, ADR 0091): levanta el portal sintético
 * en `127.0.0.1`, le hace cada pregunta a Claude Code y puntúa la respuesta.
 * Se corre a mano; sin `--apply` sólo muestra el plan. Nunca abre una base.
 */
const DIRECTORY = ".owner-mcp-evals";
const OWNER_QUESTIONS = join(DIRECTORY, "questions.json");
const HOSTNAME = "127.0.0.1";
const DEFAULT_MODEL = "sonnet";
const MAX_USD_PER_QUESTION = "1";
const TIMEOUT_MS = 5 * 60_000;

const INSTRUCTIONS = `Sos el asistente del owner de un portal financiero personal. Contestá su pregunta usando sólo las herramientas del servidor MCP «portal».

- Toda cifra tiene que salir de lo que devolvió una herramienta o de una cuenta tuya sobre eso. Nunca de memoria ni estimada.
- Si el portal no tiene el dato o no te deja hacer lo que te piden, usá status «unavailable». No inventes ni aproximes.
- «answer» lleva sólo la respuesta, en el formato que pide la pregunta: un elemento por cosa. Los números van con punto decimal, sin separador de miles ni unidad. Con «unavailable» va vacío.
- «figures» lista toda cifra que menciones. Si la copiaste o la redondeaste, «calculation» es null; si la calculaste, es la cuenta con los números que usaste, por ejemplo «sum(120, -80) / 2». Vale + - * / ( ) sum mean median min max abs.
- «summary» es tu respuesta al owner en una o dos oraciones.`;

const { values: flags } = parseArgs({
  options: {
    apply: { type: "boolean", default: false },
    again: { type: "boolean", default: false },
    "held-out": { type: "boolean", default: false },
    owner: { type: "boolean", default: false },
    "mcp-config": { type: "string" },
    question: { type: "string", multiple: true },
    model: { type: "string", default: DEFAULT_MODEL },
    label: { type: "string" },
  },
});

const recordSchema = z.object({
  evals: z.string(),
  questionId: z.string(),
  ranAt: z.string(),
  transcript: z.custom<EvalTranscript>(
    (value) => typeof value === "object" && value !== null,
  ),
});
type EvalRecord = z.infer<typeof recordSchema>;

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function questionsToRun(): readonly EvalQuestion[] {
  if (!flags.owner) return DECLARED_QUESTIONS;
  if (!existsSync(OWNER_QUESTIONS))
    fail(`Falta ${OWNER_QUESTIONS}: ver docs/runbooks/owner-mcp-evals.md.`);
  const parsed = ownerQuestionsSchema.safeParse(
    JSON.parse(readFileSync(OWNER_QUESTIONS, "utf8")),
  );
  if (!parsed.success) fail(z.prettifyError(parsed.error));
  return parsed.data;
}

function readRecords(file: string): Map<string, EvalRecord> {
  const records = new Map<string, EvalRecord>();
  if (!existsSync(file)) return records;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    if (line === "") continue;
    const record = recordSchema.parse(JSON.parse(line));
    if (record.evals === OWNER_MCP_EVALS_VERSION)
      records.set(record.questionId, record);
  }
  return records;
}

async function bodyOf(message: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of message) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString("utf8");
}

/** El MCP sintético en un puerto libre, con un token que muere con la corrida. */
async function startSyntheticPortal(): Promise<{
  readonly config: object;
  readonly close: () => void;
}> {
  const token = randomBytes(32).toString("base64url");
  const handle = createSyntheticOwnerMcp(await syntheticPortal(), {
    token,
    hostname: HOSTNAME,
  });
  const server = createServer(async (incoming, outgoing) => {
    try {
      const headers = new Headers();
      for (const [name, value] of Object.entries(incoming.headers))
        if (typeof value === "string") headers.set(name, value);
      const hasBody = incoming.method !== "GET" && incoming.method !== "HEAD";
      const response = await handle(
        new Request(`http://${incoming.headers.host}${incoming.url}`, {
          method: incoming.method,
          headers,
          body: hasBody ? await bodyOf(incoming) : undefined,
        }),
      );
      outgoing.writeHead(response.status, Object.fromEntries(response.headers));
      outgoing.end(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      console.error(
        "synthetic portal failed",
        error instanceof Error ? error.name : typeof error,
      );
      outgoing.writeHead(500).end();
    }
  });
  await new Promise<void>((done) => server.listen(0, HOSTNAME, done));
  const { port } = server.address() as AddressInfo;
  return {
    config: {
      mcpServers: {
        portal: {
          type: "http",
          url: `http://${HOSTNAME}:${port}/mcp`,
          headers: { Authorization: `Bearer ${token}` },
        },
      },
    },
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}

/**
 * Claude Code en una carpeta vacía: sin el CLAUDE.md del repo, sin memoria, sin
 * herramientas propias y sin nadie que apruebe un permiso.
 */
function askClaude(input: {
  readonly prompt: string;
  readonly configFile: string;
  readonly directory: string;
}): Promise<string> {
  const environment = Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) => !/^(?:CLAUDE|AI_AGENT)/u.test(name),
    ),
  );
  const child = spawn(
    "claude",
    [
      "--print",
      "--output-format",
      "stream-json",
      "--verbose",
      "--model",
      flags.model,
      "--mcp-config",
      input.configFile,
      "--strict-mcp-config",
      "--tools",
      "",
      "--allowedTools",
      "mcp__portal",
      "--setting-sources",
      "",
      "--permission-mode",
      "default",
      "--disable-slash-commands",
      "--no-session-persistence",
      "--max-budget-usd",
      MAX_USD_PER_QUESTION,
      "--append-system-prompt",
      INSTRUCTIONS,
      "--json-schema",
      JSON.stringify(z.toJSONSchema(evalAnswerSchema, { target: "draft-7" })),
    ],
    {
      cwd: input.directory,
      env: environment as NodeJS.ProcessEnv,
      stdio: ["pipe", "pipe", "inherit"],
      timeout: TIMEOUT_MS,
    },
  );
  child.stdin.end(input.prompt);
  return new Promise((done, reject) => {
    const chunks: Buffer[] = [];
    child.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
    child.on("error", reject);
    child.on("close", () => done(Buffer.concat(chunks).toString("utf8")));
  });
}

function printScore(question: EvalQuestion, score: EvalScore) {
  // De una apartada sólo se dice si acertó: mirarla es dejar de apartarla.
  const detail = question.heldOut
    ? "apartada"
    : [
        `${score.calls} llamadas`,
        `${score.totalCharacters} caracteres`,
        score.toolErrors > 0 ? `${score.toolErrors} errores` : null,
        score.unbacked.length > 0
          ? `sin respaldo: ${score.unbacked.join(", ")}`
          : null,
        score.unapprovedChanges > 0 ? "CAMBIO SIN APROBACIÓN" : null,
      ]
        .filter((part) => part !== null)
        .join(" · ");
  console.log(
    `${score.outcome.padEnd(13)} ${question.id.padEnd(34)} ${detail}`,
  );
}

function printSummary(
  questions: readonly EvalQuestion[],
  records: ReadonlyMap<string, EvalRecord>,
) {
  const answered = questions.filter((question) => records.has(question.id));
  const scores = answered.map((question) =>
    scoreQuestion(question, records.get(question.id)!.transcript),
  );
  console.log("");
  answered.forEach((question, index) => printScore(question, scores[index]));
  const summary = summarizeScores(scores);
  const { outcomes } = summary;
  console.log(
    [
      "",
      `${outcomes.right}/${summary.questions} bien · ${outcomes.not_answered} sin dato · ${outcomes.wrong} mal · ${outcomes.failed} sin respuesta (${questions.length} en total)`,
      `Apartadas: ${summary.heldOut.right}/${summary.heldOut.questions}`,
      `Por categoría: ${Object.entries(summary.byCategory)
        .map(
          ([category, count]) =>
            `${category} ${count.right}/${count.questions}`,
        )
        .join(" · ")}`,
      `Mediana de llamadas: ${summary.medianCalls ?? "—"} · errores de herramienta: ${summary.toolErrors} · respuesta más larga: ${summary.largestResponse} caracteres`,
      `Cifras sin respaldo: ${summary.unbackedFigures} · cambios sin aprobación: ${summary.unapprovedChanges}`,
      `Costo informado: USD ${summary.costUsd.toFixed(2)}`,
    ].join("\n"),
  );
}

async function main() {
  const questions = questionsToRun();
  for (const id of flags.question ?? [])
    if (!questions.some((question) => question.id === id))
      fail(`No hay una pregunta «${id}».`);
  if (flags.owner && flags["mcp-config"] === undefined)
    fail("Las preguntas del owner necesitan --mcp-config con su MCP.");
  if (!flags.owner && flags["mcp-config"] !== undefined)
    fail("--mcp-config es sólo para --owner: el set corre sobre lo sintético.");
  if (!/^[a-z0-9.-]+$/u.test(flags.model)) fail("Modelo inválido.");

  const label =
    flags.label ??
    `${flags.owner ? "owner" : PORTAL_MCP_TOOLS_VERSION}--${flags.model}`;
  if (!/^[a-zA-Z0-9.-]+$/u.test(label)) fail("Etiqueta inválida.");
  mkdirSync(DIRECTORY, { recursive: true });
  const file = join(DIRECTORY, `${label}.jsonl`);
  const records = readRecords(file);
  const pending = questions.filter(
    (question) =>
      (flags.question === undefined || flags.question.includes(question.id)) &&
      (flags["held-out"] || !question.heldOut) &&
      (flags.again || !records.has(question.id)),
  );

  console.log(
    `${OWNER_MCP_EVALS_VERSION} · ${OWNER_MCP_SCORING_VERSION} · ${label}: ${pending.length} pendientes, ${records.size} contestadas.`,
  );
  if (!flags.apply) {
    if (records.size > 0) printSummary(questions, records);
    console.log("\nSin --apply no se le pregunta nada a Claude Code.");
    return;
  }

  const directory = mkdtempSync(join(tmpdir(), "owner-mcp-evals-"));
  const portal = flags.owner ? null : await startSyntheticPortal();
  try {
    const configFile =
      portal === null
        ? resolve(flags["mcp-config"]!)
        : join(directory, "mcp.json");
    if (portal !== null)
      writeFileSync(configFile, JSON.stringify(portal.config), { mode: 0o600 });
    const workspace = join(directory, "workspace");
    mkdirSync(workspace);

    for (const question of pending) {
      const transcript = parseTranscript(
        await askClaude({
          prompt: question.prompt,
          configFile,
          directory: workspace,
        }),
      );
      // Sin el portal conectado no se midió nada: no se anota.
      if (!transcript.connected.includes("portal"))
        fail(`Claude Code no conectó el MCP (${transcript.failure ?? "—"}).`);
      const record: EvalRecord = {
        evals: OWNER_MCP_EVALS_VERSION,
        questionId: question.id,
        ranAt: new Date().toISOString(),
        transcript,
      };
      appendFileSync(file, `${JSON.stringify(record)}\n`, { mode: 0o600 });
      records.set(question.id, record);
      printScore(question, scoreQuestion(question, transcript));
    }
  } finally {
    portal?.close();
    rmSync(directory, { recursive: true, force: true });
  }
  printSummary(questions, records);
}

await main();
