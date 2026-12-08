import { supabase } from "@/lib/supabase";

export const CODIGOS_CATEGORIAS_LEVANTAMENTO = [1008, 1009, 1010, 1011, 1012] as const;

export interface CategoriaLevantamento {
  codigo: number;
  nome: string;
}

export interface MaterialLevantamento {
  id: string;
  codigo: string;
  descricao: string;
}

export interface CategoriaComMateriaisLevantamento extends CategoriaLevantamento {
  materiais: MaterialLevantamento[];
}

interface ResultadoQueryPaginada<T> {
  data: T[] | null;
  error: { message: string } | null;
  count: number | null;
}

const TAMANHO_PAGINA = 1000;
const TAMANHO_LOTE_IDS = 500;

async function carregarTodasAsPaginas<T>(
  buscar: (inicio: number, fim: number) => PromiseLike<ResultadoQueryPaginada<T>>,
): Promise<T[]> {
  const resultados: T[] = [];
  let inicio = 0;
  let total: number | null = null;

  while (total === null || inicio < total) {
    const { data, error, count } = await buscar(inicio, inicio + TAMANHO_PAGINA - 1);
    if (error) throw error;
    if (count === null || !Number.isSafeInteger(count) || count < 0) {
      throw new Error("Não foi possível confirmar a quantidade total de registros do catálogo.");
    }

    total = count;
    const pagina = data ?? [];
    if (pagina.length === 0 && inicio < total) {
      throw new Error(
        "A consulta do catálogo retornou uma página vazia antes do fim dos resultados.",
      );
    }

    resultados.push(...pagina);
    inicio += pagina.length;
  }

  return resultados;
}

function registro(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("O Supabase retornou dados do catálogo em formato inválido.");
  }
  return value as Record<string, unknown>;
}

function parseCategoria(value: unknown): CategoriaLevantamento {
  const row = registro(value);
  const codigo = row["codigo"];
  const nome = row["nome"];
  if (typeof codigo !== "number" || typeof nome !== "string") {
    throw new Error("O Supabase retornou uma categoria sem código ou nome válido.");
  }
  return { codigo, nome };
}

function parseAssociacao(value: unknown): { categoriaCodigo: number; materialId: string } {
  const row = registro(value);
  const categoriaCodigo = row["categoria_codigo"];
  const materialId = row["material_id"];
  if (typeof categoriaCodigo !== "number" || typeof materialId !== "string") {
    throw new Error("O Supabase retornou uma associação de material inválida.");
  }
  return { categoriaCodigo, materialId };
}

function parseMaterial(value: unknown): MaterialLevantamento {
  const row = registro(value);
  const id = row["id"];
  const codigo = row["codigo"];
  const descricao = row["descricao"];
  if (typeof id !== "string" || typeof codigo !== "string" || typeof descricao !== "string") {
    throw new Error("O Supabase retornou um material sem identificadores válidos.");
  }
  return { id, codigo, descricao };
}

export async function listarCategoriasLevantamento(): Promise<CategoriaLevantamento[]> {
  const { data, error } = await supabase
    .from("zel_categorias")
    .select("codigo, nome")
    .in("codigo", [...CODIGOS_CATEGORIAS_LEVANTAMENTO])
    .order("codigo");

  if (error) throw error;

  const categorias = ((data ?? []) as unknown[]).map(parseCategoria);
  const categoriasPorCodigo = new Map(categorias.map((categoria) => [categoria.codigo, categoria]));
  const ausentes = CODIGOS_CATEGORIAS_LEVANTAMENTO.filter(
    (codigo) => !categoriasPorCodigo.has(codigo),
  );
  if (ausentes.length > 0) {
    throw new Error(`Não foi possível localizar as categorias ${ausentes.join(", ")} no catálogo.`);
  }

  return categorias;
}

export async function listarMateriaisAtivosDoLevantamento(
  categorias: CategoriaLevantamento[],
): Promise<CategoriaComMateriaisLevantamento[]> {
  if (categorias.length === 0) return [];

  const codigosCategoria = categorias.map((categoria) => categoria.codigo);
  const associacoes = await carregarTodasAsPaginas((inicio, fim) =>
    supabase
      .from("zel_material_categoria")
      .select("categoria_codigo, material_id", { count: "exact" })
      .in("categoria_codigo", codigosCategoria)
      .eq("ativo", true)
      .order("categoria_codigo")
      .order("material_id")
      .range(inicio, fim),
  );

  const idsPorCategoria = new Map<number, Set<string>>(
    codigosCategoria.map((codigo) => [codigo, new Set<string>()]),
  );
  for (const value of associacoes as unknown[]) {
    const associacao = parseAssociacao(value);
    const idsDaCategoria = idsPorCategoria.get(associacao.categoriaCodigo);
    if (!idsDaCategoria) {
      throw new Error("O Supabase retornou uma associação fora das categorias selecionadas.");
    }
    idsDaCategoria.add(associacao.materialId);
  }

  const idsUnicos = [...new Set([...idsPorCategoria.values()].flatMap((ids) => [...ids]))];
  const materiais: MaterialLevantamento[] = [];
  for (let inicio = 0; inicio < idsUnicos.length; inicio += TAMANHO_LOTE_IDS) {
    const lote = idsUnicos.slice(inicio, inicio + TAMANHO_LOTE_IDS);
    const paginaMateriais = await carregarTodasAsPaginas((inicioPagina, fimPagina) =>
      supabase
        .from("zel_materiais")
        .select("id, codigo, descricao", { count: "exact" })
        .in("id", lote)
        .eq("ativo", true)
        .order("codigo")
        .range(inicioPagina, fimPagina),
    );
    materiais.push(...(paginaMateriais as unknown[]).map(parseMaterial));
  }

  const materiaisPorId = new Map(materiais.map((material) => [material.id, material]));
  return categorias.map((categoria) => ({
    ...categoria,
    materiais: [...(idsPorCategoria.get(categoria.codigo) ?? [])]
      .map((id) => materiaisPorId.get(id))
      .filter((material): material is MaterialLevantamento => material !== undefined)
      .sort((a, b) => a.codigo.localeCompare(b.codigo, undefined, { numeric: true })),
  }));
}
