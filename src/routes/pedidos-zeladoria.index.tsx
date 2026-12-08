import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight, FileText, History, Loader2, Settings2 } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui-kit/PageSection";
import { useCategoriasZeladoria } from "@/lib/pedidos-zeladoria";
import { useAdministradorMateriais } from "@/lib/pedidos-zeladoria-materiais";

export const Route = createFileRoute("/pedidos-zeladoria/")({
  head: () => ({
    meta: [
      { title: "Pedidos da Zeladoria | Sistema de Devoluções" },
      {
        name: "description",
        content: "Acesse pedidos por categoria do módulo Pedidos da Zeladoria.",
      },
    ],
  }),
  component: PedidosZeladoria,
});

function PedidosZeladoria() {
  const query = useCategoriasZeladoria();
  const administrador = useAdministradorMateriais();
  const categorias = query.data ?? [];

  return (
    <AppLayout title="Pedidos da Zeladoria" subtitle="Selecione uma categoria para continuar">
      <div className="mx-auto max-w-[1200px]">
        <Panel
          title="Categorias"
          description="Escolha a categoria para acessar seus pedidos."
          bodyClassName="p-5 sm:p-6"
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Button asChild variant="outline" size="sm">
                <Link to="/pedidos-zeladoria/relatorio-materiais">
                  <FileText />
                  Relatório de Levantamento de Materiais
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link to="/pedidos-zeladoria/historico">
                  <History />
                  Histórico de pedidos
                </Link>
              </Button>
              {administrador.data === true && (
                <Button asChild variant="outline" size="sm">
                  <Link to="/pedidos-zeladoria/materiais">
                    <Settings2 />
                    Gerenciar materiais
                  </Link>
                </Button>
              )}
            </div>
          }
        >
          {query.isLoading ? (
            <div
              role="status"
              className="flex min-h-40 items-center justify-center gap-3 text-sm text-muted-foreground"
            >
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
              Carregando categorias...
            </div>
          ) : query.isError ? (
            <Alert variant="destructive">
              <AlertTitle>Não foi possível carregar as categorias.</AlertTitle>
              <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                <span>
                  {query.error instanceof Error
                    ? query.error.message
                    : "Ocorreu um erro ao consultar o Supabase."}
                </span>
                <Button variant="outline" onClick={() => void query.refetch()}>
                  Tentar novamente
                </Button>
              </AlertDescription>
            </Alert>
          ) : categorias.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
              Nenhuma categoria ativa está disponível no momento.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {categorias.map((categoria) => (
                <Link
                  key={categoria.codigo}
                  to="/pedidos-zeladoria/$categoriaCodigo"
                  params={{ categoriaCodigo: String(categoria.codigo) }}
                  search={{ pedidoId: undefined }}
                  className="surface-card group block p-5 transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <div className="mb-5 flex items-center justify-between">
                    <span className="rounded-lg bg-primary-soft px-3 py-1.5 text-xs font-bold tracking-wide text-primary-dark">
                      CÓDIGO {categoria.codigo}
                    </span>
                    <ArrowUpRight className="h-5 w-5 text-muted-foreground transition-colors group-hover:text-primary" />
                  </div>
                  <h2 className="text-lg font-semibold text-foreground">{categoria.nome}</h2>
                  <p className="mt-2 flex items-center gap-2 text-sm font-medium text-primary-dark">
                    Acessar pedidos
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </p>
                </Link>
              ))}
            </div>
          )}
        </Panel>
        {administrador.isError && (
          <Alert variant="destructive">
            <AlertTitle>Não foi possível verificar o acesso administrativo.</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span>
                {administrador.error instanceof Error
                  ? administrador.error.message
                  : "Ocorreu um erro ao consultar a permissão administrativa."}
              </span>
              <Button variant="outline" onClick={() => void administrador.refetch()}>
                Tentar novamente
              </Button>
            </AlertDescription>
          </Alert>
        )}
      </div>
    </AppLayout>
  );
}
