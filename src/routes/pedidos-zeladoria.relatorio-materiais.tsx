import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, ArrowLeft, FileText, Loader2, Printer } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { AppLayout } from "@/components/layout/AppLayout";
import { Panel } from "@/components/ui-kit/PageSection";
import { useAuth } from "@/lib/auth";
import {
  listarCategoriasLevantamento,
  listarMateriaisAtivosDoLevantamento,
  type CategoriaComMateriaisLevantamento,
} from "@/lib/pedidos-zeladoria-relatorio";

export const Route = createFileRoute("/pedidos-zeladoria/relatorio-materiais")({
  head: () => ({
    meta: [
      { title: "Relatório de Levantamento de Materiais | Pedidos da Zeladoria" },
      {
        name: "description",
        content: "Gere um relatório para levantamento manual de materiais por categoria.",
      },
    ],
  }),
  component: RelatorioLevantamentoMateriais,
});

function RelatorioLevantamentoMateriais() {
  const { sessao } = useAuth();
  const [categoriasSelecionadas, setCategoriasSelecionadas] = useState<number[]>([]);
  const [previaSolicitada, setPreviaSolicitada] = useState(false);
  const categoriasQuery = useQuery({
    queryKey: ["pedidos-zeladoria", "relatorio-levantamento", "categorias"],
    queryFn: listarCategoriasLevantamento,
    enabled: Boolean(sessao),
    staleTime: 60_000,
  });
  const codigosOrdenados = [...categoriasSelecionadas].sort((a, b) => a - b);
  const relatorioQuery = useQuery({
    queryKey: ["pedidos-zeladoria", "relatorio-levantamento", codigosOrdenados],
    queryFn: async () => {
      const categoriasDisponiveis = categoriasQuery.data ?? [];
      const selecionadas = categoriasDisponiveis.filter((categoria) =>
        codigosOrdenados.includes(categoria.codigo),
      );
      if (selecionadas.length !== codigosOrdenados.length) {
        throw new Error("Uma ou mais categorias selecionadas não estão disponíveis.");
      }
      return listarMateriaisAtivosDoLevantamento(selecionadas);
    },
    enabled: previaSolicitada && codigosOrdenados.length > 0 && Boolean(categoriasQuery.data),
    staleTime: 0,
  });
  const categorias = categoriasQuery.data ?? [];
  const relatorioPronto = previaSolicitada && relatorioQuery.isSuccess && relatorioQuery.data;

  function alternarCategoria(codigo: number, selecionada: boolean) {
    setPreviaSolicitada(false);
    setCategoriasSelecionadas((atuais) =>
      selecionada
        ? [...new Set([...atuais, codigo])].sort((a, b) => a - b)
        : atuais.filter((atual) => atual !== codigo),
    );
  }

  return (
    <AppLayout
      title="Relatório de Levantamento de Materiais"
      subtitle="Selecione uma ou mais categorias para gerar a prévia de impressão."
    >
      <div className="mx-auto max-w-[1200px] space-y-6">
        <Button asChild variant="outline">
          <Link to="/pedidos-zeladoria/">
            <ArrowLeft />
            Voltar
          </Link>
        </Button>
        <Panel
          title="Categorias"
          description="O relatório inclui os materiais ativos associados às categorias selecionadas."
        >
          {categoriasQuery.isLoading ? (
            <div
              role="status"
              className="flex min-h-28 items-center justify-center gap-3 text-sm text-muted-foreground"
            >
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
              Carregando categorias...
            </div>
          ) : categoriasQuery.isError ? (
            <Alert variant="destructive">
              <AlertTitle>Não foi possível carregar as categorias.</AlertTitle>
              <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                <span>
                  {categoriasQuery.error instanceof Error
                    ? categoriasQuery.error.message
                    : "Ocorreu um erro ao consultar o catálogo."}
                </span>
                <Button variant="outline" onClick={() => void categoriasQuery.refetch()}>
                  Tentar novamente
                </Button>
              </AlertDescription>
            </Alert>
          ) : (
            <>
              <fieldset className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <legend className="sr-only">Categorias para o relatório</legend>
                {categorias.map((categoria) => (
                  <label
                    key={categoria.codigo}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
                      categoriasSelecionadas.includes(categoria.codigo)
                        ? "border-primary bg-primary/5 ring-1 ring-primary/20"
                        : "border-border hover:border-primary/40"
                    }`}
                  >
                    <Checkbox
                      checked={categoriasSelecionadas.includes(categoria.codigo)}
                      onCheckedChange={(checked) =>
                        alternarCategoria(categoria.codigo, checked === true)
                      }
                      aria-label={`${categoria.codigo} — ${categoria.nome}`}
                    />
                    <span className="min-w-0">
                      <span className="block text-xs font-bold tracking-wide text-primary-dark">
                        CÓDIGO {categoria.codigo}
                      </span>
                      <span className="mt-1 block font-medium text-foreground">
                        {categoria.nome}
                      </span>
                    </span>
                  </label>
                ))}
              </fieldset>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  disabled={codigosOrdenados.length === 0 || relatorioQuery.isFetching}
                  onClick={() => setPreviaSolicitada(true)}
                >
                  {relatorioQuery.isFetching ? <Loader2 className="animate-spin" /> : <FileText />}
                  Gerar prévia
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={!relatorioPronto}
                  onClick={() => window.print()}
                >
                  <Printer />
                  Imprimir relatório
                </Button>
              </div>
              {categorias.length === 0 && (
                <p className="mt-4 text-sm text-muted-foreground">
                  Nenhuma das cinco categorias está disponível no catálogo.
                </p>
              )}
            </>
          )}
        </Panel>

        {previaSolicitada && relatorioQuery.isFetching && (
          <div role="status" className="flex items-center gap-3 text-sm text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
            Consultando os materiais selecionados...
          </div>
        )}

        {previaSolicitada && relatorioQuery.isError && (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertTitle>Não foi possível gerar a prévia.</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span>
                {relatorioQuery.error instanceof Error
                  ? relatorioQuery.error.message
                  : "Ocorreu um erro ao consultar os materiais."}
              </span>
              <Button variant="outline" onClick={() => void relatorioQuery.refetch()}>
                Tentar novamente
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {relatorioPronto && (
          <>
            <Panel
              title="Prévia do relatório"
              description="Confira as categorias e os materiais antes de imprimir."
            >
              <div className="space-y-8">
                {relatorioQuery.data.map((categoria) => (
                  <CategoriaPreview key={categoria.codigo} categoria={categoria} />
                ))}
              </div>
            </Panel>
            <FolhaImpressao categorias={relatorioQuery.data} />
          </>
        )}
      </div>
    </AppLayout>
  );
}

function CategoriaPreview({ categoria }: { categoria: CategoriaComMateriaisLevantamento }) {
  return (
    <section className="space-y-3">
      <h2 className="border-b border-border pb-2 text-base font-semibold text-foreground">
        {categoria.nome} <span className="text-muted-foreground">— Código {categoria.codigo}</span>
      </h2>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="bg-muted/50">
              <th className="border border-border px-3 py-2 font-semibold">Código</th>
              <th className="border border-border px-3 py-2 font-semibold">Descrição</th>
              <th className="w-36 border border-border px-3 py-2 font-semibold">Quantidade</th>
            </tr>
          </thead>
          <tbody>
            {categoria.materiais.length > 0 ? (
              categoria.materiais.map((material) => (
                <tr key={material.id}>
                  <td className="border border-border px-3 py-2">{material.codigo}</td>
                  <td className="border border-border px-3 py-2">{material.descricao}</td>
                  <td
                    className="h-10 border border-border px-3 py-2"
                    aria-label="Quantidade em branco"
                  />
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={3} className="border border-border px-3 py-3 text-muted-foreground">
                  Nenhum material ativo associado a esta categoria.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function FolhaImpressao({ categorias }: { categorias: CategoriaComMateriaisLevantamento[] }) {
  const [montado, setMontado] = useState(false);
  useEffect(() => setMontado(true), []);
  if (!montado || typeof document === "undefined") return null;

  return createPortal(
    <div className="folha-impressao relatorio-levantamento-impressao">
      <header className="relatorio-levantamento-cabecalho">
        <h1>Relatório de Levantamento de Materiais</h1>
      </header>
      {categorias.map((categoria) => (
        <section key={categoria.codigo} className="relatorio-levantamento-categoria">
          <h2>
            {categoria.nome} — Código {categoria.codigo}
          </h2>
          <table>
            <thead>
              <tr>
                <th className="relatorio-levantamento-codigo">Código</th>
                <th>Descrição</th>
                <th className="relatorio-levantamento-quantidade">Quantidade</th>
              </tr>
            </thead>
            <tbody>
              {categoria.materiais.length > 0 ? (
                categoria.materiais.map((material) => (
                  <tr key={material.id}>
                    <td>{material.codigo}</td>
                    <td>{material.descricao}</td>
                    <td className="relatorio-levantamento-campo-quantidade" />
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={3}>Nenhum material ativo associado a esta categoria.</td>
                </tr>
              )}
            </tbody>
          </table>
        </section>
      ))}
    </div>,
    document.body,
  );
}
