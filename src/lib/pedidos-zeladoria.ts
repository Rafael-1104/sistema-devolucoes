import { useQuery } from "@tanstack/react-query";
import { baixarCsv } from "@/lib/csv";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

export interface CategoriaZeladoria {
  codigo: number;
  nome: string;
}

export interface MaterialZeladoria {
  id: string;
  codigo: string;
  descricao: string;
}

export type StatusPedidoZeladoria =
  "em_montagem" | "csv_gerado" | "rm_vinculada" | "finalizada" | "cancelada";

const PEDIDO_SELECT =
  "id, identificador, categoria_codigo, status, criado_por, conteudo_versao, csv_conteudo_versao, rm, rm_original, rm_vinculada_por, rm_vinculada_em, rm_corrigida_de, rm_corrigida_por, rm_corrigida_em, finalizado_por, finalizado_em, cancelado_por, cancelado_em, motivo_cancelamento, criado_em, alterado_em";

export interface PedidoZeladoria {
  id: string;
  identificador: string;
  categoriaCodigo: number;
  status: StatusPedidoZeladoria;
  criadoPor: string;
  conteudoVersao: number;
  csvConteudoVersao: number | null;
  rm: string | null;
  rmOriginal: string | null;
  rmVinculadaPor: string | null;
  rmVinculadaEm: string | null;
  rmCorrigidaDe: string | null;
  rmCorrigidaPor: string | null;
  rmCorrigidaEm: string | null;
  finalizadoPor: string | null;
  finalizadoEm: string | null;
  canceladoPor: string | null;
  canceladoEm: string | null;
  motivoCancelamento: string | null;
  criadoEm: string;
  alteradoEm: string;
}

export interface ItemPedidoZeladoria {
  materialId: string;
  codigoMaterialSnapshot: string;
  descricaoMaterialSnapshot: string;
  quantidade: number;
}

export interface PedidoFinalizadoZeladoria {
  id: string;
  identificador: string;
  categoriaCodigo: number;
  categoriaNome: string;
  criadorNome: string;
  rm: string;
  criadoEm: string;
  finalizadoEm: string;
}

export interface DetalhePedidoFinalizadoZeladoria extends PedidoFinalizadoZeladoria {
  itens: Array<{
    id: string;
    codigo: string;
    descricao: string;
    quantidade: number;
  }>;
}

export interface PedidoCanceladoZeladoria {
  id: string;
  identificador: string;
  categoriaCodigo: number;
  categoriaNome: string;
  criadorNome: string;
  motivoCancelamento: string;
  canceladorNome: string;
  canceladoEm: string;
}

export interface DetalhePedidoCanceladoZeladoria extends PedidoCanceladoZeladoria {
  itens: Array<{
    id: string;
    codigo: string;
    descricao: string;
    quantidade: number;
  }>;
}

function parseCategoriaZeladoria(value: unknown): CategoriaZeladoria {
  if (typeof value !== "object" || value === null) {
    throw new Error("O Supabase retornou uma categoria em formato inválido.");
  }

  const row = value as Record<string, unknown>;
  const codigo = row["codigo"];
  const nome = row["nome"];
  if (typeof codigo !== "number" || typeof nome !== "string") {
    throw new Error("O Supabase retornou uma categoria sem código ou nome válido.");
  }

  return { codigo, nome };
}

function parseMaterialZeladoria(value: unknown): MaterialZeladoria {
  if (typeof value !== "object" || value === null) {
    throw new Error("O Supabase retornou um material em formato inválido.");
  }

  const row = value as Record<string, unknown>;
  const id = row["id"];
  const codigo = row["codigo"];
  const descricao = row["descricao"];
  if (typeof id !== "string" || typeof codigo !== "string" || typeof descricao !== "string") {
    throw new Error("O Supabase retornou um material sem identificadores válidos.");
  }

  return { id, codigo, descricao };
}

function parsePedidoZeladoria(value: unknown): PedidoZeladoria {
  if (typeof value !== "object" || value === null) {
    throw new Error("O Supabase retornou um pedido em formato inválido.");
  }

  const row = value as Record<string, unknown>;
  const id = row["id"];
  const identificador = row["identificador"];
  const categoriaCodigo = row["categoria_codigo"];
  const status = row["status"];
  const criadoPor = row["criado_por"];
  const conteudoVersao = row["conteudo_versao"];
  const csvConteudoVersao = row["csv_conteudo_versao"];
  const rm = row["rm"];
  const rmOriginal = row["rm_original"];
  const rmVinculadaPor = row["rm_vinculada_por"];
  const rmVinculadaEm = row["rm_vinculada_em"];
  const rmCorrigidaDe = row["rm_corrigida_de"];
  const rmCorrigidaPor = row["rm_corrigida_por"];
  const rmCorrigidaEm = row["rm_corrigida_em"];
  const finalizadoPor = row["finalizado_por"];
  const finalizadoEm = row["finalizado_em"];
  const canceladoPor = row["cancelado_por"];
  const canceladoEm = row["cancelado_em"];
  const motivoCancelamento = row["motivo_cancelamento"];
  const criadoEm = row["criado_em"];
  const alteradoEm = row["alterado_em"];

  if (
    typeof id !== "string" ||
    typeof identificador !== "string" ||
    typeof categoriaCodigo !== "number" ||
    (status !== "em_montagem" &&
      status !== "csv_gerado" &&
      status !== "rm_vinculada" &&
      status !== "finalizada" &&
      status !== "cancelada") ||
    typeof criadoPor !== "string" ||
    typeof conteudoVersao !== "number" ||
    !Number.isSafeInteger(conteudoVersao) ||
    conteudoVersao <= 0 ||
    (csvConteudoVersao !== null &&
      (typeof csvConteudoVersao !== "number" ||
        !Number.isSafeInteger(csvConteudoVersao) ||
        csvConteudoVersao <= 0)) ||
    (rm !== null && typeof rm !== "string") ||
    (rmOriginal !== null && typeof rmOriginal !== "string") ||
    (rmVinculadaPor !== null && typeof rmVinculadaPor !== "string") ||
    (rmVinculadaEm !== null && typeof rmVinculadaEm !== "string") ||
    (rmCorrigidaDe !== null && typeof rmCorrigidaDe !== "string") ||
    (rmCorrigidaPor !== null && typeof rmCorrigidaPor !== "string") ||
    (rmCorrigidaEm !== null && typeof rmCorrigidaEm !== "string") ||
    (finalizadoPor !== null && typeof finalizadoPor !== "string") ||
    (finalizadoEm !== null && typeof finalizadoEm !== "string") ||
    (canceladoPor !== null && typeof canceladoPor !== "string") ||
    (canceladoEm !== null && typeof canceladoEm !== "string") ||
    (motivoCancelamento !== null && typeof motivoCancelamento !== "string") ||
    typeof criadoEm !== "string" ||
    typeof alteradoEm !== "string"
  ) {
    throw new Error("O Supabase retornou um pedido com dados inválidos.");
  }

  return {
    id,
    identificador,
    categoriaCodigo,
    status,
    criadoPor,
    conteudoVersao,
    csvConteudoVersao,
    rm,
    rmOriginal,
    rmVinculadaPor,
    rmVinculadaEm,
    rmCorrigidaDe,
    rmCorrigidaPor,
    rmCorrigidaEm,
    finalizadoPor,
    finalizadoEm,
    canceladoPor,
    canceladoEm,
    motivoCancelamento,
    criadoEm,
    alteradoEm,
  };
}

function parseItemPedidoZeladoria(value: unknown): ItemPedidoZeladoria {
  if (typeof value !== "object" || value === null) {
    throw new Error("O Supabase retornou um item de pedido em formato inválido.");
  }

  const row = value as Record<string, unknown>;
  const materialId = row["material_id"];
  const codigoMaterialSnapshot = row["codigo_material_snapshot"];
  const descricaoMaterialSnapshot = row["descricao_material_snapshot"];
  const quantidade = row["quantidade"];
  if (
    typeof materialId !== "string" ||
    typeof codigoMaterialSnapshot !== "string" ||
    typeof descricaoMaterialSnapshot !== "string" ||
    typeof quantidade !== "number" ||
    !Number.isSafeInteger(quantidade) ||
    quantidade <= 0
  ) {
    throw new Error("O Supabase retornou um item de pedido com dados inválidos.");
  }

  return { materialId, codigoMaterialSnapshot, descricaoMaterialSnapshot, quantidade };
}

async function listarCategoriasAtivas(): Promise<CategoriaZeladoria[]> {
  const { data, error } = await supabase
    .from("zel_categorias")
    .select("codigo, nome")
    .eq("ativa", true)
    .order("codigo");

  if (error) throw error;
  return ((data ?? []) as unknown[]).map(parseCategoriaZeladoria);
}

export async function listarMateriaisAtivosDaCategoria(
  categoriaCodigo: number,
): Promise<MaterialZeladoria[]> {
  const { data: associacoes, error: erroAssociacoes } = await supabase
    .from("zel_material_categoria")
    .select("material_id")
    .eq("categoria_codigo", categoriaCodigo)
    .eq("ativo", true);

  if (erroAssociacoes) throw erroAssociacoes;

  const ids = ((associacoes ?? []) as unknown[]).map((value) => {
    if (typeof value !== "object" || value === null) {
      throw new Error("O Supabase retornou uma associação de material em formato inválido.");
    }

    const materialId = (value as Record<string, unknown>)["material_id"];
    if (typeof materialId !== "string") {
      throw new Error("O Supabase retornou uma associação sem material válido.");
    }
    return materialId;
  });

  if (ids.length === 0) return [];

  const { data, error } = await supabase
    .from("zel_materiais")
    .select("id, codigo, descricao")
    .in("id", ids)
    .eq("ativo", true)
    .order("codigo");

  if (error) throw error;
  return ((data ?? []) as unknown[]).map(parseMaterialZeladoria);
}

export async function listarPedidosEmAndamento(
  categoriaCodigo: number,
  usuarioId: string,
): Promise<PedidoZeladoria[]> {
  const { data, error } = await supabase
    .from("zel_pedidos")
    .select(PEDIDO_SELECT)
    .eq("categoria_codigo", categoriaCodigo)
    .eq("criado_por", usuarioId)
    .in("status", ["em_montagem", "csv_gerado", "rm_vinculada"])
    .order("alterado_em", { ascending: false });

  if (error) throw error;
  return ((data ?? []) as unknown[]).map(parsePedidoZeladoria);
}

export async function buscarPedidoEmAndamento(
  pedidoId: string,
  categoriaCodigo: number,
  usuarioId: string,
): Promise<PedidoZeladoria> {
  const { data, error } = await supabase
    .from("zel_pedidos")
    .select(PEDIDO_SELECT)
    .eq("id", pedidoId)
    .eq("categoria_codigo", categoriaCodigo)
    .eq("criado_por", usuarioId)
    .in("status", ["em_montagem", "csv_gerado", "rm_vinculada", "cancelada"])
    .maybeSingle();

  if (error) throw error;
  if (!data) {
    throw new Error("Este pedido não está disponível para sua conta.");
  }

  return parsePedidoZeladoria(data);
}

export async function listarItensDoPedido(pedidoId: string): Promise<ItemPedidoZeladoria[]> {
  const { data, error } = await supabase
    .from("zel_pedido_itens")
    .select("material_id, codigo_material_snapshot, descricao_material_snapshot, quantidade")
    .eq("pedido_id", pedidoId);

  if (error) throw error;
  return ((data ?? []) as unknown[]).map(parseItemPedidoZeladoria);
}

export async function criarPedidoZeladoria(categoriaCodigo: number): Promise<PedidoZeladoria> {
  const { data, error } = await supabase
    .from("zel_pedidos")
    .insert({ categoria_codigo: categoriaCodigo })
    .select(PEDIDO_SELECT)
    .single();

  if (error) throw error;
  return parsePedidoZeladoria(data);
}

export async function salvarQuantidadesDoPedido(
  pedidoId: string,
  alteracoes: Array<{ materialId: string; quantidade: number }>,
): Promise<void> {
  const quantidadesPorMaterial = new Map<string, number>();
  for (const alteracao of alteracoes) {
    if (
      !Number.isSafeInteger(alteracao.quantidade) ||
      alteracao.quantidade < 0 ||
      alteracao.quantidade > 2_147_483_647
    ) {
      throw new Error("A quantidade deve ser um número inteiro positivo.");
    }
    quantidadesPorMaterial.set(alteracao.materialId, alteracao.quantidade);
  }

  const itensParaSalvar = Array.from(quantidadesPorMaterial.entries())
    .filter(([, quantidade]) => quantidade > 0)
    .map(([materialId, quantidade]) => ({
      pedido_id: pedidoId,
      material_id: materialId,
      quantidade,
    }));
  const materiaisParaRemover = Array.from(quantidadesPorMaterial.entries())
    .filter(([, quantidade]) => quantidade === 0)
    .map(([materialId]) => materialId);

  if (itensParaSalvar.length > 0) {
    const { error } = await supabase
      .from("zel_pedido_itens")
      .upsert(itensParaSalvar, { onConflict: "pedido_id,material_id" });
    if (error) throw error;
  }

  if (materiaisParaRemover.length > 0) {
    const { error } = await supabase
      .from("zel_pedido_itens")
      .delete()
      .eq("pedido_id", pedidoId)
      .in("material_id", materiaisParaRemover);
    if (error) throw error;
  }
}

export async function registrarCsvPedidoZeladoria(
  pedidoId: string,
  conteudoVersao: number,
): Promise<void> {
  const { error } = await supabase.rpc("zel_registrar_csv", {
    p_pedido_id: pedidoId,
    p_versao_conteudo: conteudoVersao,
  });
  if (error) throw error;
}

export async function vincularRmPedidoZeladoria(
  pedidoId: string,
  rm: string,
): Promise<PedidoZeladoria> {
  const { data, error } = await supabase.rpc("zel_vincular_rm", {
    p_pedido_id: pedidoId,
    p_rm: rm,
  });

  if (error) {
    const erro = error as { code?: unknown; message?: unknown };
    const codigoErro = erro.code;
    const mensagem = typeof erro.message === "string" ? erro.message : "";
    if (
      codigoErro === "23505" ||
      mensagem.toLocaleLowerCase().includes("duplicate key") ||
      mensagem.toLocaleLowerCase().includes("zel_pedidos_rm_key")
    ) {
      throw new Error(`A RM ${rm} já está vinculada a outro pedido.`);
    }
    throw error;
  }

  const registro = Array.isArray(data) ? data[0] : data;
  if (!registro) {
    throw new Error("O Supabase não retornou o pedido atualizado após a operação da RM.");
  }
  return parsePedidoZeladoria(registro);
}

export async function finalizarPedidoZeladoria(pedidoId: string): Promise<PedidoZeladoria> {
  const { data, error } = await supabase.rpc("zel_finalizar_pedido", {
    p_pedido_id: pedidoId,
  });
  if (error) throw error;

  const registro = Array.isArray(data) ? data[0] : data;
  if (!registro) {
    throw new Error("O Supabase não retornou o pedido finalizado.");
  }
  return parsePedidoZeladoria(registro);
}

export async function cancelarPedidoZeladoria(
  pedidoId: string,
  motivo: string,
): Promise<PedidoZeladoria> {
  const motivoNormalizado = motivo.trim();
  if (!motivoNormalizado) {
    throw new Error("Informe o motivo do cancelamento.");
  }

  const { data, error } = await supabase.rpc("zel_cancelar_pedido", {
    p_pedido_id: pedidoId,
    p_motivo: motivoNormalizado,
  });
  if (error) throw error;

  const registro = Array.isArray(data) ? data[0] : data;
  if (!registro) {
    throw new Error("O Supabase não retornou o pedido cancelado.");
  }

  const pedido = parsePedidoZeladoria(registro);
  if (
    pedido.status !== "cancelada" ||
    !pedido.canceladoPor ||
    !pedido.canceladoEm ||
    !pedido.motivoCancelamento
  ) {
    throw new Error("O Supabase não confirmou os dados do cancelamento.");
  }

  return pedido;
}

function parsePedidoFinalizado(
  value: unknown,
): Omit<PedidoFinalizadoZeladoria, "categoriaNome" | "criadorNome"> {
  if (typeof value !== "object" || value === null) {
    throw new Error("O Supabase retornou um pedido finalizado em formato inválido.");
  }
  const row = value as Record<string, unknown>;
  const id = row["id"];
  const identificador = row["identificador"];
  const categoriaCodigo = row["categoria_codigo"];
  const rm = row["rm"];
  const criadoEm = row["criado_em"];
  const finalizadoEm = row["finalizado_em"];

  if (
    typeof id !== "string" ||
    typeof identificador !== "string" ||
    typeof categoriaCodigo !== "number" ||
    typeof rm !== "string" ||
    typeof criadoEm !== "string" ||
    typeof finalizadoEm !== "string"
  ) {
    throw new Error("O Supabase retornou dados incompletos do pedido finalizado.");
  }

  return { id, identificador, categoriaCodigo, rm, criadoEm, finalizadoEm };
}

function parseNomeCriadorPedido(value: unknown): { identificador: string; criadorNome: string } {
  if (typeof value !== "object" || value === null) {
    throw new Error("O Supabase retornou o nome do criador em formato inválido.");
  }

  const row = value as Record<string, unknown>;
  const identificador = row["identificador"];
  const criadorNome = row["criador_nome"];
  if (typeof identificador !== "string" || typeof criadorNome !== "string" || !criadorNome.trim()) {
    throw new Error("O Supabase retornou dados incompletos do criador do pedido.");
  }

  return { identificador, criadorNome };
}

async function enriquecerPedidosFinalizados(
  pedidos: Array<Omit<PedidoFinalizadoZeladoria, "categoriaNome" | "criadorNome">>,
): Promise<PedidoFinalizadoZeladoria[]> {
  if (pedidos.length === 0) return [];

  const categorias = [...new Set(pedidos.map((pedido) => pedido.categoriaCodigo))];
  const [criadoresResult, categoriasResult] = await Promise.all([
    supabase.rpc("zel_listar_nomes_criadores_historico", {
      p_identificadores: pedidos.map((pedido) => pedido.identificador),
    }),
    supabase.from("zel_categorias").select("codigo, nome").in("codigo", categorias),
  ]);
  if (criadoresResult.error) throw criadoresResult.error;
  if (categoriasResult.error) throw categoriasResult.error;

  const nomesCriadores = new Map(
    ((criadoresResult.data ?? []) as unknown[])
      .map(parseNomeCriadorPedido)
      .map(({ identificador, criadorNome }) => [identificador, criadorNome]),
  );
  const nomesCategorias = new Map(
    (categoriasResult.data ?? []).map((categoria) => [categoria.codigo, categoria.nome]),
  );

  return pedidos.map((pedido) => {
    const criadorNome = nomesCriadores.get(pedido.identificador);
    if (!criadorNome) {
      throw new Error(`O Supabase não retornou o criador do pedido ${pedido.identificador}.`);
    }

    return {
      ...pedido,
      criadorNome,
      categoriaNome:
        nomesCategorias.get(pedido.categoriaCodigo) ?? `Categoria ${pedido.categoriaCodigo}`,
    };
  });
}

export async function listarPedidosFinalizadosZeladoria(
  inicio: number,
  limite: number,
): Promise<{ pedidos: PedidoFinalizadoZeladoria[]; total: number }> {
  const { data, error, count } = await supabase
    .from("zel_pedidos")
    .select("id, identificador, categoria_codigo, rm, criado_em, finalizado_em", {
      count: "exact",
    })
    .eq("status", "finalizada")
    .order("finalizado_em", { ascending: false })
    .range(inicio, inicio + limite - 1);
  if (error) throw error;

  const pedidos = ((data ?? []) as unknown[]).map(parsePedidoFinalizado);
  return {
    pedidos: await enriquecerPedidosFinalizados(pedidos),
    total: count ?? 0,
  };
}

export async function buscarPedidoFinalizadoZeladoria(
  pedidoId: string,
): Promise<DetalhePedidoFinalizadoZeladoria> {
  const { data, error } = await supabase
    .from("zel_pedidos")
    .select("id, identificador, categoria_codigo, rm, criado_em, finalizado_em")
    .eq("id", pedidoId)
    .eq("status", "finalizada")
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    throw new Error("Pedido finalizado não encontrado ou indisponível para consulta.");
  }

  const [pedido] = await enriquecerPedidosFinalizados([parsePedidoFinalizado(data)]);
  const { data: itensData, error: erroItens } = await supabase
    .from("zel_pedido_itens")
    .select("id, codigo_material_snapshot, descricao_material_snapshot, quantidade")
    .eq("pedido_id", pedidoId)
    .order("codigo_material_snapshot");
  if (erroItens) throw erroItens;

  const itens = ((itensData ?? []) as unknown[]).map((value) => {
    if (typeof value !== "object" || value === null) {
      throw new Error("O Supabase retornou um item finalizado em formato inválido.");
    }
    const row = value as Record<string, unknown>;
    const id = row["id"];
    const codigo = row["codigo_material_snapshot"];
    const descricao = row["descricao_material_snapshot"];
    const quantidade = row["quantidade"];
    if (
      typeof id !== "string" ||
      typeof codigo !== "string" ||
      typeof descricao !== "string" ||
      typeof quantidade !== "number" ||
      !Number.isSafeInteger(quantidade) ||
      quantidade <= 0
    ) {
      throw new Error("O Supabase retornou um item finalizado com dados inválidos.");
    }
    return { id, codigo, descricao, quantidade };
  });

  return { ...pedido, itens };
}

type PedidoCanceladoSemNomes = Pick<
  PedidoCanceladoZeladoria,
  "id" | "identificador" | "categoriaCodigo" | "motivoCancelamento" | "canceladoEm"
>;

function parsePedidoCancelado(value: unknown): PedidoCanceladoSemNomes {
  if (typeof value !== "object" || value === null) {
    throw new Error("O Supabase retornou um pedido cancelado em formato inválido.");
  }

  const row = value as Record<string, unknown>;
  const id = row["id"];
  const identificador = row["identificador"];
  const categoriaCodigo = row["categoria_codigo"];
  const motivoCancelamento = row["motivo_cancelamento"];
  const canceladoEm = row["cancelado_em"];

  if (
    typeof id !== "string" ||
    typeof identificador !== "string" ||
    typeof categoriaCodigo !== "number" ||
    typeof motivoCancelamento !== "string" ||
    typeof canceladoEm !== "string"
  ) {
    throw new Error("O Supabase retornou dados incompletos do pedido cancelado.");
  }

  return { id, identificador, categoriaCodigo, motivoCancelamento, canceladoEm };
}

function parseNomesPedidoCancelado(value: unknown): {
  identificador: string;
  criadorNome: string | null;
  canceladorNome: string | null;
} {
  if (typeof value !== "object" || value === null) {
    throw new Error("O Supabase retornou nomes do pedido cancelado em formato inválido.");
  }

  const row = value as Record<string, unknown>;
  const identificador = row["identificador"];
  const criadorNome = row["criador_nome"];
  const canceladorNome = row["cancelador_nome"];

  if (
    typeof identificador !== "string" ||
    (criadorNome !== null && typeof criadorNome !== "string") ||
    (canceladorNome !== null && typeof canceladorNome !== "string")
  ) {
    throw new Error("O Supabase retornou nomes inválidos para o pedido cancelado.");
  }

  return { identificador, criadorNome, canceladorNome };
}

function nomeOuIndisponivel(nome: string | null | undefined): string {
  return typeof nome === "string" && nome.trim() ? nome : "Nome indisponível";
}

async function enriquecerPedidosCancelados(
  pedidos: PedidoCanceladoSemNomes[],
): Promise<PedidoCanceladoZeladoria[]> {
  if (pedidos.length === 0) return [];

  const categorias = [...new Set(pedidos.map((pedido) => pedido.categoriaCodigo))];
  const [nomesResult, categoriasResult] = await Promise.all([
    supabase.rpc("zel_listar_nomes_cancelados_historico", {
      p_identificadores: pedidos.map((pedido) => pedido.identificador),
    }),
    supabase.from("zel_categorias").select("codigo, nome").in("codigo", categorias),
  ]);
  if (nomesResult.error) throw nomesResult.error;
  if (categoriasResult.error) throw categoriasResult.error;

  const nomesPorIdentificador = new Map(
    ((nomesResult.data ?? []) as unknown[])
      .map(parseNomesPedidoCancelado)
      .map((registro) => [registro.identificador, registro]),
  );
  const categoriasPorCodigo = new Map(
    (categoriasResult.data ?? []).map((categoria) => [categoria.codigo, categoria.nome]),
  );

  return pedidos.map((pedido) => {
    const nomes = nomesPorIdentificador.get(pedido.identificador);
    return {
      ...pedido,
      criadorNome: nomeOuIndisponivel(nomes?.criadorNome),
      canceladorNome: nomeOuIndisponivel(nomes?.canceladorNome),
      categoriaNome:
        categoriasPorCodigo.get(pedido.categoriaCodigo) ?? `Categoria ${pedido.categoriaCodigo}`,
    };
  });
}

export async function listarPedidosCanceladosZeladoria(
  inicio: number,
  limite: number,
): Promise<{ pedidos: PedidoCanceladoZeladoria[]; total: number }> {
  const { data, error, count } = await supabase
    .from("zel_pedidos")
    .select("id, identificador, categoria_codigo, motivo_cancelamento, cancelado_em", {
      count: "exact",
    })
    .eq("status", "cancelada")
    .order("cancelado_em", { ascending: false })
    .range(inicio, inicio + limite - 1);
  if (error) throw error;

  const pedidos = ((data ?? []) as unknown[]).map(parsePedidoCancelado);
  return {
    pedidos: await enriquecerPedidosCancelados(pedidos),
    total: count ?? 0,
  };
}

export async function buscarPedidoCanceladoZeladoria(
  pedidoId: string,
): Promise<DetalhePedidoCanceladoZeladoria> {
  const { data, error } = await supabase
    .from("zel_pedidos")
    .select("id, identificador, categoria_codigo, motivo_cancelamento, cancelado_em")
    .eq("id", pedidoId)
    .eq("status", "cancelada")
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    throw new Error("Pedido cancelado não encontrado ou indisponível para consulta.");
  }

  const [pedido] = await enriquecerPedidosCancelados([parsePedidoCancelado(data)]);
  const { data: itensData, error: erroItens } = await supabase
    .from("zel_pedido_itens")
    .select("id, codigo_material_snapshot, descricao_material_snapshot, quantidade")
    .eq("pedido_id", pedidoId)
    .order("codigo_material_snapshot");
  if (erroItens) throw erroItens;

  const itens = ((itensData ?? []) as unknown[]).map((value) => {
    if (typeof value !== "object" || value === null) {
      throw new Error("O Supabase retornou um item cancelado em formato inválido.");
    }

    const row = value as Record<string, unknown>;
    const id = row["id"];
    const codigo = row["codigo_material_snapshot"];
    const descricao = row["descricao_material_snapshot"];
    const quantidade = row["quantidade"];
    if (
      typeof id !== "string" ||
      typeof codigo !== "string" ||
      typeof descricao !== "string" ||
      typeof quantidade !== "number" ||
      !Number.isSafeInteger(quantidade) ||
      quantidade <= 0
    ) {
      throw new Error("O Supabase retornou um item cancelado com dados inválidos.");
    }

    return { id, codigo, descricao, quantidade };
  });

  return { ...pedido, itens };
}

export function montarCsvPedidoZeladoria(itens: ItemPedidoZeladoria[]): string {
  const quantidadesPorCodigo = new Map<string, number>();

  for (const item of itens) {
    if (
      typeof item.codigoMaterialSnapshot !== "string" ||
      !item.codigoMaterialSnapshot.trim() ||
      !Number.isSafeInteger(item.quantidade) ||
      item.quantidade <= 0
    ) {
      continue;
    }

    const quantidadeTotal =
      (quantidadesPorCodigo.get(item.codigoMaterialSnapshot) ?? 0) + item.quantidade;
    if (!Number.isSafeInteger(quantidadeTotal) || quantidadeTotal > 2_147_483_647) {
      throw new Error(
        `A soma das quantidades do código ${item.codigoMaterialSnapshot} excede o limite permitido.`,
      );
    }
    quantidadesPorCodigo.set(item.codigoMaterialSnapshot, quantidadeTotal);
  }

  if (quantidadesPorCodigo.size === 0) {
    throw new Error("O pedido não possui itens válidos para gerar o CSV.");
  }

  const linhas = [
    "Codigo;Quantidade",
    ...Array.from(quantidadesPorCodigo, ([codigo, quantidade]) => `${codigo};${quantidade}`),
  ];
  return `${linhas.join("\r\n")}\r\n`;
}

export function baixarCsvPedidoZeladoria(
  identificador: string,
  categoriaCodigo: number,
  categoriaNome: string,
  conteudo: string,
): void {
  const nomeCategoria = categoriaNome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  const nomeArquivo = `${identificador}_${categoriaCodigo}_${nomeCategoria || categoriaCodigo}.csv`;
  baixarCsv(nomeArquivo, conteudo);
}

export function useCategoriasZeladoria() {
  const { sessao } = useAuth();

  return useQuery({
    queryKey: ["pedidos-zeladoria", "categorias-ativas"],
    queryFn: listarCategoriasAtivas,
    enabled: typeof window !== "undefined" && Boolean(sessao),
    staleTime: 60_000,
  });
}
