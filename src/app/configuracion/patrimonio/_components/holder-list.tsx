"use client";

import { Plus } from "lucide-react";
import { useId, useState, useTransition, type ReactNode } from "react";

import { InfoTip } from "@/app/_components/info-tip";
import {
  StatusMark,
  type AvailabilityStatus,
} from "@/app/_components/status-mark";
import { formatDateTime } from "@/app/_components/trading-format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import type { IolConnectionStatus } from "@/modules/wealth/domain/iol-connection-status";
import type { OperatingCurrency } from "@/modules/wealth/domain/wealth-holder";

import {
  authorizeHolder,
  connectHolder,
  deleteHolder,
  disconnectHolder,
  revokeAssistant,
  saveHolder,
} from "../actions";
import { failureMessage } from "./holder-messages";

export type HolderView = {
  readonly holderId: string;
  readonly name: string;
  readonly currency: OperatingCurrency;
  readonly assistantAllowed: boolean;
  readonly status: IolConnectionStatus;
  readonly authorizedAt: string | null;
  /** Hasta cuándo sirve la sesión de la API; nulo si no hay una abierta. */
  readonly sheetsUntil: string | null;
  /** Si hay algún acceso guardado que desconectar. */
  readonly hasAccess: boolean;
  readonly events: readonly {
    readonly eventId: string;
    readonly label: string;
    readonly code: string;
    readonly occurredAt: string;
  }[];
};

const STATUS: Record<
  IolConnectionStatus,
  { mark: AvailabilityStatus; label: string }
> = {
  connected: { mark: "ready", label: "Conectada" },
  expired: { mark: "degraded", label: "Vencida" },
  rejected: { mark: "degraded", label: "Reconectar" },
  not_connected: { mark: "disabled", label: "Sin conectar" },
};

const CURRENCY: Record<OperatingCurrency, string> = {
  ARS: "Pesos",
  USD: "Dólares",
};

type Message = ReturnType<typeof failureMessage>;
type Failed = Parameters<typeof failureMessage>[0];

/** Una acción por vez, con su espera y su error al lado de lo que la pidió. */
function useAction() {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<Message | null>(null);
  return {
    pending,
    message,
    run(
      action: () => Promise<
        | Failed
        | { readonly state: "connected" }
        | { readonly state: "saved" }
        | { readonly state: "done" }
        | { readonly state: "redirect"; readonly url: string }
      >,
      onDone: () => void,
    ) {
      setMessage(null);
      startTransition(async () => {
        let result;
        try {
          result = await action();
        } catch {
          setMessage({
            text: "No hubo respuesta. Probá de nuevo.",
            detail: null,
          });
          return;
        }
        if (result.state === "redirect") {
          window.location.assign(result.url);
          // El botón espera mientras el navegador se va a IOL.
          await new Promise((resolve) => setTimeout(resolve, 10_000));
          return;
        }
        if (
          result.state === "connected" ||
          result.state === "saved" ||
          result.state === "done"
        ) {
          onDone();
        } else {
          setMessage(failureMessage(result));
        }
      });
    },
  };
}

function ActionMessage({ message }: { message: Message | null }) {
  return (
    <p role="status" className="text-sm text-negative empty:hidden">
      {message === null ? null : (
        <>
          {message.text}
          {message.detail === null ? null : (
            <>
              {" "}
              <code className="font-mono text-xs break-all">
                {message.detail}
              </code>
            </>
          )}
        </>
      )}
    </p>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children(id)}
    </div>
  );
}

function SubmitRow({
  pending,
  label,
  onCancel,
}: {
  pending: boolean;
  label: string;
  onCancel: (() => void) | null;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="submit" disabled={pending}>
        {pending ? <Spinner data-icon="inline-start" /> : null}
        {label}
      </Button>
      {onCancel === null ? null : (
        <Button
          type="button"
          variant="ghost"
          disabled={pending}
          onClick={onCancel}
        >
          Cancelar
        </Button>
      )}
    </div>
  );
}

function HolderForm({
  holder,
  onDone,
  onCancel,
}: {
  holder: HolderView | null;
  onDone: () => void;
  onCancel: (() => void) | null;
}) {
  const { pending, message, run } = useAction();

  return (
    <form
      className="max-w-xl space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        run(
          () =>
            saveHolder({
              holderId: holder?.holderId ?? null,
              name: data.get("name"),
              currency: data.get("currency"),
            }),
          () => {
            form.reset();
            onDone();
          },
        );
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre">
          {(id) => (
            <Input
              id={id}
              name="name"
              required
              maxLength={40}
              autoComplete="off"
              autoFocus={onCancel !== null}
              defaultValue={holder?.name ?? ""}
            />
          )}
        </Field>
        <Field label="Opera en">
          {(id) => (
            <NativeSelect
              id={id}
              name="currency"
              defaultValue={holder?.currency ?? "ARS"}
            >
              <option value="ARS">Pesos</option>
              <option value="USD">Dólares</option>
            </NativeSelect>
          )}
        </Field>
      </div>
      <SubmitRow
        pending={pending}
        label={holder === null ? "Agregar titular" : "Guardar"}
        onCancel={onCancel}
      />
      <ActionMessage message={message} />
    </form>
  );
}

function ConnectForm({
  holder,
  onDone,
  onCancel,
}: {
  holder: HolderView;
  onDone: () => void;
  onCancel: () => void;
}) {
  const { pending, message, run } = useAction();
  const assistantId = useId();

  return (
    <form
      className="max-w-xl space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        run(
          () =>
            authorizeHolder({
              holderId: holder.holderId,
              assistantAllowed: data.get("assistant") === "on",
            }),
          onDone,
        );
      }}
    >
      <p className="max-w-prose text-sm text-muted-foreground">
        {holder.name} ingresa en la página de IOL y autoriza el acceso. Si en
        este navegador quedó abierta la sesión de IOL de otra persona, cerrala
        antes.
      </p>
      <div className="flex items-center gap-2 text-sm">
        <input
          id={assistantId}
          type="checkbox"
          name="assistant"
          className="size-4 accent-primary"
          defaultChecked={holder.assistantAllowed}
        />
        <label htmlFor={assistantId}>El asistente puede leer mi cartera</label>
        <InfoTip title="Permiso para el asistente">
          <p>
            Deja que cualquier asistente de IA conectado a Torii lea las
            tenencias y los cobros de este titular, sin su nombre. Esos datos
            llegan a la empresa de ese asistente. Lo decide cada uno para su
            cuenta.
          </p>
          <p>
            Se apaga cuando quieras; para prenderlo hay que conectar de nuevo.
          </p>
        </InfoTip>
      </div>
      <SubmitRow
        pending={pending}
        label={pending ? "Abriendo IOL…" : "Ir a IOL"}
        onCancel={onCancel}
      />
      <ActionMessage message={message} />
    </form>
  );
}

function SheetsForm({
  holder,
  onDone,
  onCancel,
}: {
  holder: HolderView;
  onDone: () => void;
  onCancel: () => void;
}) {
  const { pending, message, run } = useAction();

  return (
    <form
      className="max-w-xl space-y-4"
      autoComplete="off"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        const password = form.elements.namedItem(
          "iol-password",
        ) as HTMLInputElement;
        const request = {
          holderId: holder.holderId,
          username: data.get("iol-username"),
          password: password.value,
        };
        // Se vacía al enviar, salga como salga: no queda en la página.
        password.value = "";
        run(() => connectHolder(request), onDone);
      }}
    >
      <p className="max-w-prose text-sm text-muted-foreground">
        Abre 20 minutos de lectura de las fichas de bonos y ON. La contraseña se
        usa una vez y no se guarda. Este acceso también podría operar; Torii
        sólo lee.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Usuario de IOL">
          {(id) => (
            <Input
              id={id}
              name="iol-username"
              required
              maxLength={100}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
            />
          )}
        </Field>
        <Field label="Contraseña">
          {(id) => (
            <Input
              id={id}
              name="iol-password"
              type="password"
              required
              maxLength={100}
              autoComplete="new-password"
            />
          )}
        </Field>
      </div>
      <SubmitRow
        pending={pending}
        label={pending ? "Conectando…" : "Abrir sesión"}
        onCancel={onCancel}
      />
      <ActionMessage message={message} />
    </form>
  );
}

function Confirm({
  question,
  label,
  action,
  onDone,
  onCancel,
}: {
  question: string;
  label: string;
  action: () => Promise<Failed | { readonly state: "done" }>;
  onDone: () => void;
  onCancel: () => void;
}) {
  const { pending, message, run } = useAction();
  return (
    <div className="space-y-3">
      <p className="max-w-prose text-sm">{question}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="destructive"
          disabled={pending}
          onClick={() => run(action, onDone)}
        >
          {pending ? <Spinner data-icon="inline-start" /> : null}
          {label}
        </Button>
        <Button
          type="button"
          variant="ghost"
          autoFocus
          disabled={pending}
          onClick={onCancel}
        >
          Cancelar
        </Button>
      </div>
      <ActionMessage message={message} />
    </div>
  );
}

type Panel = "connect" | "sheets" | "edit" | "disconnect" | "delete";

function HolderRow({ holder }: { holder: HolderView }) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const assistant = useAction();
  const panelId = useId();
  const status = STATUS[holder.status];
  const connected = holder.status !== "not_connected";
  const close = () => setPanel(null);
  const target = { holderId: holder.holderId };

  const toggle = (
    key: Panel,
    label: string,
    variant: "default" | "outline" | "ghost" = "ghost",
  ) => (
    <Button
      type="button"
      size="sm"
      variant={variant}
      aria-expanded={panel === key}
      aria-controls={panelId}
      aria-label={`${label}: ${holder.name}`}
      onClick={() => setPanel(panel === key ? null : key)}
    >
      {label}
    </Button>
  );

  return (
    <li className="space-y-4 px-(--card-spacing) py-5 first:pt-1 last:pb-1">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <h3 className="min-w-0 text-base font-medium break-words">
            {holder.name}
          </h3>
          <StatusMark status={status.mark} label={status.label} />
        </div>
        <div className="flex flex-wrap gap-1">
          {toggle(
            "connect",
            connected ? "Reconectar" : "Conectar",
            holder.status === "connected" ? "outline" : "default",
          )}
          {toggle("sheets", "Renta fija")}
          {toggle("edit", "Editar")}
          {holder.hasAccess ? toggle("disconnect", "Desconectar") : null}
          {toggle("delete", "Borrar")}
        </div>
      </div>

      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-xs text-muted-foreground">Acceso a IOL</dt>
          <dd className="numeric">
            {holder.authorizedAt === null
              ? "—"
              : `Desde ${formatDateTime(holder.authorizedAt)}`}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Renta fija</dt>
          <dd className="numeric">
            {holder.sheetsUntil === null
              ? "Sin sesión"
              : `Hasta ${formatDateTime(holder.sheetsUntil)}`}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Opera en</dt>
          <dd>{CURRENCY[holder.currency]}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Asistente</dt>
          <dd className="flex flex-wrap items-center gap-x-2">
            {holder.assistantAllowed ? "Puede leer" : "Sin permiso"}
            {holder.assistantAllowed ? (
              <Button
                type="button"
                variant="link"
                size="xs"
                className="px-0"
                aria-label={`Quitar permiso del asistente: ${holder.name}`}
                disabled={assistant.pending}
                onClick={() =>
                  assistant.run(
                    () => revokeAssistant(target),
                    () => {},
                  )
                }
              >
                Quitar
              </Button>
            ) : null}
          </dd>
        </div>
      </dl>
      <ActionMessage message={assistant.message} />

      <div id={panelId} hidden={panel === null}>
        {panel === "connect" ? (
          <ConnectForm holder={holder} onDone={close} onCancel={close} />
        ) : panel === "sheets" ? (
          <SheetsForm holder={holder} onDone={close} onCancel={close} />
        ) : panel === "edit" ? (
          <HolderForm holder={holder} onDone={close} onCancel={close} />
        ) : panel === "disconnect" ? (
          <Confirm
            question="Torii olvida el acceso a esta cuenta. El titular queda, y para volver a leerla hay que conectarla de nuevo."
            label="Desconectar"
            action={() => disconnectHolder(target)}
            onDone={close}
            onCancel={close}
          />
        ) : panel === "delete" ? (
          <Confirm
            question={`Se borra todo lo de ${holder.name}: su conexión, su registro y lo guardado de su cuenta. No se puede deshacer.`}
            label="Borrar todo"
            action={() => deleteHolder(target)}
            onDone={close}
            onCancel={close}
          />
        ) : null}
      </div>

      {holder.events.length === 0 ? null : (
        <details className="text-sm">
          <summary className="w-fit cursor-pointer rounded-sm text-muted-foreground outline-none select-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
            Registro
          </summary>
          <ul className="mt-2 space-y-1">
            {holder.events.map((event) => (
              <li
                key={event.eventId}
                className="flex flex-wrap items-baseline gap-x-3"
              >
                <time
                  dateTime={event.occurredAt}
                  className="numeric text-muted-foreground"
                >
                  {formatDateTime(event.occurredAt)}
                </time>
                <span>{event.label}</span>
                {event.code === "" ? null : (
                  <code className="font-mono text-xs text-muted-foreground">
                    {event.code}
                  </code>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}

/** Los titulares y sus conexiones; sin ninguno, el alta es la página. */
export function HolderList({
  holders,
  canAdd,
}: {
  holders: readonly HolderView[];
  canAdd: boolean;
}) {
  const [adding, setAdding] = useState(false);
  const empty = holders.length === 0;

  return (
    <Card>
      <CardHeader className="flex items-center justify-between gap-3 border-b">
        <CardTitle as="h2" className="flex items-center gap-2">
          {empty ? "Agregá el primer titular" : "Titulares"}
          <InfoTip title="Cómo se conecta cada cuenta">
            <p>
              Cada titular autoriza su cuenta en la página de IOL. Torii recibe
              un acceso, lo guarda cifrado y no ve la contraseña.
            </p>
            <p>
              Con «Sólo lectura» nadie puede operar desde Torii. Con «Confirmar
              operaciones», tu asistente puede preparar una orden y el titular
              la confirma en la página de IOL.
            </p>
            <p>
              Se renueva cada vez que se lee la cuenta. IOL no dice cuándo
              vence: si lo rechaza, hay que conectar otra vez.
            </p>
            <p>
              Las fichas de bonos y ON van por otro acceso de IOL, que dura 20
              minutos. Alcanza con que lo abra un titular cuando quieran
              actualizarlas.
            </p>
            <p>Torii no puede comprar, vender ni mover plata.</p>
          </InfoTip>
        </CardTitle>
        {empty || adding || !canAdd ? null : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setAdding(true)}
          >
            <Plus data-icon="inline-start" aria-hidden="true" />
            Agregar
          </Button>
        )}
      </CardHeader>
      {empty || adding ? (
        <CardContent className={empty ? undefined : "border-b pb-5"}>
          <HolderForm
            holder={null}
            onDone={() => setAdding(false)}
            onCancel={empty ? null : () => setAdding(false)}
          />
        </CardContent>
      ) : null}
      {empty ? null : (
        <CardContent className="px-0">
          <ul className="divide-y">
            {holders.map((holder) => (
              <HolderRow key={holder.holderId} holder={holder} />
            ))}
          </ul>
        </CardContent>
      )}
    </Card>
  );
}
