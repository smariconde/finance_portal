import { Fold } from "@/app/_components/fold";
import { StatusMark } from "@/app/_components/status-mark";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { McpAccess } from "@/modules/owner-mcp/domain/mcp-access-token";
import {
  mcpClientSnippets,
  type McpConnection,
} from "@/modules/owner-mcp/domain/mcp-connection";

import { CopyButton } from "./copy-button";

const ACCESS: Record<
  McpAccess,
  { readonly token: string; readonly can: string; readonly via: string }
> = {
  full: {
    token: "Completo",
    can: "Leer, anotar y cambiar inmuebles con aprobación",
    via: "Header",
  },
  read: {
    token: "Lectura",
    can: "Sólo leer",
    via: "Header o URL",
  },
};

/**
 * «Conectar un agente» (`F14-09`): la URL de `/mcp`, los dos tokens por su
 * nombre y un ejemplo por cliente con huecos para los secretos. Nada de lo que
 * muestra es un valor.
 */
export function AgentConnectionCard({
  connection,
  served,
}: {
  readonly connection: McpConnection;
  readonly served: boolean;
}) {
  const snippets = served ? mcpClientSnippets(connection) : [];

  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle as="h2">Conectar un agente</CardTitle>
        <CardDescription>
          Cada cliente con su token. Sólo nombres, nunca valores.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5 pt-1">
        {served && connection.endpoint !== null ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground">URL</span>
            <code className="numeric min-w-0 rounded bg-muted px-1.5 py-1 text-xs break-all">
              {connection.endpoint}
            </code>
            <CopyButton text={connection.endpoint} label="la URL del MCP" />
          </div>
        ) : null}

        <Table containerLabel="Tokens del MCP, tabla desplazable">
          <TableHeader>
            <TableRow>
              <TableHead>Token</TableHead>
              <TableHead>Variable</TableHead>
              <TableHead>Puede</TableHead>
              <TableHead>Entra por</TableHead>
              <TableHead>Estado</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {connection.tokens.map((row) => (
              <TableRow key={row.access}>
                <TableCell className="font-medium">
                  {ACCESS[row.access].token}
                </TableCell>
                <TableCell>
                  <code className="rounded bg-muted px-1.5 py-1 text-xs">
                    {row.variable}
                  </code>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {ACCESS[row.access].can}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {ACCESS[row.access].via}
                </TableCell>
                <TableCell>
                  <StatusMark status={row.status} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        {snippets.length > 0 ? (
          <div className="space-y-3">
            {snippets.map((snippet) => (
              <Fold
                key={snippet.id}
                summary={
                  <span className="flex items-center gap-2">
                    {snippet.label}
                    <Badge variant="outline">
                      {ACCESS[snippet.access].token}
                    </Badge>
                  </span>
                }
              >
                <div className="space-y-2">
                  {snippet.steps.length > 0 ? (
                    <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
                      {snippet.steps.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  ) : null}
                  {/* Desplazable con teclado: un ejemplo largo no entra en un teléfono. */}
                  <pre
                    tabIndex={0}
                    aria-label={`Ejemplo de ${snippet.label}`}
                    className="overflow-x-auto rounded-lg border bg-muted/40 p-3 text-xs leading-relaxed outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <code>{snippet.code}</code>
                  </pre>
                  <CopyButton
                    text={snippet.code}
                    label={`el ejemplo de ${snippet.label}`}
                  />
                </div>
              </Fold>
            ))}
            {connection.behindVercel ? (
              <p className="text-xs text-muted-foreground">
                Un bypass de Vercel por cliente: abre todo el portal y se revoca
                solo en Deployment Protection.
              </p>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
