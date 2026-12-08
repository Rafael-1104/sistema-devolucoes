import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ClipboardList } from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui-kit/PageSection";
import { useCategoriasZeladoria } from "@/lib/pedidos-zeladoria";

export const Route = createFileRoute("/pedidos-zeladoria/$categoriaCodigo")({
  head: () => ({
    meta: [
      { title: "Pedidos da categoria | Pedidos da Zeladoria" },
      { name: "description", content: "Pedidos da categoria selecionada da Zeladoria." },
    ],
  }),
  component: PedidosDaCategoria,
});

function PedidosDaCategoria() {
  const { categoriaCodigo } = Route.useParams();
  const codigo = Number(categoriaCodigo);
  const query = useCategoriasZeladoria();
  const categoria = query.data?.find((item) => item.codigo === codigo);

  return (
    <AppLayout
      title="Pedidos da Zeladoria"
      subtitle={categoria ? `${categoria.codigo} — ${categoria.nome}` : "Categoria selecionada"}
    >
      <div className="mx-auto max-w-[1200px] space-y-5">
        <Button asChild variant="ghost" className="-ml-3">
          <Link to="/pedidos-zeladoria">
            <ArrowLeft className="h-4 w-4" />
            Voltar às categorias
          </Link>
        </Button>

        {query.isLoading ? (
          <div
            role="status"
            className="surface-card flex min-h-40 items-center justify-center p-8 text-sm text-muted-foreground"
          >
            Carregando categoria...
          </div>
        ) : query.isError ? (
          <Alert variant="destructive">
            <AlertTitle>Não foi possível carregar a categoria.</AlertTitle>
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
        ) : !categoria ? (
          <Alert variant="destructive">
            <AlertTitle>Categoria indisponível</AlertTitle>
            <AlertDescription>A categoria não existe ou está inativa.</AlertDescription>
          </Alert>
        ) : (
          <Panel
            title={`Pedidos — ${categoria.nome}`}
            description={`Categoria ${categoria.codigo}`}
          >
            <div className="flex flex-col items-center gap-3 py-8 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-soft text-primary-dark">
                <ClipboardList className="h-6 w-6" />
              </div>
              <p className="max-w-lg text-sm text-muted-foreground">
                A página da categoria está pronta. O preenchimento e o gerenciamento dos pedidos não
                fazem parte desta etapa.
              </p>
            </div>
          </Panel>
        )}
      </div>
    </AppLayout>
  );
}
