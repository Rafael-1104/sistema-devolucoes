import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ChevronLeft, ChevronRight, Loader2, Printer } from "lucide-react";
import { createPortal } from "react-dom";
import { useEffect, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AppLayout } from "@/components/layout/AppLayout";
import { Panel } from "@/components/ui-kit/PageSection";
import { useAuth } from "@/lib/auth";
import {
  buscarPedidoCanceladoZeladoria,
  buscarPedidoFinalizadoZeladoria,
  listarPedidosCanceladosZeladoria,
  listarPedidosFinalizadosZeladoria,
  type DetalhePedidoCanceladoZeladoria,
  type DetalhePedidoFinalizadoZeladoria,
} from "@/lib/pedidos-zeladoria";

const ITENS_POR_PAGINA = 10;

export const Route = createFileRoute("/pedidos-zeladoria/historico")({
  validateSearch: (search: Record<string, unknown>) => ({
    pedidoId: typeof search["pedidoId"] === "string" ? search["pedidoId"] : undefined,
    pedidoCanceladoId:
      typeof search["pedidoCanceladoId"] === "string" ? search["pedidoCanceladoId"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Histórico de pedidos | Pedidos da Zeladoria" },
      {
        name: "description",
        content: "Consulte pedidos finalizados e cancelados da Zeladoria.",
      },
    ],
  }),
  component: HistoricoPedidosZeladoria,
});

function formatarDataHora(valor: string): string {
  return new Date(valor).toLocaleString("pt-BR");
}

function mensagemErro(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string") return message;
  }
  return "Ocorreu um erro ao consultar o histórico.";
}

function HistoricoPedidosZeladoria() {
  const { pedidoId, pedidoCanceladoId } = Route.useSearch();
  const { sessao } = useAuth();
  const [pagina, setPagina] = useState(1);
  const [paginaCancelados, setPaginaCancelados] = useState(1);
  const inicio = (pagina - 1) * ITENS_POR_PAGINA;
  const inicioCancelados = (paginaCancelados - 1) * ITENS_POR_PAGINA;

  const historicoQuery = useQuery({
    queryKey: ["pedidos-zeladoria", "historico", pagina],
    queryFn: () => listarPedidosFinalizadosZeladoria(inicio, ITENS_POR_PAGINA),
    enabled: Boolean(sessao && !pedidoId && !pedidoCanceladoId),
  });
  const canceladosQuery = useQuery({
    queryKey: ["pedidos-zeladoria", "historico-cancelados", paginaCancelados],
    queryFn: () => listarPedidosCanceladosZeladoria(inicioCancelados, ITENS_POR_PAGINA),
    enabled: Boolean(sessao && !pedidoId && !pedidoCanceladoId),
  });
  const detalheQuery = useQuery({
    queryKey: ["pedidos-zeladoria", "historico-detalhe", pedidoId],
    queryFn: () => {
      if (!pedidoId) throw new Error("Pedido não selecionado.");
      return buscarPedidoFinalizadoZeladoria(pedidoId);
    },
    enabled: Boolean(sessao && pedidoId && !pedidoCanceladoId),
  });
  const detalheCanceladoQuery = useQuery({
    queryKey: ["pedidos-zeladoria", "historico-cancelado-detalhe", pedidoCanceladoId],
    queryFn: () => {
      if (!pedidoCanceladoId) throw new Error("Pedido cancelado não selecionado.");
      return buscarPedidoCanceladoZeladoria(pedidoCanceladoId);
    },
    enabled: Boolean(sessao && pedidoCanceladoId),
  });

  const pedidos = historicoQuery.data?.pedidos ?? [];
  const total = historicoQuery.data?.total ?? 0;
  const totalPaginas = Math.max(1, Math.ceil(total / ITENS_POR_PAGINA));
  const pedidosCancelados = canceladosQuery.data?.pedidos ?? [];
  const totalCancelados = canceladosQuery.data?.total ?? 0;
  const totalPaginasCancelados = Math.max(1, Math.ceil(totalCancelados / ITENS_POR_PAGINA));

  return (
    <AppLayout
      title="Histórico de pedidos"
      subtitle="Pedidos finalizados e cancelados da Zeladoria disponíveis para consulta."
    >
      <div className="mx-auto max-w-[1200px] space-y-5">
        <Button asChild variant="ghost" className="-ml-3 print:hidden">
          <Link to="/pedidos-zeladoria">
            <ArrowLeft />
            Voltar ao módulo
          </Link>
        </Button>

        {pedidoCanceladoId ? (
          detalheCanceladoQuery.isLoading ? (
            <Carregando />
          ) : detalheCanceladoQuery.isError ? (
            <Alert variant="destructive">
              <AlertTitle>Não foi possível carregar o pedido cancelado.</AlertTitle>
              <AlertDescription>{mensagemErro(detalheCanceladoQuery.error)}</AlertDescription>
            </Alert>
          ) : detalheCanceladoQuery.data ? (
            <DetalhePedidoCancelado pedido={detalheCanceladoQuery.data} />
          ) : null
        ) : pedidoId ? (
          detalheQuery.isLoading ? (
            <Carregando />
          ) : detalheQuery.isError ? (
            <Alert variant="destructive">
              <AlertTitle>Não foi possível carregar o pedido.</AlertTitle>
              <AlertDescription>{mensagemErro(detalheQuery.error)}</AlertDescription>
            </Alert>
          ) : detalheQuery.data ? (
            <DetalhePedido pedido={detalheQuery.data} />
          ) : null
        ) : (
          <div className="space-y-5">
            <Panel
              title="Pedidos finalizados"
              description="A consulta inclui pedidos finalizados por qualquer funcionário."
              bodyClassName="space-y-5 p-5 sm:p-6"
            >
              {historicoQuery.isLoading ? (
                <Carregando />
              ) : historicoQuery.isError ? (
                <Alert variant="destructive">
                  <AlertTitle>Não foi possível carregar o histórico.</AlertTitle>
                  <AlertDescription>{mensagemErro(historicoQuery.error)}</AlertDescription>
                </Alert>
              ) : pedidos.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border px-6 py-10 text-center text-sm text-muted-foreground">
                  Nenhum pedido finalizado foi encontrado.
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Identificador</TableHead>
                          <TableHead>Categoria</TableHead>
                          <TableHead>Criador</TableHead>
                          <TableHead>RM</TableHead>
                          <TableHead>Criado em</TableHead>
                          <TableHead>Finalizado em</TableHead>
                          <TableHead className="text-right">Ação</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {pedidos.map((pedido) => (
                          <TableRow key={pedido.id}>
                            <TableCell className="font-semibold">{pedido.identificador}</TableCell>
                            <TableCell>
                              {pedido.categoriaCodigo} — {pedido.categoriaNome}
                            </TableCell>
                            <TableCell>{pedido.criadorNome}</TableCell>
                            <TableCell>{pedido.rm}</TableCell>
                            <TableCell>{formatarDataHora(pedido.criadoEm)}</TableCell>
                            <TableCell>{formatarDataHora(pedido.finalizadoEm)}</TableCell>
                            <TableCell className="text-right">
                              <Button asChild size="sm" variant="outline">
                                <Link
                                  to="/pedidos-zeladoria/historico"
                                  search={{
                                    pedidoId: pedido.id,
                                    pedidoCanceladoId: undefined,
                                  }}
                                >
                                  Ver detalhes
                                </Link>
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
                    <span>
                      Exibindo {inicio + 1}–{Math.min(inicio + pedidos.length, total)} de {total}
                    </span>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={pagina <= 1}
                        onClick={() => setPagina((atual) => Math.max(1, atual - 1))}
                      >
                        <ChevronLeft />
                        Anterior
                      </Button>
                      <span aria-live="polite">
                        Página {pagina} de {totalPaginas}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={pagina >= totalPaginas}
                        onClick={() => setPagina((atual) => Math.min(totalPaginas, atual + 1))}
                      >
                        Próxima
                        <ChevronRight />
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </Panel>

            <Panel
              title="Pedidos Cancelados"
              description="A consulta inclui pedidos cancelados por qualquer funcionário."
              bodyClassName="space-y-5 p-5 sm:p-6"
            >
              {canceladosQuery.isLoading ? (
                <Carregando />
              ) : canceladosQuery.isError ? (
                <Alert variant="destructive">
                  <AlertTitle>Não foi possível carregar os pedidos cancelados.</AlertTitle>
                  <AlertDescription>{mensagemErro(canceladosQuery.error)}</AlertDescription>
                </Alert>
              ) : pedidosCancelados.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border px-6 py-10 text-center text-sm text-muted-foreground">
                  Nenhum pedido cancelado foi encontrado.
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Identificador</TableHead>
                          <TableHead>Categoria</TableHead>
                          <TableHead>Criador</TableHead>
                          <TableHead>Motivo do cancelamento</TableHead>
                          <TableHead>Cancelado por</TableHead>
                          <TableHead>Cancelado em</TableHead>
                          <TableHead className="text-right">Ação</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {pedidosCancelados.map((pedido) => (
                          <TableRow key={pedido.id}>
                            <TableCell className="font-semibold">{pedido.identificador}</TableCell>
                            <TableCell>
                              {pedido.categoriaCodigo} — {pedido.categoriaNome}
                            </TableCell>
                            <TableCell>{pedido.criadorNome}</TableCell>
                            <TableCell>{pedido.motivoCancelamento}</TableCell>
                            <TableCell>{pedido.canceladorNome}</TableCell>
                            <TableCell>{formatarDataHora(pedido.canceladoEm)}</TableCell>
                            <TableCell className="text-right">
                              <Button asChild size="sm" variant="outline">
                                <Link
                                  to="/pedidos-zeladoria/historico"
                                  search={{
                                    pedidoId: undefined,
                                    pedidoCanceladoId: pedido.id,
                                  }}
                                >
                                  Ver detalhes
                                </Link>
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
                    <span>
                      Exibindo {inicioCancelados + 1}–
                      {Math.min(inicioCancelados + pedidosCancelados.length, totalCancelados)} de{" "}
                      {totalCancelados}
                    </span>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={paginaCancelados <= 1}
                        onClick={() => setPaginaCancelados((atual) => Math.max(1, atual - 1))}
                      >
                        <ChevronLeft />
                        Anterior
                      </Button>
                      <span aria-live="polite">
                        Página {paginaCancelados} de {totalPaginasCancelados}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={paginaCancelados >= totalPaginasCancelados}
                        onClick={() =>
                          setPaginaCancelados((atual) =>
                            Math.min(totalPaginasCancelados, atual + 1),
                          )
                        }
                      >
                        Próxima
                        <ChevronRight />
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </Panel>
          </div>
        )}
      </div>
    </AppLayout>
  );
}

function DetalhePedido({ pedido }: { pedido: DetalhePedidoFinalizadoZeladoria }) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Button asChild variant="outline">
          <Link
            to="/pedidos-zeladoria/historico"
            search={{ pedidoId: undefined, pedidoCanceladoId: undefined }}
          >
            <ArrowLeft />
            Voltar ao histórico
          </Link>
        </Button>
        <Button type="button" onClick={() => window.print()}>
          <Printer />
          Imprimir pedido
        </Button>
      </div>

      <Panel
        title={`Pedido ${pedido.identificador}`}
        description="Detalhes somente para leitura."
        bodyClassName="space-y-5 p-5 sm:p-6"
      >
        <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <CampoDetalhe
            label="Categoria"
            valor={`${pedido.categoriaCodigo} — ${pedido.categoriaNome}`}
          />
          <CampoDetalhe label="Criador" valor={pedido.criadorNome} />
          <CampoDetalhe label="RM" valor={pedido.rm} />
          <CampoDetalhe label="Data de criação" valor={formatarDataHora(pedido.criadoEm)} />
          <CampoDetalhe label="Data de finalização" valor={formatarDataHora(pedido.finalizadoEm)} />
        </dl>

        {pedido.itens.length === 0 ? (
          <Alert>
            <AlertTitle>Pedido sem itens</AlertTitle>
            <AlertDescription>Não há itens disponíveis para exibir ou imprimir.</AlertDescription>
          </Alert>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Código</TableHead>
                  <TableHead>Descrição</TableHead>
                  <TableHead className="text-right">Quantidade</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pedido.itens.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-medium">{item.codigo}</TableCell>
                    <TableCell>{item.descricao}</TableCell>
                    <TableCell className="text-right">{item.quantidade}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Panel>

      <FolhaImpressao pedido={pedido} />
    </>
  );
}

function DetalhePedidoCancelado({ pedido }: { pedido: DetalhePedidoCanceladoZeladoria }) {
  return (
    <>
      <Button asChild variant="outline">
        <Link
          to="/pedidos-zeladoria/historico"
          search={{ pedidoId: undefined, pedidoCanceladoId: undefined }}
        >
          <ArrowLeft />
          Voltar ao histórico
        </Link>
      </Button>

      <Panel
        title={`Pedido ${pedido.identificador}`}
        description="Pedido cancelado · detalhes somente para leitura."
        bodyClassName="space-y-5 p-5 sm:p-6"
      >
        <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <CampoDetalhe
            label="Categoria"
            valor={`${pedido.categoriaCodigo} — ${pedido.categoriaNome}`}
          />
          <CampoDetalhe label="Criador" valor={pedido.criadorNome} />
          <CampoDetalhe label="Cancelado por" valor={pedido.canceladorNome} />
          <CampoDetalhe label="Data do cancelamento" valor={formatarDataHora(pedido.canceladoEm)} />
          <CampoDetalhe label="Motivo do cancelamento" valor={pedido.motivoCancelamento} />
        </dl>

        {pedido.itens.length === 0 ? (
          <Alert>
            <AlertTitle>Pedido sem itens</AlertTitle>
            <AlertDescription>Não há itens disponíveis para exibir.</AlertDescription>
          </Alert>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Código</TableHead>
                  <TableHead>Descrição</TableHead>
                  <TableHead className="text-right">Quantidade</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pedido.itens.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-medium">{item.codigo}</TableCell>
                    <TableCell>{item.descricao}</TableCell>
                    <TableCell className="text-right">{item.quantidade}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Panel>
    </>
  );
}

function CampoDetalhe({ label, valor }: { label: string; valor: string }) {
  return (
    <div>
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-1 font-semibold text-foreground">{valor}</dd>
    </div>
  );
}

function FolhaImpressao({ pedido }: { pedido: DetalhePedidoFinalizadoZeladoria }) {
  const [montado, setMontado] = useState(false);
  useEffect(() => {
    setMontado(true);
  }, []);
  if (!montado || typeof document === "undefined") return null;

  return createPortal(
    <div className="folha-impressao">
      <h1 style={{ fontSize: "14pt", fontWeight: 700, margin: "0 0 8mm", textAlign: "center" }}>
        Pedido da Zeladoria
      </h1>
      <table style={{ marginBottom: "6mm", border: "none" }}>
        <tbody>
          <tr>
            <td style={{ border: "none", padding: 0 }}>
              <strong>Identificador:</strong> {pedido.identificador}
            </td>
            <td style={{ border: "none", padding: 0 }}>
              <strong>RM:</strong> {pedido.rm}
            </td>
          </tr>
          <tr>
            <td style={{ border: "none", padding: 0 }}>
              <strong>Categoria:</strong> {pedido.categoriaCodigo} — {pedido.categoriaNome}
            </td>
            <td style={{ border: "none", padding: 0 }}>
              <strong>Criador:</strong> {pedido.criadorNome}
            </td>
          </tr>
          <tr>
            <td style={{ border: "none", padding: 0 }}>
              <strong>Criado em:</strong> {formatarDataHora(pedido.criadoEm)}
            </td>
            <td style={{ border: "none", padding: 0 }}>
              <strong>Finalizado em:</strong> {formatarDataHora(pedido.finalizadoEm)}
            </td>
          </tr>
        </tbody>
      </table>
      <table>
        <thead>
          <tr>
            <th style={{ width: "20%" }}>Código</th>
            <th style={{ width: "58%" }}>Descrição</th>
            <th style={{ width: "22%" }}>Quantidade</th>
          </tr>
        </thead>
        <tbody>
          {pedido.itens.map((item) => (
            <tr key={item.id}>
              <td>{item.codigo}</td>
              <td>{item.descricao}</td>
              <td>{item.quantidade}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="assinaturas-pedido">
        <div className="assinatura-pedido">
          <div className="assinatura-pedido__linha" />
          <p className="assinatura-pedido__identificacao">Assinatura do Solicitante</p>
        </div>
        <div className="assinatura-pedido assinatura-pedido--direita">
          <div className="assinatura-pedido__linha" />
          <p className="assinatura-pedido__identificacao">Assinatura do Almoxarifado</p>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function Carregando() {
  return (
    <div
      role="status"
      className="surface-card flex min-h-40 items-center justify-center gap-3 p-8 text-sm text-muted-foreground"
    >
      <Loader2 className="h-5 w-5 animate-spin text-primary" />
      Carregando histórico...
    </div>
  );
}
