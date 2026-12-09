import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Ban,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Download,
  Loader2,
  RotateCw,
  Search,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Panel } from "@/components/ui-kit/PageSection";
import { useAuth } from "@/lib/auth";
import { ordenarMateriaisPorDescricao } from "@/lib/pedidos-zeladoria-ordenacao";
import {
  buscarPedidoEmAndamento,
  cancelarPedidoZeladoria,
  criarPedidoZeladoria,
  baixarCsvPedidoZeladoria,
  finalizarPedidoZeladoria,
  listarItensDoPedido,
  listarMateriaisAtivosDaCategoria,
  listarPedidosEmAndamento,
  montarCsvPedidoZeladoria,
  registrarCsvPedidoZeladoria,
  salvarQuantidadesDoPedido,
  vincularRmPedidoZeladoria,
  useCategoriasZeladoria,
  type StatusPedidoZeladoria,
} from "@/lib/pedidos-zeladoria";

export const Route = createFileRoute("/pedidos-zeladoria/$categoriaCodigo")({
  validateSearch: (search: Record<string, unknown>) => ({
    pedidoId: typeof search["pedidoId"] === "string" ? search["pedidoId"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Pedidos da categoria | Pedidos da Zeladoria" },
      { name: "description", content: "Consulte materiais e monte pedidos da Zeladoria." },
    ],
  }),
  component: PedidosDaCategoria,
});

type EstadoSalvamento = "idle" | "saving" | "saved" | "error";
type AcaoRmPendente = { tipo: "vincular" | "corrigir"; rm: string };

function mensagemErro(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string") return message;
  }
  return "Ocorreu um erro ao consultar ou salvar os dados.";
}

function rotuloStatus(status: StatusPedidoZeladoria): string {
  switch (status) {
    case "em_montagem":
      return "Em montagem";
    case "csv_gerado":
      return "CSV gerado";
    case "rm_vinculada":
      return "RM vinculada";
    case "finalizada":
      return "Finalizada";
    case "cancelada":
      return "Cancelada";
  }
}

function PedidosDaCategoria() {
  const { categoriaCodigo } = Route.useParams();
  const { pedidoId } = Route.useSearch();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const { sessao } = useAuth();
  const usuarioId = sessao?.user.id;
  const codigo = Number(categoriaCodigo);
  const categoriaQuery = useCategoriasZeladoria();
  const categoria = categoriaQuery.data?.find((item) => item.codigo === codigo);

  const [pesquisa, setPesquisa] = useState("");
  const [itensPorPagina, setItensPorPagina] = useState(10);
  const [pagina, setPagina] = useState(1);
  const [quantidades, setQuantidades] = useState<Record<string, string>>({});
  const [errosQuantidade, setErrosQuantidade] = useState<Record<string, string>>({});
  const [estadoSalvamento, setEstadoSalvamento] = useState<EstadoSalvamento>("idle");
  const [erroSalvamento, setErroSalvamento] = useState<string | null>(null);
  const [dialogoLimparAberto, setDialogoLimparAberto] = useState(false);
  const [criandoPedido, setCriandoPedido] = useState(false);
  const [erroCriacao, setErroCriacao] = useState<string | null>(null);
  const [gerandoCsv, setGerandoCsv] = useState(false);
  const [erroCsv, setErroCsv] = useState<string | null>(null);
  const [sucessoCsv, setSucessoCsv] = useState<string | null>(null);
  const [rmInput, setRmInput] = useState("");
  const [acaoRmPendente, setAcaoRmPendente] = useState<AcaoRmPendente | null>(null);
  const [salvandoRm, setSalvandoRm] = useState(false);
  const [erroRm, setErroRm] = useState<string | null>(null);
  const [sucessoRm, setSucessoRm] = useState<string | null>(null);
  const [dialogoFinalizarAberto, setDialogoFinalizarAberto] = useState(false);
  const [finalizandoPedido, setFinalizandoPedido] = useState(false);
  const [erroFinalizacao, setErroFinalizacao] = useState<string | null>(null);
  const [sucessoFinalizacao, setSucessoFinalizacao] = useState<string | null>(null);
  const [dialogoCancelarAberto, setDialogoCancelarAberto] = useState(false);
  const [motivoCancelamento, setMotivoCancelamento] = useState("");
  const [cancelandoPedido, setCancelandoPedido] = useState(false);
  const [erroCancelamento, setErroCancelamento] = useState<string | null>(null);

  const materiaisQuery = useQuery({
    queryKey: ["pedidos-zeladoria", "materiais", codigo],
    queryFn: () => listarMateriaisAtivosDaCategoria(codigo),
    enabled: Boolean(categoria && usuarioId),
  });
  const pedidosQuery = useQuery({
    queryKey: ["pedidos-zeladoria", "em-andamento", codigo, usuarioId],
    queryFn: () => {
      if (!usuarioId) throw new Error("É necessário entrar para consultar seus pedidos.");
      return listarPedidosEmAndamento(codigo, usuarioId);
    },
    enabled: Boolean(categoria && usuarioId && !pedidoId),
  });
  const pedidoQuery = useQuery({
    queryKey: ["pedidos-zeladoria", "pedido", pedidoId, codigo, usuarioId],
    queryFn: () => {
      if (!pedidoId || !usuarioId) throw new Error("Pedido ou sessão não disponível.");
      return buscarPedidoEmAndamento(pedidoId, codigo, usuarioId);
    },
    enabled: Boolean(categoria && pedidoId && usuarioId),
  });
  const itensQuery = useQuery({
    queryKey: ["pedidos-zeladoria", "itens", pedidoId],
    queryFn: () => {
      if (!pedidoId) throw new Error("Pedido não disponível.");
      return listarItensDoPedido(pedidoId);
    },
    enabled: Boolean(pedidoId && pedidoQuery.data),
  });

  const pedidoAtualRef = useRef<string | null>(pedidoId ?? null);
  pedidoAtualRef.current = pedidoId ?? null;
  const pedidoPendenteRef = useRef<string | null>(null);
  const alteracoesPendentesRef = useRef(new Map<string, string>());
  const temporizadorRef = useRef<number | null>(null);
  const salvamentoEmAndamentoRef = useRef<Promise<boolean> | null>(null);
  const descarregarAlteracoesRef = useRef<() => Promise<boolean>>(async () => true);
  const criacaoEmAndamentoRef = useRef(false);
  const geracaoCsvEmAndamentoRef = useRef(false);
  const operacaoRmEmAndamentoRef = useRef(false);
  const finalizacaoEmAndamentoRef = useRef(false);
  const cancelamentoEmAndamentoRef = useRef(false);
  const itensCarregadosParaRef = useRef<string | null>(null);

  const descarregarAlteracoes = useCallback(async (): Promise<boolean> => {
    if (temporizadorRef.current !== null) {
      window.clearTimeout(temporizadorRef.current);
      temporizadorRef.current = null;
    }

    if (salvamentoEmAndamentoRef.current) {
      const resultado = await salvamentoEmAndamentoRef.current;
      if (!resultado) return false;
      if (alteracoesPendentesRef.current.size === 0) return true;
      return descarregarAlteracoesRef.current();
    }

    const idPedido = pedidoPendenteRef.current;
    if (!idPedido || alteracoesPendentesRef.current.size === 0) return true;

    const salvamento = (async () => {
      let concluido = false;
      setEstadoSalvamento("saving");
      setErroSalvamento(null);

      try {
        while (alteracoesPendentesRef.current.size > 0) {
          const lote = Array.from(alteracoesPendentesRef.current.entries());
          for (const [materialId] of lote) {
            alteracoesPendentesRef.current.delete(materialId);
          }

          try {
            await salvarQuantidadesDoPedido(
              idPedido,
              lote.map(([materialId, valor]) => ({
                materialId,
                quantidade: valor === "" ? 0 : Number(valor),
              })),
            );
          } catch (error) {
            for (const [materialId, valor] of lote) {
              if (!alteracoesPendentesRef.current.has(materialId)) {
                alteracoesPendentesRef.current.set(materialId, valor);
              }
            }
            throw error;
          }
        }

        concluido = true;
        if (alteracoesPendentesRef.current.size === 0) {
          pedidoPendenteRef.current = null;
        }
        if (pedidoAtualRef.current === idPedido) setEstadoSalvamento("saved");
        await queryClient.invalidateQueries({
          queryKey: ["pedidos-zeladoria", "itens", idPedido],
        });
        await queryClient.invalidateQueries({
          queryKey: ["pedidos-zeladoria", "pedido", idPedido, codigo, usuarioId],
        });
        return true;
      } catch (error) {
        if (pedidoAtualRef.current === idPedido) {
          setErroSalvamento(mensagemErro(error));
          setEstadoSalvamento("error");
        }
        return false;
      } finally {
        if (
          concluido &&
          alteracoesPendentesRef.current.size > 0 &&
          pedidoPendenteRef.current === idPedido
        ) {
          temporizadorRef.current = window.setTimeout(() => {
            temporizadorRef.current = null;
            void descarregarAlteracoesRef.current();
          }, 0);
        }
      }
    })();

    salvamentoEmAndamentoRef.current = salvamento;
    try {
      return await salvamento;
    } finally {
      if (salvamentoEmAndamentoRef.current === salvamento) {
        salvamentoEmAndamentoRef.current = null;
      }
    }
  }, [codigo, queryClient, usuarioId]);

  useEffect(() => {
    descarregarAlteracoesRef.current = descarregarAlteracoes;
  }, [descarregarAlteracoes]);

  useEffect(
    () => () => {
      if (temporizadorRef.current !== null) {
        window.clearTimeout(temporizadorRef.current);
      }
      void descarregarAlteracoesRef.current();
    },
    [],
  );

  useEffect(() => {
    if (!pedidoId) {
      itensCarregadosParaRef.current = null;
      setQuantidades({});
      setErrosQuantidade({});
      setEstadoSalvamento("idle");
      setErroSalvamento(null);
      return;
    }

    if (!itensQuery.data || itensCarregadosParaRef.current === pedidoId) return;
    const quantidadesCarregadas = Object.fromEntries(
      itensQuery.data.map((item) => [item.materialId, String(item.quantidade)]),
    );
    setQuantidades(quantidadesCarregadas);
    setErrosQuantidade({});
    setEstadoSalvamento(itensQuery.data.length > 0 ? "saved" : "idle");
    setErroSalvamento(null);
    itensCarregadosParaRef.current = pedidoId;
  }, [itensQuery.data, pedidoId]);

  useEffect(() => {
    setRmInput("");
    setAcaoRmPendente(null);
    setErroRm(null);
    setSucessoRm(null);
    setDialogoFinalizarAberto(false);
    setErroFinalizacao(null);
    setSucessoFinalizacao(null);
    setDialogoCancelarAberto(false);
    setMotivoCancelamento("");
    setErroCancelamento(null);
  }, [pedidoId]);

  const materiaisFiltrados = useMemo(() => {
    const termo = pesquisa.trim().toLocaleLowerCase();
    const materiais = ordenarMateriaisPorDescricao(materiaisQuery.data ?? []);
    if (!termo) return materiais;

    return materiais.filter(
      (material) =>
        material.codigo.toLocaleLowerCase().includes(termo) ||
        material.descricao.toLocaleLowerCase().includes(termo),
    );
  }, [materiaisQuery.data, pesquisa]);
  const totalPaginas = Math.max(1, Math.ceil(materiaisFiltrados.length / itensPorPagina));
  const paginaAtual = Math.min(pagina, totalPaginas);
  const materiaisVisiveis = materiaisFiltrados.slice(
    (paginaAtual - 1) * itensPorPagina,
    paginaAtual * itensPorPagina,
  );
  const materiaisSelecionados = (materiaisQuery.data ?? []).filter(
    (material) => Number(quantidades[material.id] ?? 0) > 0,
  ).length;
  const existemQuantidades = Object.values(quantidades).some((value) => Number(value) > 0);
  const quantidadesPendentes = useMemo(() => {
    if (!itensQuery.data) return false;
    const quantidadesSalvas = new Map(
      itensQuery.data.map((item) => [item.materialId, item.quantidade]),
    );
    const idsMateriais = new Set([...quantidadesSalvas.keys(), ...Object.keys(quantidades)]);

    return Array.from(idsMateriais).some(
      (materialId) =>
        Number(quantidades[materialId] ?? 0) !== (quantidadesSalvas.get(materialId) ?? 0),
    );
  }, [itensQuery.data, quantidades]);
  const csvDesatualizado = Boolean(
    pedidoQuery.data?.csvConteudoVersao !== null &&
    pedidoQuery.data?.csvConteudoVersao !== undefined &&
    (pedidoQuery.data.csvConteudoVersao !== pedidoQuery.data.conteudoVersao ||
      quantidadesPendentes),
  );
  const pedidoEditavel =
    pedidoQuery.data?.status === "em_montagem" || pedidoQuery.data?.status === "csv_gerado";
  const podeGerarCsv =
    pedidoEditavel &&
    ((itensQuery.data?.length ?? 0) > 0 || existemQuantidades) &&
    !itensQuery.isLoading &&
    !itensQuery.isError &&
    !Object.keys(errosQuantidade).length &&
    !gerandoCsv;

  function agendarSalvamento(atraso = 500) {
    if (temporizadorRef.current !== null) window.clearTimeout(temporizadorRef.current);
    temporizadorRef.current = window.setTimeout(() => {
      temporizadorRef.current = null;
      void descarregarAlteracoesRef.current();
    }, atraso);
  }

  function alterarQuantidade(materialId: string, valor: string) {
    if (!pedidoId) return;
    if (!/^\d*$/.test(valor)) {
      setErrosQuantidade((anteriores) => ({
        ...anteriores,
        [materialId]: "Informe somente números inteiros positivos.",
      }));
      return;
    }

    const quantidade = valor === "" ? 0 : Number(valor);
    if (!Number.isSafeInteger(quantidade) || quantidade > 2_147_483_647) {
      setErrosQuantidade((anteriores) => ({
        ...anteriores,
        [materialId]: "A quantidade excede o limite permitido.",
      }));
      return;
    }

    setErrosQuantidade((anteriores) => {
      const seguintes = { ...anteriores };
      delete seguintes[materialId];
      return seguintes;
    });
    setQuantidades((anteriores) => ({ ...anteriores, [materialId]: valor }));
    setErroCsv(null);
    setSucessoCsv(null);
    pedidoPendenteRef.current = pedidoId;
    alteracoesPendentesRef.current.set(materialId, valor);
    setErroSalvamento(null);
    setEstadoSalvamento("saving");
    agendarSalvamento();
  }

  async function voltarAosPedidos() {
    if (!(await descarregarAlteracoesRef.current())) return;
    await navigate({ search: { pedidoId: undefined } });
  }

  async function iniciarPedido() {
    if (!categoria || !usuarioId || criacaoEmAndamentoRef.current) return;
    criacaoEmAndamentoRef.current = true;
    setCriandoPedido(true);
    setErroCriacao(null);

    try {
      const pedido = await criarPedidoZeladoria(categoria.codigo);
      await queryClient.invalidateQueries({
        queryKey: ["pedidos-zeladoria", "em-andamento", categoria.codigo, usuarioId],
      });
      await navigate({ search: { pedidoId: pedido.id } });
    } catch (error) {
      setErroCriacao(mensagemErro(error));
    } finally {
      criacaoEmAndamentoRef.current = false;
      setCriandoPedido(false);
    }
  }

  function limparQuantidades() {
    if (!pedidoId) return;
    const idsSelecionados = Object.entries(quantidades)
      .filter(([, value]) => Number(value) > 0)
      .map(([materialId]) => materialId);
    if (idsSelecionados.length === 0) return;

    setQuantidades((anteriores) => {
      const seguintes = { ...anteriores };
      for (const materialId of idsSelecionados) seguintes[materialId] = "";
      return seguintes;
    });
    setErrosQuantidade({});
    setErroCsv(null);
    setSucessoCsv(null);
    pedidoPendenteRef.current = pedidoId;
    for (const materialId of idsSelecionados) {
      alteracoesPendentesRef.current.set(materialId, "");
    }
    setErroSalvamento(null);
    setEstadoSalvamento("saving");
    agendarSalvamento(0);
  }

  async function gerarCsv() {
    const pedidoAtual = pedidoQuery.data;
    if (
      !pedidoId ||
      !categoria ||
      !pedidoAtual ||
      geracaoCsvEmAndamentoRef.current ||
      (pedidoAtual.status !== "em_montagem" && pedidoAtual.status !== "csv_gerado")
    ) {
      return;
    }

    geracaoCsvEmAndamentoRef.current = true;
    setGerandoCsv(true);
    setErroCsv(null);
    setSucessoCsv(null);

    try {
      if (Object.keys(errosQuantidade).length > 0) {
        throw new Error("Corrija as quantidades inválidas antes de gerar o CSV.");
      }

      const salvamentoConcluido = await descarregarAlteracoesRef.current();
      if (!salvamentoConcluido) {
        throw new Error(
          "Não foi possível salvar as alterações pendentes. Corrija o erro de salvamento e tente novamente.",
        );
      }

      const resultadoPedido = await pedidoQuery.refetch();
      if (resultadoPedido.isError || !resultadoPedido.data) {
        throw resultadoPedido.error ?? new Error("Não foi possível atualizar o pedido.");
      }
      const pedidoParaCsv = resultadoPedido.data;

      if (pedidoParaCsv.status !== "em_montagem" && pedidoParaCsv.status !== "csv_gerado") {
        throw new Error("Este pedido não está disponível para gerar CSV.");
      }

      const resultadoItens = await itensQuery.refetch();
      if (resultadoItens.isError || !resultadoItens.data) {
        throw resultadoItens.error ?? new Error("Não foi possível atualizar os itens do pedido.");
      }

      const conteudoCsv = montarCsvPedidoZeladoria(resultadoItens.data);
      await registrarCsvPedidoZeladoria(pedidoParaCsv.id, pedidoParaCsv.conteudoVersao);
      baixarCsvPedidoZeladoria(
        pedidoParaCsv.identificador,
        categoria.codigo,
        categoria.nome,
        conteudoCsv,
      );

      queryClient.setQueryData<typeof pedidoParaCsv>(
        ["pedidos-zeladoria", "pedido", pedidoId, codigo, usuarioId],
        (atual) =>
          atual
            ? {
                ...atual,
                status: "csv_gerado",
                csvConteudoVersao: pedidoParaCsv.conteudoVersao,
              }
            : atual,
      );
      void queryClient.invalidateQueries({
        queryKey: ["pedidos-zeladoria", "pedido", pedidoId, codigo, usuarioId],
      });
      setSucessoCsv("CSV registrado e download iniciado.");
    } catch (error) {
      const detalhe = mensagemErro(error);
      if (detalhe.toLocaleLowerCase().includes("conteudo do pedido mudou")) {
        await Promise.all([pedidoQuery.refetch(), itensQuery.refetch()]);
        setErroCsv(
          "O conteúdo do pedido mudou durante a geração. Os dados foram atualizados; gere o CSV novamente.",
        );
      } else {
        setErroCsv(detalhe);
      }
    } finally {
      geracaoCsvEmAndamentoRef.current = false;
      setGerandoCsv(false);
    }
  }

  function solicitarAcaoRm() {
    const pedidoAtual = pedidoQuery.data;
    const rm = rmInput.trim();
    if (!pedidoAtual) return;
    if (!rm) {
      setErroRm("Informe o número da RM gerado pelo ARECO.");
      return;
    }

    if (pedidoAtual.status === "em_montagem") {
      setErroRm("Gere e registre o CSV atualizado antes de vincular a RM.");
      return;
    }

    if (pedidoAtual.status !== "csv_gerado" && pedidoAtual.status !== "rm_vinculada") {
      setErroRm("Este pedido não está disponível para vincular ou corrigir a RM.");
      return;
    }

    if (
      pedidoAtual.csvConteudoVersao === null ||
      pedidoAtual.csvConteudoVersao !== pedidoAtual.conteudoVersao ||
      csvDesatualizado ||
      quantidadesPendentes ||
      estadoSalvamento === "saving" ||
      estadoSalvamento === "error"
    ) {
      setErroRm("Salve as quantidades e gere novamente o CSV antes de vincular ou corrigir a RM.");
      return;
    }

    const tipo = pedidoAtual.status === "rm_vinculada" ? "corrigir" : "vincular";
    if (tipo === "corrigir" && pedidoAtual.rm === rm) {
      setErroRm("A nova RM deve ser diferente da RM atualmente vinculada.");
      return;
    }

    setErroRm(null);
    setSucessoRm(null);
    setAcaoRmPendente({ tipo, rm });
  }

  async function confirmarAcaoRm() {
    const acao = acaoRmPendente;
    if (!pedidoId || !acao || operacaoRmEmAndamentoRef.current) return;

    operacaoRmEmAndamentoRef.current = true;
    setSalvandoRm(true);
    setErroRm(null);
    setSucessoRm(null);

    try {
      const salvamentoConcluido = await descarregarAlteracoesRef.current();
      if (!salvamentoConcluido) {
        throw new Error(
          "Não foi possível salvar as alterações pendentes. Corrija o erro e tente novamente.",
        );
      }

      const resultadoPedido = await pedidoQuery.refetch();
      if (resultadoPedido.isError || !resultadoPedido.data) {
        throw resultadoPedido.error ?? new Error("Não foi possível atualizar o pedido.");
      }

      const pedidoAtualizado = resultadoPedido.data;
      if (
        pedidoAtualizado.csvConteudoVersao === null ||
        pedidoAtualizado.csvConteudoVersao !== pedidoAtualizado.conteudoVersao
      ) {
        throw new Error("O CSV está desatualizado. Gere um novo arquivo antes da operação.");
      }
      if (acao.tipo === "vincular" && pedidoAtualizado.status !== "csv_gerado") {
        throw new Error("O pedido não está mais disponível para vincular a RM.");
      }
      if (acao.tipo === "corrigir" && pedidoAtualizado.status !== "rm_vinculada") {
        throw new Error("O pedido não está mais disponível para corrigir a RM.");
      }

      const pedidoComRm = await vincularRmPedidoZeladoria(pedidoId, acao.rm);
      queryClient.setQueryData(
        ["pedidos-zeladoria", "pedido", pedidoId, codigo, usuarioId],
        pedidoComRm,
      );
      void queryClient.invalidateQueries({
        queryKey: ["pedidos-zeladoria", "em-andamento", codigo, usuarioId],
      });
      setRmInput("");
      setAcaoRmPendente(null);
      setSucessoRm(
        acao.tipo === "vincular"
          ? `RM ${acao.rm} vinculada ao pedido.`
          : `RM corrigida para ${acao.rm}.`,
      );
    } catch (error) {
      const detalhe = mensagemErro(error);
      setErroRm(
        detalhe.toLocaleLowerCase().includes("conteudo do pedido mudou") ||
          detalhe.toLocaleLowerCase().includes("csv desatualizado")
          ? "O conteúdo do pedido mudou. Atualize os dados e gere novamente o CSV antes de tentar."
          : detalhe,
      );
      setAcaoRmPendente(null);
    } finally {
      operacaoRmEmAndamentoRef.current = false;
      setSalvandoRm(false);
    }
  }

  async function finalizarPedido() {
    const pedidoAtual = pedidoQuery.data;
    if (
      !pedidoId ||
      !pedidoAtual ||
      pedidoAtual.status !== "rm_vinculada" ||
      !pedidoAtual.rm ||
      finalizacaoEmAndamentoRef.current
    ) {
      return;
    }

    finalizacaoEmAndamentoRef.current = true;
    setFinalizandoPedido(true);
    setErroFinalizacao(null);
    setSucessoFinalizacao(null);

    try {
      const salvamentoConcluido = await descarregarAlteracoesRef.current();
      if (!salvamentoConcluido) {
        throw new Error(
          "Não foi possível salvar as alterações pendentes. Corrija o erro e tente novamente.",
        );
      }

      const resultadoPedido = await pedidoQuery.refetch();
      if (resultadoPedido.isError || !resultadoPedido.data) {
        throw resultadoPedido.error ?? new Error("Não foi possível atualizar o pedido.");
      }

      const pedidoAtualizado = resultadoPedido.data;
      if (
        pedidoAtualizado.status !== "rm_vinculada" ||
        !pedidoAtualizado.rm ||
        pedidoAtualizado.csvConteudoVersao === null ||
        pedidoAtualizado.csvConteudoVersao !== pedidoAtualizado.conteudoVersao
      ) {
        throw new Error(
          "O pedido não está mais disponível para finalização ou o CSV está desatualizado.",
        );
      }

      const pedidoFinalizado = await finalizarPedidoZeladoria(pedidoId);
      if (pedidoFinalizado.status !== "finalizada" || !pedidoFinalizado.finalizadoEm) {
        throw new Error("O Supabase não confirmou o status e a data de finalização do pedido.");
      }
      queryClient.setQueryData(
        ["pedidos-zeladoria", "pedido", pedidoId, codigo, usuarioId],
        pedidoFinalizado,
      );
      void queryClient.invalidateQueries({
        queryKey: ["pedidos-zeladoria", "em-andamento", codigo, usuarioId],
      });
      setDialogoFinalizarAberto(false);
      setSucessoFinalizacao(
        `Pedido finalizado em ${new Date(pedidoFinalizado.finalizadoEm).toLocaleString("pt-BR")}.`,
      );
    } catch (error) {
      setErroFinalizacao(mensagemErro(error));
      setDialogoFinalizarAberto(false);
    } finally {
      finalizacaoEmAndamentoRef.current = false;
      setFinalizandoPedido(false);
    }
  }

  async function cancelarPedido() {
    const pedidoAtual = pedidoQuery.data;
    const motivo = motivoCancelamento.trim();
    if (
      !pedidoId ||
      !pedidoAtual ||
      (pedidoAtual.status !== "em_montagem" && pedidoAtual.status !== "csv_gerado") ||
      !motivo ||
      cancelamentoEmAndamentoRef.current
    ) {
      return;
    }

    cancelamentoEmAndamentoRef.current = true;
    setCancelandoPedido(true);
    setErroCancelamento(null);

    try {
      const salvamentoConcluido = await descarregarAlteracoesRef.current();
      if (!salvamentoConcluido) {
        throw new Error(
          "Não foi possível salvar as alterações pendentes. Corrija o erro e tente novamente.",
        );
      }

      const resultadoPedido = await pedidoQuery.refetch();
      if (resultadoPedido.isError || !resultadoPedido.data) {
        throw resultadoPedido.error ?? new Error("Não foi possível atualizar o pedido.");
      }

      if (
        resultadoPedido.data.status !== "em_montagem" &&
        resultadoPedido.data.status !== "csv_gerado"
      ) {
        throw new Error("Este pedido não está mais disponível para cancelamento.");
      }

      const pedidoCancelado = await cancelarPedidoZeladoria(pedidoId, motivo);
      queryClient.setQueryData(
        ["pedidos-zeladoria", "pedido", pedidoId, codigo, usuarioId],
        pedidoCancelado,
      );
      await queryClient.invalidateQueries({
        queryKey: ["pedidos-zeladoria", "em-andamento", codigo, usuarioId],
      });
      setDialogoCancelarAberto(false);
      setMotivoCancelamento("");
    } catch (error) {
      setErroCancelamento(mensagemErro(error));
    } finally {
      cancelamentoEmAndamentoRef.current = false;
      setCancelandoPedido(false);
    }
  }

  const categoriaCarregando = categoriaQuery.isLoading;
  const categoriaErro = categoriaQuery.isError;

  return (
    <AppLayout
      title="Pedidos da Zeladoria"
      subtitle={categoria ? `${categoria.codigo} — ${categoria.nome}` : "Categoria selecionada"}
    >
      <div className="mx-auto max-w-[1200px] space-y-5">
        <Button asChild variant="ghost" className="-ml-3">
          <Link to="/pedidos-zeladoria">
            <ArrowLeft />
            Voltar às categorias
          </Link>
        </Button>

        {categoriaCarregando ? (
          <div
            role="status"
            className="surface-card flex min-h-40 items-center justify-center gap-3 p-8 text-sm text-muted-foreground"
          >
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
            Carregando categoria...
          </div>
        ) : categoriaErro ? (
          <Alert variant="destructive">
            <AlertTitle>Não foi possível carregar a categoria.</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span>{mensagemErro(categoriaQuery.error)}</span>
              <Button variant="outline" onClick={() => void categoriaQuery.refetch()}>
                Tentar novamente
              </Button>
            </AlertDescription>
          </Alert>
        ) : !categoria ? (
          <Alert variant="destructive">
            <AlertTitle>Categoria indisponível</AlertTitle>
            <AlertDescription>A categoria não existe ou está inativa.</AlertDescription>
          </Alert>
        ) : pedidoId ? (
          <section className="space-y-5">
            {pedidoQuery.isLoading ? (
              <Carregando texto="Carregando pedido..." />
            ) : pedidoQuery.isError ? (
              <AlertaErro
                titulo="Não foi possível abrir o pedido."
                erro={pedidoQuery.error}
                tentarNovamente={() => void pedidoQuery.refetch()}
              />
            ) : pedidoQuery.data ? (
              <>
                <Panel
                  title={`Pedido ${pedidoQuery.data.identificador}`}
                  description={`${rotuloStatus(pedidoQuery.data.status)} · atualizado em ${new Date(
                    pedidoQuery.data.alteradoEm,
                  ).toLocaleString("pt-BR")}`}
                  bodyClassName="space-y-4 p-5 sm:p-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm text-muted-foreground">
                      Materiais selecionados:{" "}
                      <strong className="text-foreground">{materiaisSelecionados}</strong>
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <EstadoDoSalvamento
                        estado={estadoSalvamento}
                        erro={erroSalvamento}
                        tentarNovamente={() => void descarregarAlteracoesRef.current()}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        disabled={!pedidoEditavel || !existemQuantidades || gerandoCsv}
                        onClick={() => setDialogoLimparAberto(true)}
                      >
                        <Trash2 />
                        Limpar quantidades
                      </Button>
                      {(pedidoQuery.data.status === "em_montagem" ||
                        pedidoQuery.data.status === "csv_gerado") && (
                        <Button
                          type="button"
                          variant="destructive"
                          disabled={
                            cancelandoPedido || gerandoCsv || salvandoRm || finalizandoPedido
                          }
                          onClick={() => {
                            setErroCancelamento(null);
                            setDialogoCancelarAberto(true);
                          }}
                        >
                          <Ban />
                          Cancelar pedido
                        </Button>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col gap-3 rounded-lg border border-border p-3 sm:flex-row sm:items-center sm:justify-between">
                    <div aria-live="polite">
                      {pedidoQuery.data.csvConteudoVersao === null ? (
                        <p className="text-sm text-muted-foreground">CSV ainda não gerado.</p>
                      ) : csvDesatualizado ? (
                        <p className="text-sm font-medium text-amber-700">
                          CSV desatualizado. Gere novamente antes de vincular a RM.
                        </p>
                      ) : (
                        <p className="text-sm font-medium text-emerald-700">CSV atualizado.</p>
                      )}
                    </div>
                    <Button type="button" disabled={!podeGerarCsv} onClick={() => void gerarCsv()}>
                      {gerandoCsv ? <Loader2 className="animate-spin" /> : <Download />}
                      {gerandoCsv ? "Gerando CSV..." : "Gerar CSV"}
                    </Button>
                  </div>
                  {csvDesatualizado && (
                    <Alert>
                      <AlertTitle>O CSV não corresponde à versão atual do pedido.</AlertTitle>
                      <AlertDescription>
                        As quantidades foram alteradas. Gere um novo arquivo antes de vincular a RM.
                      </AlertDescription>
                    </Alert>
                  )}
                  {erroCsv && (
                    <Alert variant="destructive">
                      <AlertTitle>Não foi possível gerar o CSV.</AlertTitle>
                      <AlertDescription>{erroCsv}</AlertDescription>
                    </Alert>
                  )}
                  {sucessoCsv && (
                    <Alert>
                      <AlertTitle>CSV gerado</AlertTitle>
                      <AlertDescription>{sucessoCsv}</AlertDescription>
                    </Alert>
                  )}

                  <Panel
                    title="RM do ARECO"
                    description="Vincule a RM após gerar o CSV atualizado. A correção fica registrada no pedido."
                    bodyClassName="space-y-4 p-5 sm:p-6"
                  >
                    {pedidoQuery.data.status === "em_montagem" ? (
                      <Alert>
                        <AlertTitle>O CSV precisa estar atualizado</AlertTitle>
                        <AlertDescription>
                          Gere e registre o CSV para habilitar o vínculo da RM. A RPC disponível no
                          banco não aceita vínculo enquanto o pedido está em montagem.
                        </AlertDescription>
                      </Alert>
                    ) : pedidoQuery.data.status === "csv_gerado" ||
                      pedidoQuery.data.status === "rm_vinculada" ? (
                      <>
                        {pedidoQuery.data.status === "rm_vinculada" && (
                          <div className="space-y-1 text-sm">
                            <p>
                              RM atual:{" "}
                              <strong className="text-foreground">
                                {pedidoQuery.data.rm ?? "Não informada"}
                              </strong>
                            </p>
                            {pedidoQuery.data.rmOriginal && (
                              <p className="text-muted-foreground">
                                RM vinculada originalmente: {pedidoQuery.data.rmOriginal}
                              </p>
                            )}
                            {pedidoQuery.data.rmVinculadaEm && (
                              <p className="text-muted-foreground">
                                Vinculada em{" "}
                                {new Date(pedidoQuery.data.rmVinculadaEm).toLocaleString("pt-BR")}
                                {pedidoQuery.data.rmVinculadaPor === usuarioId ? " por você" : ""}
                              </p>
                            )}
                            {pedidoQuery.data.rmCorrigidaDe && pedidoQuery.data.rmCorrigidaEm && (
                              <p className="text-muted-foreground">
                                Última correção: {pedidoQuery.data.rmCorrigidaDe} →{" "}
                                {pedidoQuery.data.rm} em{" "}
                                {new Date(pedidoQuery.data.rmCorrigidaEm).toLocaleString("pt-BR")}
                                {pedidoQuery.data.rmCorrigidaPor === usuarioId ? " por você" : ""}
                              </p>
                            )}
                          </div>
                        )}
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                          <div className="w-full space-y-2 sm:max-w-sm">
                            <label htmlFor="rm-areco" className="text-sm font-medium">
                              {pedidoQuery.data.status === "rm_vinculada"
                                ? "Nova RM"
                                : "Número da RM"}
                            </label>
                            <Input
                              id="rm-areco"
                              type="text"
                              value={rmInput}
                              disabled={salvandoRm}
                              onChange={(event) => {
                                setRmInput(event.target.value);
                                setErroRm(null);
                                setSucessoRm(null);
                              }}
                              placeholder={
                                pedidoQuery.data.status === "rm_vinculada"
                                  ? "Informe a RM corrigida"
                                  : "Informe a RM gerada pelo ARECO"
                              }
                              aria-label="Número da RM do ARECO"
                            />
                          </div>
                          <Button
                            type="button"
                            onClick={solicitarAcaoRm}
                            disabled={
                              salvandoRm ||
                              !rmInput.trim() ||
                              (pedidoQuery.data.status !== "csv_gerado" &&
                                pedidoQuery.data.status !== "rm_vinculada") ||
                              !pedidoQuery.data.csvConteudoVersao ||
                              pedidoQuery.data.csvConteudoVersao !==
                                pedidoQuery.data.conteudoVersao ||
                              csvDesatualizado ||
                              quantidadesPendentes ||
                              estadoSalvamento === "saving" ||
                              estadoSalvamento === "error"
                            }
                          >
                            {salvandoRm ? <Loader2 className="animate-spin" /> : null}
                            {salvandoRm
                              ? "Salvando RM..."
                              : pedidoQuery.data.status === "rm_vinculada"
                                ? "Corrigir RM"
                                : "Vincular RM"}
                          </Button>
                        </div>
                      </>
                    ) : (
                      <Alert>
                        <AlertTitle>Pedido bloqueado</AlertTitle>
                        <AlertDescription>
                          Não é possível vincular ou corrigir a RM neste estado do pedido.
                        </AlertDescription>
                      </Alert>
                    )}
                    {erroRm && (
                      <Alert variant="destructive">
                        <AlertTitle>Não foi possível vincular ou corrigir a RM.</AlertTitle>
                        <AlertDescription>{erroRm}</AlertDescription>
                      </Alert>
                    )}
                    {sucessoRm && (
                      <Alert>
                        <AlertTitle>RM atualizada</AlertTitle>
                        <AlertDescription>{sucessoRm}</AlertDescription>
                      </Alert>
                    )}
                  </Panel>

                  {pedidoQuery.data.status === "rm_vinculada" && (
                    <Panel
                      title="Finalização"
                      description="Após finalizar, o pedido ficará bloqueado para alterações."
                      bodyClassName="space-y-4 p-5 sm:p-6"
                    >
                      <p className="text-sm text-muted-foreground">
                        A RM {pedidoQuery.data.rm ?? "—"} está vinculada. Confirme a finalização
                        para concluir o pedido.
                      </p>
                      <Button
                        type="button"
                        onClick={() => {
                          setErroFinalizacao(null);
                          setDialogoFinalizarAberto(true);
                        }}
                        disabled={
                          finalizandoPedido ||
                          !pedidoQuery.data.rm ||
                          pedidoQuery.data.csvConteudoVersao === null ||
                          pedidoQuery.data.csvConteudoVersao !== pedidoQuery.data.conteudoVersao
                        }
                      >
                        {finalizandoPedido ? <Loader2 className="animate-spin" /> : <CircleCheck />}
                        {finalizandoPedido ? "Finalizando pedido..." : "Finalizar pedido"}
                      </Button>
                      {erroFinalizacao && (
                        <Alert variant="destructive">
                          <AlertTitle>Não foi possível finalizar o pedido.</AlertTitle>
                          <AlertDescription>{erroFinalizacao}</AlertDescription>
                        </Alert>
                      )}
                    </Panel>
                  )}
                  {pedidoQuery.data.status === "finalizada" && (
                    <Alert>
                      <AlertTitle>Pedido finalizado</AlertTitle>
                      <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                        <span>
                          {pedidoQuery.data.finalizadoEm
                            ? `Finalizado em ${new Date(pedidoQuery.data.finalizadoEm).toLocaleString("pt-BR")}.`
                            : "O pedido está finalizado."}
                        </span>
                        <Button asChild variant="outline">
                          <Link to="/pedidos-zeladoria/historico" search={{ pedidoId: pedidoId }}>
                            Consultar pedido
                          </Link>
                        </Button>
                      </AlertDescription>
                    </Alert>
                  )}
                  {pedidoQuery.data.status === "cancelada" && (
                    <Alert>
                      <AlertTitle>Pedido cancelado</AlertTitle>
                      <AlertDescription className="space-y-1">
                        {pedidoQuery.data.canceladoEm && (
                          <p>
                            Cancelado em{" "}
                            {new Date(pedidoQuery.data.canceladoEm).toLocaleString("pt-BR")}.
                          </p>
                        )}
                        {pedidoQuery.data.motivoCancelamento && (
                          <p>Motivo: {pedidoQuery.data.motivoCancelamento}</p>
                        )}
                      </AlertDescription>
                    </Alert>
                  )}
                  {sucessoFinalizacao && pedidoQuery.data.status !== "finalizada" && (
                    <Alert>
                      <AlertTitle>Pedido finalizado</AlertTitle>
                      <AlertDescription>{sucessoFinalizacao}</AlertDescription>
                    </Alert>
                  )}

                  {materiaisQuery.isLoading ? (
                    <Carregando texto="Carregando materiais..." />
                  ) : materiaisQuery.isError ? (
                    <AlertaErro
                      titulo="Não foi possível carregar os materiais."
                      erro={materiaisQuery.error}
                      tentarNovamente={() => void materiaisQuery.refetch()}
                    />
                  ) : itensQuery.isLoading ? (
                    <Carregando texto="Carregando itens salvos..." />
                  ) : itensQuery.isError ? (
                    <AlertaErro
                      titulo="Não foi possível carregar os itens deste pedido."
                      erro={itensQuery.error}
                      tentarNovamente={() => void itensQuery.refetch()}
                    />
                  ) : (
                    <>
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="relative w-full sm:max-w-sm">
                          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                          <Input
                            type="search"
                            value={pesquisa}
                            onChange={(event) => {
                              setPesquisa(event.target.value);
                              setPagina(1);
                            }}
                            placeholder="Pesquisar por código ou descrição"
                            aria-label="Pesquisar materiais por código ou descrição"
                            className="pl-9"
                          />
                        </div>
                        <label className="flex items-center gap-2 text-sm text-muted-foreground">
                          Itens por página
                          <select
                            value={itensPorPagina}
                            onChange={(event) => {
                              setItensPorPagina(Number(event.target.value));
                              setPagina(1);
                            }}
                            className="h-9 rounded-md border border-input bg-background px-2 text-foreground"
                            aria-label="Itens por página"
                          >
                            {[10, 20, 50].map((tamanho) => (
                              <option key={tamanho} value={tamanho}>
                                {tamanho}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>

                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-40">Código</TableHead>
                            <TableHead>Descrição</TableHead>
                            <TableHead className="w-36 text-right">Quantidade</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {materiaisVisiveis.map((material) => (
                            <TableRow key={material.id}>
                              <TableCell className="font-medium">{material.codigo}</TableCell>
                              <TableCell>{material.descricao}</TableCell>
                              <TableCell>
                                <div className="ml-auto max-w-32">
                                  <Input
                                    type="text"
                                    inputMode="numeric"
                                    pattern="[0-9]*"
                                    maxLength={10}
                                    disabled={!pedidoEditavel || gerandoCsv}
                                    value={quantidades[material.id] ?? ""}
                                    onChange={(event) =>
                                      alterarQuantidade(material.id, event.target.value)
                                    }
                                    aria-label={`Quantidade para ${material.codigo} — ${material.descricao}`}
                                    aria-invalid={Boolean(errosQuantidade[material.id])}
                                    aria-describedby={
                                      errosQuantidade[material.id]
                                        ? `erro-quantidade-${material.id}`
                                        : undefined
                                    }
                                    className="text-right"
                                  />
                                  {errosQuantidade[material.id] && (
                                    <p
                                      id={`erro-quantidade-${material.id}`}
                                      className="mt-1 text-xs text-destructive"
                                    >
                                      {errosQuantidade[material.id]}
                                    </p>
                                  )}
                                </div>
                              </TableCell>
                            </TableRow>
                          ))}
                          {materiaisFiltrados.length === 0 && (
                            <TableRow>
                              <TableCell
                                colSpan={3}
                                className="py-10 text-center text-muted-foreground"
                              >
                                {materiaisQuery.data?.length
                                  ? "Nenhum material corresponde à pesquisa."
                                  : "Nenhum material ativo está associado a esta categoria."}
                              </TableCell>
                            </TableRow>
                          )}
                        </TableBody>
                      </Table>

                      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
                        <span>
                          {materiaisFiltrados.length === 0
                            ? "Nenhum material"
                            : `Exibindo ${(paginaAtual - 1) * itensPorPagina + 1}–${Math.min(
                                paginaAtual * itensPorPagina,
                                materiaisFiltrados.length,
                              )} de ${materiaisFiltrados.length}`}
                        </span>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={paginaAtual <= 1}
                            onClick={() => setPagina((atual) => Math.max(1, atual - 1))}
                            aria-label="Página anterior"
                          >
                            <ChevronLeft />
                            Anterior
                          </Button>
                          <span aria-live="polite">
                            Página {paginaAtual} de {totalPaginas}
                          </span>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={paginaAtual >= totalPaginas}
                            onClick={() => setPagina((atual) => Math.min(totalPaginas, atual + 1))}
                            aria-label="Próxima página"
                          >
                            Próxima
                            <ChevronRight />
                          </Button>
                        </div>
                      </div>
                    </>
                  )}
                </Panel>

                <Button type="button" variant="outline" onClick={() => void voltarAosPedidos()}>
                  <ArrowLeft />
                  Voltar aos pedidos em andamento
                </Button>
              </>
            ) : null}
          </section>
        ) : (
          <div className="space-y-5">
            <Panel
              title={`Pedidos — ${categoria.nome}`}
              description={`Categoria ${categoria.codigo}. Você pode manter mais de um pedido em montagem.`}
              bodyClassName="space-y-5 p-5 sm:p-6"
            >
              {erroCriacao && (
                <Alert variant="destructive">
                  <AlertTitle>Não foi possível iniciar o pedido.</AlertTitle>
                  <AlertDescription>{erroCriacao}</AlertDescription>
                </Alert>
              )}
              <Button type="button" onClick={() => void iniciarPedido()} disabled={criandoPedido}>
                {criandoPedido ? <Loader2 className="animate-spin" /> : null}
                {criandoPedido ? "Criando pedido..." : "Iniciar novo pedido"}
              </Button>
            </Panel>

            <Panel
              title="Pedidos em andamento"
              description="Retome um pedido desta categoria para continuar a montagem."
              bodyClassName="p-5 sm:p-6"
            >
              {pedidosQuery.isLoading ? (
                <Carregando texto="Carregando pedidos..." />
              ) : pedidosQuery.isError ? (
                <AlertaErro
                  titulo="Não foi possível carregar seus pedidos."
                  erro={pedidosQuery.error}
                  tentarNovamente={() => void pedidosQuery.refetch()}
                />
              ) : pedidosQuery.data?.length ? (
                <ul className="divide-y divide-border">
                  {pedidosQuery.data.map((pedido) => (
                    <li
                      key={pedido.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0"
                    >
                      <div>
                        <p className="font-semibold text-foreground">{pedido.identificador}</p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {rotuloStatus(pedido.status)} · atualizado em{" "}
                          {new Date(pedido.alteradoEm).toLocaleString("pt-BR")}
                        </p>
                      </div>
                      <Button asChild variant="outline">
                        <Link
                          to="/pedidos-zeladoria/$categoriaCodigo"
                          params={{ categoriaCodigo }}
                          search={{ pedidoId: pedido.id }}
                        >
                          Continuar pedido
                        </Link>
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="rounded-xl border border-dashed border-border px-6 py-10 text-center text-sm text-muted-foreground">
                  Você não tem pedidos em andamento nesta categoria.
                </div>
              )}
            </Panel>
          </div>
        )}

        {pedidoId && pedidoQuery.data && (
          <AlertDialog open={dialogoLimparAberto} onOpenChange={setDialogoLimparAberto}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Limpar todas as quantidades?</AlertDialogTitle>
                <AlertDialogDescription>
                  Os materiais selecionados serão removidos deste pedido. Esta ação será salva
                  automaticamente.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Manter quantidades</AlertDialogCancel>
                <AlertDialogAction onClick={limparQuantidades}>
                  Limpar quantidades
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
        {pedidoId && pedidoQuery.data && (
          <AlertDialog
            open={acaoRmPendente !== null}
            onOpenChange={(aberto) => {
              if (!aberto && !salvandoRm) setAcaoRmPendente(null);
            }}
          >
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {acaoRmPendente?.tipo === "corrigir"
                    ? "Confirmar correção da RM?"
                    : "Confirmar vínculo da RM?"}
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {acaoRmPendente?.tipo === "corrigir" ? (
                    <>
                      A RM {pedidoQuery.data.rm} será substituída por {acaoRmPendente.rm}. A
                      correção ficará registrada no pedido.
                    </>
                  ) : (
                    <>Confirma vincular a RM {acaoRmPendente?.rm} a este pedido?</>
                  )}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={salvandoRm}>Voltar</AlertDialogCancel>
                <AlertDialogAction
                  disabled={salvandoRm}
                  onClick={(event) => {
                    event.preventDefault();
                    void confirmarAcaoRm();
                  }}
                >
                  {salvandoRm ? "Salvando..." : "Confirmar"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
        {pedidoId && pedidoQuery.data?.status === "rm_vinculada" && (
          <AlertDialog
            open={dialogoFinalizarAberto}
            onOpenChange={(aberto) => {
              if (!aberto && !finalizandoPedido) setDialogoFinalizarAberto(false);
            }}
          >
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Confirmar finalização do pedido?</AlertDialogTitle>
                <AlertDialogDescription>
                  Confirma finalizar o pedido {pedidoQuery.data.identificador} com a RM{" "}
                  {pedidoQuery.data.rm}? Após a finalização, o pedido não poderá mais ser alterado.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={finalizandoPedido}>Voltar</AlertDialogCancel>
                <AlertDialogAction
                  disabled={finalizandoPedido}
                  onClick={(event) => {
                    event.preventDefault();
                    void finalizarPedido();
                  }}
                >
                  {finalizandoPedido ? "Finalizando..." : "Finalizar pedido"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
        {pedidoId &&
          pedidoQuery.data &&
          (pedidoQuery.data.status === "em_montagem" ||
            pedidoQuery.data.status === "csv_gerado") && (
            <AlertDialog
              open={dialogoCancelarAberto}
              onOpenChange={(aberto) => {
                if (!aberto && !cancelandoPedido) {
                  setDialogoCancelarAberto(false);
                  setErroCancelamento(null);
                }
              }}
            >
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Confirmar cancelamento do pedido?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Confirma cancelar o pedido {pedidoQuery.data.identificador}? Esta ação não
                    poderá ser desfeita.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <div className="space-y-2">
                  <label htmlFor="motivo-cancelamento" className="text-sm font-medium">
                    Motivo do cancelamento <span aria-hidden="true">*</span>
                  </label>
                  <Textarea
                    id="motivo-cancelamento"
                    required
                    value={motivoCancelamento}
                    disabled={cancelandoPedido}
                    onChange={(event) => {
                      setMotivoCancelamento(event.target.value);
                      setErroCancelamento(null);
                    }}
                    placeholder="Descreva o motivo do cancelamento"
                    aria-invalid={Boolean(erroCancelamento)}
                    aria-describedby={erroCancelamento ? "erro-cancelamento" : undefined}
                  />
                </div>
                {erroCancelamento && (
                  <Alert id="erro-cancelamento" variant="destructive">
                    <AlertTitle>Não foi possível cancelar o pedido.</AlertTitle>
                    <AlertDescription>{erroCancelamento}</AlertDescription>
                  </Alert>
                )}
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={cancelandoPedido}>Desistir</AlertDialogCancel>
                  <AlertDialogAction
                    disabled={cancelandoPedido || !motivoCancelamento.trim()}
                    onClick={(event) => {
                      event.preventDefault();
                      void cancelarPedido();
                    }}
                  >
                    {cancelandoPedido ? (
                      <>
                        <Loader2 className="animate-spin" />
                        Cancelando...
                      </>
                    ) : (
                      "Confirmar cancelamento"
                    )}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
      </div>
    </AppLayout>
  );
}

function Carregando({ texto }: { texto: string }) {
  return (
    <div
      role="status"
      className="flex min-h-28 items-center justify-center gap-3 text-sm text-muted-foreground"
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
        <Button variant="outline" onClick={tentarNovamente}>
          <RotateCw />
          Tentar novamente
        </Button>
      </AlertDescription>
    </Alert>
  );
}

function EstadoDoSalvamento({
  estado,
  erro,
  tentarNovamente,
}: {
  estado: EstadoSalvamento;
  erro: string | null;
  tentarNovamente: () => void;
}) {
  if (estado === "saving") {
    return (
      <span role="status" className="inline-flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Salvando...
      </span>
    );
  }
  if (estado === "saved") {
    return (
      <span role="status" className="inline-flex items-center gap-2 text-sm text-emerald-700">
        <CircleCheck className="h-4 w-4" />
        Salvo
      </span>
    );
  }
  if (estado === "error") {
    return (
      <span className="inline-flex max-w-full items-center gap-2 text-sm text-destructive">
        <span role="alert">{erro ?? "Falha ao salvar."}</span>
        <Button type="button" variant="outline" size="sm" onClick={tentarNovamente}>
          Tentar novamente
        </Button>
      </span>
    );
  }
  return <span className="text-sm text-muted-foreground">Nenhuma alteração pendente</span>;
}
