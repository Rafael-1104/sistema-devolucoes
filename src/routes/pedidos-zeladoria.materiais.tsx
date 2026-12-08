import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Ban, FileUp, Loader2, Pencil, Plus, Search, ShieldAlert } from "lucide-react";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { AppLayout } from "@/components/layout/AppLayout";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Panel } from "@/components/ui-kit/PageSection";
import {
  calcularPreviaImportacao,
  criarMaterialAdministrativo,
  editarMaterialAdministrativo,
  importarMateriaisAdministrativos,
  inativarAssociacaoAdministrativa,
  lerPlanilhaMateriais,
  listarCatalogoAdministrativo,
  useAdministradorMateriais,
  type LinhaImportacao,
  type MaterialAdmin,
  type PreviaImportacao,
  type ResultadoImportacao,
} from "@/lib/pedidos-zeladoria-materiais";

export const Route = createFileRoute("/pedidos-zeladoria/materiais")({
  head: () => ({
    meta: [
      { title: "Gerenciar materiais | Pedidos da Zeladoria" },
      { name: "description", content: "Administre o catálogo de materiais da Zeladoria." },
    ],
  }),
  component: GerenciamentoMateriais,
});

type MaterialForm = {
  codigo: string;
  descricao: string;
  categoriaCodigo: string;
};

const MATERIAIS_VAZIOS: MaterialAdmin[] = [];

function mensagemErro(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string") return message;
  }
  return "Ocorreu um erro ao processar a operação.";
}

function GerenciamentoMateriais() {
  const queryClient = useQueryClient();
  const administrador = useAdministradorMateriais();
  const catalogo = useQuery({
    queryKey: ["pedidos-zeladoria", "catalogo-administrativo"],
    queryFn: listarCatalogoAdministrativo,
    enabled: administrador.data === true,
  });

  const [pesquisa, setPesquisa] = useState("");
  const [filtroCategoria, setFiltroCategoria] = useState("todas");
  const [filtroStatus, setFiltroStatus] = useState("todos");
  const [dialogoMaterialAberto, setDialogoMaterialAberto] = useState(false);
  const [materialEditado, setMaterialEditado] = useState<MaterialAdmin | null>(null);
  const [formulario, setFormulario] = useState<MaterialForm>({
    codigo: "",
    descricao: "",
    categoriaCodigo: "",
  });
  const [erroFormulario, setErroFormulario] = useState<string | null>(null);
  const [salvandoFormulario, setSalvandoFormulario] = useState(false);
  const [operacaoEmAndamento, setOperacaoEmAndamento] = useState(false);
  const [erroOperacao, setErroOperacao] = useState<string | null>(null);
  const [associacaoParaInativar, setAssociacaoParaInativar] = useState<{
    material: MaterialAdmin;
    categoriaCodigo: number;
    categoriaNome: string;
  } | null>(null);

  const [dialogoImportacaoAberto, setDialogoImportacaoAberto] = useState(false);
  const [categoriaImportacao, setCategoriaImportacao] = useState("");
  const [arquivoSelecionado, setArquivoSelecionado] = useState("");
  const [linhasImportacao, setLinhasImportacao] = useState<LinhaImportacao[]>([]);
  const [errosPlanilha, setErrosPlanilha] = useState<string[]>([]);
  const [lendoPlanilha, setLendoPlanilha] = useState(false);
  const [importando, setImportando] = useState(false);
  const [erroImportacao, setErroImportacao] = useState<string | null>(null);
  const [resultadoImportacao, setResultadoImportacao] = useState<ResultadoImportacao | null>(null);
  const arquivoRef = useRef<HTMLInputElement>(null);

  const categorias = catalogo.data?.categorias ?? [];
  const categoriasAtivas = categorias.filter((categoria) => categoria.ativa);
  const materiais = catalogo.data?.materiais ?? MATERIAIS_VAZIOS;
  const materiaisFiltrados = useMemo(() => {
    const termo = pesquisa.trim().toLocaleLowerCase();
    return materiais.filter((material) => {
      const correspondePesquisa =
        !termo ||
        material.codigo.toLocaleLowerCase().includes(termo) ||
        material.descricao.toLocaleLowerCase().includes(termo);
      const correspondeCategoria =
        filtroCategoria === "todas" ||
        material.categorias.some(
          (associacao) => String(associacao.categoriaCodigo) === filtroCategoria,
        );
      const correspondeStatus =
        filtroStatus === "todos" ||
        (filtroStatus === "ativos" && material.ativo) ||
        (filtroStatus === "inativos" && !material.ativo);
      return correspondePesquisa && correspondeCategoria && correspondeStatus;
    });
  }, [filtroCategoria, filtroStatus, materiais, pesquisa]);

  const previa = useMemo<PreviaImportacao | null>(() => {
    if (!categoriaImportacao || !catalogo.data) return null;
    return calcularPreviaImportacao(
      linhasImportacao,
      Number(categoriaImportacao),
      catalogo.data.materiais,
    );
  }, [categoriaImportacao, catalogo.data, linhasImportacao]);

  function abrirCadastro() {
    setMaterialEditado(null);
    setFormulario({
      codigo: "",
      descricao: "",
      categoriaCodigo: categoriasAtivas[0] ? String(categoriasAtivas[0].codigo) : "",
    });
    setErroFormulario(null);
    setDialogoMaterialAberto(true);
  }

  function abrirEdicao(material: MaterialAdmin) {
    setMaterialEditado(material);
    setFormulario({
      codigo: material.codigo,
      descricao: material.descricao,
      categoriaCodigo: "",
    });
    setErroFormulario(null);
    setDialogoMaterialAberto(true);
  }

  async function salvarMaterial(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const codigo = formulario.codigo.trim();
    const descricao = formulario.descricao.trim();
    const categoriaCodigo = Number(formulario.categoriaCodigo);

    if (!codigo || !descricao) {
      setErroFormulario("Código e descrição são obrigatórios.");
      return;
    }
    if (!materialEditado && !Number.isInteger(categoriaCodigo)) {
      setErroFormulario("Selecione uma categoria ativa.");
      return;
    }
    if (
      materiais.some(
        (material) => material.codigo === codigo && material.id !== materialEditado?.id,
      )
    ) {
      setErroFormulario("Este código já está registrado no catálogo geral.");
      return;
    }

    setSalvandoFormulario(true);
    setErroFormulario(null);
    try {
      if (materialEditado) {
        await editarMaterialAdministrativo({
          materialId: materialEditado.id,
          codigo,
          descricao,
        });
      } else {
        await criarMaterialAdministrativo({
          codigo,
          descricao,
          categoriaCodigo,
        });
      }
      setDialogoMaterialAberto(false);
      await queryClient.invalidateQueries({
        queryKey: ["pedidos-zeladoria", "catalogo-administrativo"],
      });
    } catch (error) {
      setErroFormulario(mensagemErro(error));
    } finally {
      setSalvandoFormulario(false);
    }
  }

  async function confirmarInativacao() {
    if (!associacaoParaInativar) return;
    setOperacaoEmAndamento(true);
    setErroOperacao(null);
    try {
      await inativarAssociacaoAdministrativa(
        associacaoParaInativar.material.id,
        associacaoParaInativar.categoriaCodigo,
      );
      setAssociacaoParaInativar(null);
      await queryClient.invalidateQueries({
        queryKey: ["pedidos-zeladoria", "catalogo-administrativo"],
      });
    } catch (error) {
      setErroOperacao(mensagemErro(error));
    } finally {
      setOperacaoEmAndamento(false);
    }
  }

  function abrirImportacao() {
    setCategoriaImportacao(categoriasAtivas[0] ? String(categoriasAtivas[0].codigo) : "");
    setArquivoSelecionado("");
    setLinhasImportacao([]);
    setErrosPlanilha([]);
    setErroImportacao(null);
    setResultadoImportacao(null);
    if (arquivoRef.current) arquivoRef.current.value = "";
    setDialogoImportacaoAberto(true);
  }

  async function selecionarPlanilha(file: File | undefined) {
    setArquivoSelecionado(file?.name ?? "");
    setLinhasImportacao([]);
    setErrosPlanilha([]);
    setErroImportacao(null);
    setResultadoImportacao(null);
    if (!file) return;

    setLendoPlanilha(true);
    try {
      const leitura = await lerPlanilhaMateriais(file);
      setLinhasImportacao(leitura.linhas);
      setErrosPlanilha(leitura.erros);
    } catch (error) {
      setErrosPlanilha([mensagemErro(error)]);
    } finally {
      setLendoPlanilha(false);
    }
  }

  async function confirmarImportacao() {
    const codigoCategoria = Number(categoriaImportacao);
    if (
      !previa ||
      !Number.isInteger(codigoCategoria) ||
      errosPlanilha.length > 0 ||
      previa.inconsistencias.length > 0 ||
      previa.linhasUnicas.length === 0
    ) {
      return;
    }

    setImportando(true);
    setErroImportacao(null);
    try {
      const resultado = await importarMateriaisAdministrativos(
        codigoCategoria,
        previa.linhasUnicas,
      );
      setResultadoImportacao(resultado);
      await queryClient.invalidateQueries({
        queryKey: ["pedidos-zeladoria", "catalogo-administrativo"],
      });
    } catch (error) {
      setErroImportacao(mensagemErro(error));
    } finally {
      setImportando(false);
    }
  }

  const podeConfirmarImportacao =
    Boolean(previa) &&
    linhasImportacao.length > 0 &&
    errosPlanilha.length === 0 &&
    previa?.inconsistencias.length === 0 &&
    !importando &&
    !lendoPlanilha &&
    !resultadoImportacao;

  return (
    <AppLayout title="Pedidos da Zeladoria" subtitle="Gerenciamento de materiais">
      <div className="mx-auto max-w-[1400px] space-y-5">
        <Button asChild variant="ghost" className="-ml-3">
          <Link to="/pedidos-zeladoria">
            <ArrowLeft />
            Voltar às categorias
          </Link>
        </Button>

        {administrador.isLoading ? (
          <Carregando texto="Verificando permissões..." />
        ) : administrador.isError ? (
          <AlertaErro
            titulo="Não foi possível verificar o acesso administrativo."
            erro={administrador.error}
            tentarNovamente={() => void administrador.refetch()}
          />
        ) : !administrador.data ? (
          <Alert variant="destructive">
            <ShieldAlert className="h-4 w-4" />
            <AlertTitle>Acesso restrito</AlertTitle>
            <AlertDescription>
              Sua conta não está registrada como administradora de materiais.
            </AlertDescription>
          </Alert>
        ) : (
          <>
            {erroOperacao && (
              <Alert variant="destructive">
                <AlertTitle>Não foi possível concluir a operação.</AlertTitle>
                <AlertDescription>{erroOperacao}</AlertDescription>
              </Alert>
            )}

            {catalogo.isLoading ? (
              <Carregando texto="Carregando materiais e associações..." />
            ) : catalogo.isError ? (
              <AlertaErro
                titulo="Não foi possível carregar o catálogo."
                erro={catalogo.error}
                tentarNovamente={() => void catalogo.refetch()}
              />
            ) : catalogo.data ? (
              <Panel
                title="Catálogo de materiais"
                description="Os códigos são armazenados como texto. As associações e seus estados são controlados por categoria."
                action={
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" onClick={abrirImportacao}>
                      <FileUp />
                      Importar planilha
                    </Button>
                    <Button type="button" onClick={abrirCadastro}>
                      <Plus />
                      Cadastrar material
                    </Button>
                  </div>
                }
                bodyClassName="space-y-5 p-5 sm:p-6"
              >
                <div className="grid gap-3 md:grid-cols-[minmax(220px,1fr)_220px_180px]">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      type="search"
                      value={pesquisa}
                      onChange={(event) => setPesquisa(event.target.value)}
                      placeholder="Pesquisar por código ou descrição"
                      aria-label="Pesquisar materiais por código ou descrição"
                      className="pl-9"
                    />
                  </div>
                  <Select value={filtroCategoria} onValueChange={setFiltroCategoria}>
                    <SelectTrigger aria-label="Filtrar por categoria">
                      <SelectValue placeholder="Todas as categorias" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todas">Todas as categorias</SelectItem>
                      {categorias.map((categoria) => (
                        <SelectItem key={categoria.codigo} value={String(categoria.codigo)}>
                          {categoria.codigo} — {categoria.nome}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={filtroStatus} onValueChange={setFiltroStatus}>
                    <SelectTrigger aria-label="Filtrar por estado do material">
                      <SelectValue placeholder="Todos os estados" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todos">Todos os estados</SelectItem>
                      <SelectItem value="ativos">Materiais ativos</SelectItem>
                      <SelectItem value="inativos">Materiais inativos</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {materiais.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
                    Nenhum material cadastrado. Cadastre um material ou importe uma planilha.
                  </div>
                ) : materiaisFiltrados.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border px-6 py-10 text-center text-sm text-muted-foreground">
                    Nenhum material corresponde aos filtros selecionados.
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-44">Código</TableHead>
                        <TableHead>Descrição</TableHead>
                        <TableHead>Categorias e associações</TableHead>
                        <TableHead className="w-32">Estado global</TableHead>
                        <TableHead className="w-40 text-right">Ações</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {materiaisFiltrados.map((material) => (
                        <TableRow key={material.id}>
                          <TableCell className="font-medium">{material.codigo}</TableCell>
                          <TableCell>{material.descricao}</TableCell>
                          <TableCell>
                            {material.categorias.length === 0 ? (
                              <span className="text-sm text-muted-foreground">
                                Sem categorias associadas
                              </span>
                            ) : (
                              <div className="flex flex-wrap gap-2">
                                {material.categorias.map((associacao) => (
                                  <div
                                    key={associacao.categoriaCodigo}
                                    className="flex flex-wrap items-center gap-1 rounded-md border border-border px-2 py-1 text-xs"
                                  >
                                    <span>
                                      {associacao.categoriaCodigo} — {associacao.categoriaNome}
                                    </span>
                                    <span
                                      className={
                                        associacao.ativa && associacao.categoriaAtiva
                                          ? "font-medium text-emerald-700"
                                          : "font-medium text-muted-foreground"
                                      }
                                    >
                                      {associacao.ativa && associacao.categoriaAtiva
                                        ? "Ativa"
                                        : "Inativa"}
                                    </span>
                                    {associacao.ativa && (
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        className="h-7 px-2 text-xs"
                                        aria-label={`Inativar ${material.codigo} na categoria ${associacao.categoriaNome}`}
                                        onClick={() =>
                                          setAssociacaoParaInativar({
                                            material,
                                            categoriaCodigo: associacao.categoriaCodigo,
                                            categoriaNome: associacao.categoriaNome,
                                          })
                                        }
                                      >
                                        <Ban />
                                        Inativar
                                      </Button>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </TableCell>
                          <TableCell>
                            <span
                              className={
                                material.ativo
                                  ? "rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700"
                                  : "rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground"
                              }
                            >
                              {material.ativo ? "Ativo" : "Inativo"}
                            </span>
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => abrirEdicao(material)}
                            >
                              <Pencil />
                              Editar
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Panel>
            ) : null}
          </>
        )}
      </div>

      <Dialog
        open={dialogoMaterialAberto}
        onOpenChange={(aberto) => {
          if (!salvandoFormulario) setDialogoMaterialAberto(aberto);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{materialEditado ? "Editar material" : "Cadastrar material"}</DialogTitle>
            <DialogDescription>
              {materialEditado
                ? "As alterações valem para novos pedidos; os snapshots dos pedidos existentes permanecem preservados."
                : "O código é único no catálogo geral e será associado somente à categoria escolhida."}
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={(event) => void salvarMaterial(event)}>
            <div className="space-y-2">
              <Label htmlFor="material-codigo">Código</Label>
              <Input
                id="material-codigo"
                value={formulario.codigo}
                onChange={(event) =>
                  setFormulario((atual) => ({ ...atual, codigo: event.target.value }))
                }
                maxLength={500}
                autoComplete="off"
                required
              />
              <p className="text-xs text-muted-foreground">
                O valor será tratado como texto, incluindo zeros à esquerda e pontuação.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="material-descricao">Descrição</Label>
              <Input
                id="material-descricao"
                value={formulario.descricao}
                onChange={(event) =>
                  setFormulario((atual) => ({ ...atual, descricao: event.target.value }))
                }
                maxLength={2000}
                required
              />
            </div>
            {!materialEditado && (
              <div className="space-y-2">
                <Label htmlFor="material-categoria">Categoria</Label>
                <select
                  id="material-categoria"
                  value={formulario.categoriaCodigo}
                  onChange={(event) =>
                    setFormulario((atual) => ({
                      ...atual,
                      categoriaCodigo: event.target.value,
                    }))
                  }
                  required
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
                >
                  <option value="" disabled>
                    Selecione uma categoria
                  </option>
                  {categoriasAtivas.map((categoria) => (
                    <option key={categoria.codigo} value={categoria.codigo}>
                      {categoria.codigo} — {categoria.nome}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {erroFormulario && (
              <Alert variant="destructive">
                <AlertTitle>Não foi possível salvar o material.</AlertTitle>
                <AlertDescription>{erroFormulario}</AlertDescription>
              </Alert>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={salvandoFormulario}
                onClick={() => setDialogoMaterialAberto(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={salvandoFormulario}>
                {salvandoFormulario && <Loader2 className="animate-spin" />}
                {salvandoFormulario ? "Salvando..." : "Salvar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={dialogoImportacaoAberto} onOpenChange={setDialogoImportacaoAberto}>
        <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Importar planilha de materiais</DialogTitle>
            <DialogDescription>
              A prévia compara o catálogo e as associações atuais. Nenhuma alteração é aplicada
              antes da confirmação.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Categoria da planilha</Label>
              <Select
                value={categoriaImportacao}
                onValueChange={(valor) => {
                  setCategoriaImportacao(valor);
                  setArquivoSelecionado("");
                  setLinhasImportacao([]);
                  setErrosPlanilha([]);
                  setErroImportacao(null);
                  setResultadoImportacao(null);
                  if (arquivoRef.current) arquivoRef.current.value = "";
                }}
              >
                <SelectTrigger aria-label="Categoria da planilha">
                  <SelectValue placeholder="Selecione uma categoria" />
                </SelectTrigger>
                <SelectContent>
                  {categoriasAtivas.map((categoria) => (
                    <SelectItem key={categoria.codigo} value={String(categoria.codigo)}>
                      {categoria.codigo} — {categoria.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="planilha-materiais">Arquivo Excel (.xlsx ou .xls)</Label>
              <Input
                id="planilha-materiais"
                ref={arquivoRef}
                type="file"
                accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                disabled={!categoriaImportacao || lendoPlanilha || importando}
                onChange={(event) => void selecionarPlanilha(event.target.files?.[0])}
              />
              <p className="text-xs text-muted-foreground">
                Serão lidas somente as colunas Código e Descrição da primeira folha. Máximo: 20 MB.
                Códigos numéricos devem estar formatados como texto ou ter o formato de zeros
                configurado na planilha para preservá-los.
              </p>
              {arquivoSelecionado && (
                <p className="text-sm text-foreground">Arquivo: {arquivoSelecionado}</p>
              )}
            </div>

            {lendoPlanilha && <Carregando texto="Lendo e validando a planilha..." />}

            {errosPlanilha.length > 0 && (
              <Alert variant="destructive">
                <AlertTitle>A planilha contém erros.</AlertTitle>
                <AlertDescription>
                  <ul className="list-inside list-disc space-y-1">
                    {errosPlanilha.map((erro, index) => (
                      <li key={`${index}-${erro}`}>{erro}</li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            )}

            {previa && linhasImportacao.length > 0 && (
              <div className="space-y-4 rounded-lg border border-border p-4">
                <h3 className="font-semibold text-foreground">Prévia da importação</h3>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <Resumo label="Materiais novos" valor={previa.novos.length} />
                  <Resumo label="Materiais atualizados" valor={previa.atualizados.length} />
                  <Resumo label="Associações criadas" valor={previa.associacoesCriadas.length} />
                  <Resumo
                    label="Associações a inativar"
                    valor={previa.associacoesInativadas.length}
                  />
                  <Resumo
                    label="Associações a reativar"
                    valor={previa.associacoesReativadas.length}
                  />
                  <Resumo
                    label="Materiais globais a reativar"
                    valor={previa.materiaisReativados.length}
                  />
                </div>

                {previa.inconsistencias.length > 0 && (
                  <Alert variant="destructive">
                    <AlertTitle>Revisão necessária — confirmação bloqueada</AlertTitle>
                    <AlertDescription>
                      <ul className="list-inside list-disc space-y-1">
                        {previa.inconsistencias.map((inconsistencia) => (
                          <li key={inconsistencia}>{inconsistencia}</li>
                        ))}
                      </ul>
                    </AlertDescription>
                  </Alert>
                )}

                <div className="grid gap-4 md:grid-cols-2">
                  <ListaPrevia titulo="Novos" itens={previa.novos.map(formatarLinha)} />
                  <ListaPrevia
                    titulo="Atualizações"
                    itens={previa.atualizados.map((linha) => {
                      const anterior = materiais.find((item) => item.codigo === linha.codigo);
                      return `${linha.codigo}: ${anterior?.descricao ?? "—"} → ${linha.descricao}`;
                    })}
                  />
                  <ListaPrevia
                    titulo="Associações criadas"
                    itens={previa.associacoesCriadas.map(formatarLinha)}
                  />
                  <ListaPrevia
                    titulo="Associações a inativar nesta categoria"
                    itens={previa.associacoesInativadas.map(
                      (material) => `${material.codigo} — ${material.descricao}`,
                    )}
                  />
                  <ListaPrevia
                    titulo="Associações a reativar"
                    itens={previa.associacoesReativadas.map(formatarLinha)}
                  />
                  <ListaPrevia
                    titulo="Materiais globais a reativar"
                    itens={previa.materiaisReativados.map(formatarLinha)}
                  />
                </div>
              </div>
            )}

            {erroImportacao && (
              <Alert variant="destructive">
                <AlertTitle>Importação não aplicada.</AlertTitle>
                <AlertDescription>{erroImportacao}</AlertDescription>
              </Alert>
            )}

            {resultadoImportacao && <ResultadoImportacaoView resultado={resultadoImportacao} />}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={importando}
              onClick={() => setDialogoImportacaoAberto(false)}
            >
              Fechar
            </Button>
            <Button
              type="button"
              disabled={!podeConfirmarImportacao}
              onClick={() => void confirmarImportacao()}
            >
              {importando && <Loader2 className="animate-spin" />}
              {importando ? "Aplicando importação..." : "Confirmar importação"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(associacaoParaInativar)}
        onOpenChange={(aberto) => {
          if (!aberto && !operacaoEmAndamento) setAssociacaoParaInativar(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Inativar associação nesta categoria?</AlertDialogTitle>
            <AlertDialogDescription>
              O material {associacaoParaInativar?.material.codigo} será inativado somente em{" "}
              {associacaoParaInativar?.categoriaNome}. Ele continuará disponível nas demais
              categorias que mantiverem uma associação ativa.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={operacaoEmAndamento}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={operacaoEmAndamento}
              onClick={(event) => {
                event.preventDefault();
                void confirmarInativacao();
              }}
            >
              {operacaoEmAndamento && <Loader2 className="animate-spin" />}
              {operacaoEmAndamento ? "Inativando..." : "Inativar associação"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout>
  );
}

function formatarLinha(linha: LinhaImportacao): string {
  return `${linha.codigo} — ${linha.descricao}`;
}

function Carregando({ texto }: { texto: string }) {
  return (
    <div
      role="status"
      className="flex min-h-32 items-center justify-center gap-3 text-sm text-muted-foreground"
    >
      <Loader2 className="h-5 w-5 animate-spin text-primary" />
      {texto}
    </div>
  );
}

function AlertaErro({
  titulo,
  erro,
  tentarNovamente,
}: {
  titulo: string;
  erro: unknown;
  tentarNovamente: () => void;
}) {
  return (
    <Alert variant="destructive">
      <AlertTitle>{titulo}</AlertTitle>
      <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
        <span>{mensagemErro(erro)}</span>
        <Button type="button" variant="outline" onClick={tentarNovamente}>
          Tentar novamente
        </Button>
      </AlertDescription>
    </Alert>
  );
}

function Resumo({ label, valor }: { label: string; valor: number }) {
  return (
    <div className="rounded-md bg-muted/40 p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-lg font-semibold text-foreground">{valor}</p>
    </div>
  );
}

function ListaPrevia({ titulo, itens }: { titulo: string; itens: string[] }) {
  return (
    <section className="min-w-0">
      <h4 className="mb-1 text-sm font-medium text-foreground">
        {titulo} ({itens.length})
      </h4>
      {itens.length === 0 ? (
        <p className="text-xs text-muted-foreground">Nenhum.</p>
      ) : (
        <ul className="max-h-36 space-y-1 overflow-y-auto rounded-md bg-muted/30 p-2 text-xs text-muted-foreground">
          {itens.map((item, index) => (
            <li key={`${index}-${item}`} className="break-words">
              {item}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ResultadoImportacaoView({ resultado }: { resultado: ResultadoImportacao }) {
  return (
    <Alert>
      <FileUp className="h-4 w-4" />
      <AlertTitle>Importação concluída</AlertTitle>
      <AlertDescription className="space-y-3">
        <p>
          Novos: {resultado.novos}; atualizados: {resultado.atualizados}; associações criadas:{" "}
          {resultado.associacoesCriadas}; inativadas: {resultado.associacoesInativadas}; reativadas:{" "}
          {resultado.associacoesReativadas}; materiais globais reativados:{" "}
          {resultado.materiaisReativados}; materiais globais inativados:{" "}
          {resultado.materiaisGlobalmenteInativados}.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <ListaPrevia titulo="Códigos novos" itens={resultado.codigosNovos} />
          <ListaPrevia titulo="Códigos atualizados" itens={resultado.codigosAtualizados} />
          <ListaPrevia titulo="Associações criadas" itens={resultado.codigosAssociacoesCriadas} />
          <ListaPrevia
            titulo="Associações inativadas"
            itens={resultado.codigosAssociacoesInativadas}
          />
          <ListaPrevia
            titulo="Associações reativadas"
            itens={resultado.codigosAssociacoesReativadas}
          />
          <ListaPrevia
            titulo="Materiais globais inativados"
            itens={resultado.codigosMateriaisGlobalmenteInativados}
          />
        </div>
      </AlertDescription>
    </Alert>
  );
}
