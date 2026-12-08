import { useQuery } from "@tanstack/react-query";
import * as XLSX from "@e965/xlsx";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

export interface CategoriaMaterialAdmin {
  codigo: number;
  nome: string;
  ativa: boolean;
}

export interface AssociacaoMaterialAdmin {
  categoriaCodigo: number;
  categoriaNome: string;
  categoriaAtiva: boolean;
  ativa: boolean;
}

export interface MaterialAdmin {
  id: string;
  codigo: string;
  descricao: string;
  ativo: boolean;
  categorias: AssociacaoMaterialAdmin[];
}

export interface LinhaImportacao {
  codigo: string;
  descricao: string;
  linha: number;
}

export interface PreviaImportacao {
  linhasUnicas: LinhaImportacao[];
  novos: LinhaImportacao[];
  atualizados: LinhaImportacao[];
  associacoesCriadas: LinhaImportacao[];
  associacoesInativadas: MaterialAdmin[];
  associacoesReativadas: LinhaImportacao[];
  materiaisReativados: LinhaImportacao[];
  inconsistencias: string[];
}

export interface ResultadoImportacao {
  novos: number;
  atualizados: number;
  associacoesCriadas: number;
  associacoesInativadas: number;
  associacoesReativadas: number;
  materiaisReativados: number;
  materiaisGlobalmenteInativados: number;
  codigosNovos: string[];
  codigosAtualizados: string[];
  codigosAssociacoesCriadas: string[];
  codigosAssociacoesInativadas: string[];
  codigosAssociacoesReativadas: string[];
  codigosMateriaisReativados: string[];
  codigosMateriaisGlobalmenteInativados: string[];
}

interface CategoriaRow {
  codigo: number;
  nome: string;
  ativa: boolean;
}

interface MaterialRow {
  id: string;
  codigo: string;
  descricao: string;
  ativo: boolean;
}

interface AssociacaoRow {
  material_id: string;
  categoria_codigo: number;
  ativo: boolean;
}

interface ResultadoQueryPaginada {
  data: unknown[] | null;
  error: { message: string } | null;
}

async function carregarTodasAsPaginas(
  buscar: (inicio: number, fim: number) => PromiseLike<ResultadoQueryPaginada>,
): Promise<unknown[]> {
  const resultados: unknown[] = [];
  for (let inicio = 0; ; inicio += 1000) {
    const { data, error } = await buscar(inicio, inicio + 999);
    if (error) throw error;
    const pagina = data ?? [];
    resultados.push(...pagina);
    if (pagina.length < 1000) return resultados;
  }
}

function registro(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("O Supabase retornou dados em formato inválido.");
  }
  return value as Record<string, unknown>;
}

function parseCategoria(value: unknown): CategoriaRow {
  const row = registro(value);
  if (
    typeof row["codigo"] !== "number" ||
    typeof row["nome"] !== "string" ||
    typeof row["ativa"] !== "boolean"
  ) {
    throw new Error("O Supabase retornou uma categoria com dados inválidos.");
  }
  return { codigo: row["codigo"], nome: row["nome"], ativa: row["ativa"] };
}

function parseMaterial(value: unknown): MaterialRow {
  const row = registro(value);
  if (
    typeof row["id"] !== "string" ||
    typeof row["codigo"] !== "string" ||
    typeof row["descricao"] !== "string" ||
    typeof row["ativo"] !== "boolean"
  ) {
    throw new Error("O Supabase retornou um material com dados inválidos.");
  }
  return {
    id: row["id"],
    codigo: row["codigo"],
    descricao: row["descricao"],
    ativo: row["ativo"],
  };
}

function parseAssociacao(value: unknown): AssociacaoRow {
  const row = registro(value);
  if (
    typeof row["material_id"] !== "string" ||
    typeof row["categoria_codigo"] !== "number" ||
    typeof row["ativo"] !== "boolean"
  ) {
    throw new Error("O Supabase retornou uma associação com dados inválidos.");
  }
  return {
    material_id: row["material_id"],
    categoria_codigo: row["categoria_codigo"],
    ativo: row["ativo"],
  };
}

export async function consultarAdministradorMateriais(): Promise<boolean> {
  const { data, error } = await supabase.rpc("zel_eh_admin_materiais");
  if (error) throw error;
  if (typeof data !== "boolean") {
    throw new Error("A verificação de permissão administrativa retornou um valor inválido.");
  }
  return data;
}

export function useAdministradorMateriais() {
  const { sessao } = useAuth();
  const usuarioId = sessao?.user.id;

  return useQuery({
    queryKey: ["pedidos-zeladoria", "administrador-materiais", usuarioId],
    queryFn: consultarAdministradorMateriais,
    enabled: Boolean(usuarioId),
    staleTime: 30_000,
  });
}

export async function listarCatalogoAdministrativo(): Promise<{
  categorias: CategoriaMaterialAdmin[];
  materiais: MaterialAdmin[];
}> {
  const [categoriasData, materiaisData, associacoesData] = await Promise.all([
    carregarTodasAsPaginas((inicio, fim) =>
      supabase
        .from("zel_categorias")
        .select("codigo, nome, ativa")
        .order("codigo")
        .range(inicio, fim),
    ),
    carregarTodasAsPaginas((inicio, fim) =>
      supabase
        .from("zel_materiais")
        .select("id, codigo, descricao, ativo")
        .order("codigo")
        .range(inicio, fim),
    ),
    carregarTodasAsPaginas((inicio, fim) =>
      supabase
        .from("zel_material_categoria")
        .select("material_id, categoria_codigo, ativo")
        .range(inicio, fim),
    ),
  ]);

  const categorias = categoriasData.map(parseCategoria);
  const materiais = materiaisData.map(parseMaterial);
  const associacoes = associacoesData.map(parseAssociacao);
  const categoriasPorCodigo = new Map(categorias.map((categoria) => [categoria.codigo, categoria]));
  const associacoesPorMaterial = new Map<string, AssociacaoMaterialAdmin[]>();

  for (const associacao of associacoes) {
    const categoria = categoriasPorCodigo.get(associacao.categoria_codigo);
    if (!categoria) {
      throw new Error("Existe uma associação de material sem categoria correspondente.");
    }

    const relacionadas = associacoesPorMaterial.get(associacao.material_id) ?? [];
    relacionadas.push({
      categoriaCodigo: categoria.codigo,
      categoriaNome: categoria.nome,
      categoriaAtiva: categoria.ativa,
      ativa: associacao.ativo,
    });
    associacoesPorMaterial.set(associacao.material_id, relacionadas);
  }

  return {
    categorias,
    materiais: materiais.map((material) => ({
      ...material,
      categorias: associacoesPorMaterial.get(material.id) ?? [],
    })),
  };
}

export async function criarMaterialAdministrativo(input: {
  codigo: string;
  descricao: string;
  categoriaCodigo: number;
}): Promise<void> {
  const { error } = await supabase.rpc("zel_admin_criar_material", {
    p_codigo: input.codigo,
    p_descricao: input.descricao,
    p_categoria_codigo: input.categoriaCodigo,
  });
  if (error) throw error;
}

export async function editarMaterialAdministrativo(input: {
  materialId: string;
  codigo: string;
  descricao: string;
}): Promise<void> {
  const { error } = await supabase.rpc("zel_admin_editar_material", {
    p_material_id: input.materialId,
    p_codigo: input.codigo,
    p_descricao: input.descricao,
  });
  if (error) throw error;
}

export async function inativarAssociacaoAdministrativa(
  materialId: string,
  categoriaCodigo: number,
): Promise<void> {
  const { error } = await supabase.rpc("zel_admin_inativar_associacao", {
    p_material_id: materialId,
    p_categoria_codigo: categoriaCodigo,
  });
  if (error) throw error;
}

export async function importarMateriaisAdministrativos(
  categoriaCodigo: number,
  linhas: LinhaImportacao[],
): Promise<ResultadoImportacao> {
  const { data, error } = await supabase.rpc("zel_admin_importar_materiais", {
    p_categoria_codigo: categoriaCodigo,
    p_itens: linhas.map(({ codigo, descricao }) => ({ codigo, descricao })),
  });
  if (error) throw error;
  return parseResultadoImportacao(data);
}

function parseResultadoImportacao(value: unknown): ResultadoImportacao {
  const row = registro(value);
  const contar = (key: string) => {
    const result = row[key];
    if (typeof result !== "number" || !Number.isSafeInteger(result) || result < 0) {
      throw new Error("O resultado da importação retornado pelo Supabase está inválido.");
    }
    return result;
  };
  const listar = (key: string) => {
    const result = row[key];
    if (!Array.isArray(result) || result.some((item) => typeof item !== "string")) {
      throw new Error("A lista de resultados da importação retornada pelo Supabase está inválida.");
    }
    return result as string[];
  };

  return {
    novos: contar("novos"),
    atualizados: contar("atualizados"),
    associacoesCriadas: contar("associacoes_criadas"),
    associacoesInativadas: contar("associacoes_inativadas"),
    associacoesReativadas: contar("associacoes_reativadas"),
    materiaisReativados: contar("materiais_reativados"),
    materiaisGlobalmenteInativados: contar("materiais_globalmente_inativados"),
    codigosNovos: listar("codigos_novos"),
    codigosAtualizados: listar("codigos_atualizados"),
    codigosAssociacoesCriadas: listar("codigos_associacoes_criadas"),
    codigosAssociacoesInativadas: listar("codigos_associacoes_inativadas"),
    codigosAssociacoesReativadas: listar("codigos_associacoes_reativadas"),
    codigosMateriaisReativados: listar("codigos_materiais_reativados"),
    codigosMateriaisGlobalmenteInativados: listar("codigos_materiais_globalmente_inativados"),
  };
}

function obterCelula(
  folha: XLSX.WorkSheet,
  linha: number,
  coluna: number,
): XLSX.CellObject | undefined {
  const celula = folha[XLSX.utils.encode_cell({ r: linha, c: coluna })];
  return celula && typeof celula === "object" ? (celula as XLSX.CellObject) : undefined;
}

function valorCelulaTexto(celula: XLSX.CellObject | undefined): string {
  if (!celula || celula.v === null || celula.v === undefined) return "";
  if (typeof celula.w === "string") return celula.w.trim();
  if (typeof celula.v === "string") return celula.v.trim();
  return String(celula.v).trim();
}

function normalizarCabecalho(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

export async function lerPlanilhaMateriais(file: File): Promise<{
  linhas: LinhaImportacao[];
  erros: string[];
}> {
  const extensao = file.name.split(".").pop()?.toLowerCase();
  if (extensao !== "xlsx" && extensao !== "xls") {
    throw new Error("Selecione uma planilha .xlsx ou .xls.");
  }
  if (file.size === 0) throw new Error("O arquivo selecionado está vazio.");
  if (file.size > 20 * 1024 * 1024) {
    throw new Error("O arquivo excede o limite de 20 MB.");
  }

  const workbook = XLSX.read(await file.arrayBuffer(), {
    type: "array",
    cellFormula: true,
    cellText: true,
  });
  const nomeFolha = workbook.SheetNames[0];
  if (!nomeFolha) throw new Error("A planilha não contém uma folha de dados.");

  const folha = workbook.Sheets[nomeFolha];
  if (!folha) throw new Error("Não foi possível ler a primeira folha da planilha.");
  const referencia = folha["!ref"];
  if (!referencia) throw new Error("A primeira folha da planilha está vazia.");
  const intervalo = XLSX.utils.decode_range(referencia);

  let linhaCabecalho = -1;
  let colunaCodigo = -1;
  let colunaDescricao = -1;
  const ultimaLinhaCabecalho = Math.min(intervalo.e.r, intervalo.s.r + 19);

  for (let linha = intervalo.s.r; linha <= ultimaLinhaCabecalho; linha += 1) {
    let codigoEncontrado = -1;
    let descricaoEncontrada = -1;
    for (let coluna = intervalo.s.c; coluna <= intervalo.e.c; coluna += 1) {
      const cabecalho = normalizarCabecalho(valorCelulaTexto(obterCelula(folha, linha, coluna)));
      if (codigoEncontrado < 0 && cabecalho.includes("codigo")) codigoEncontrado = coluna;
      if (descricaoEncontrada < 0 && cabecalho.includes("descricao")) {
        descricaoEncontrada = coluna;
      }
    }
    if (codigoEncontrado >= 0 && descricaoEncontrada >= 0) {
      linhaCabecalho = linha;
      colunaCodigo = codigoEncontrado;
      colunaDescricao = descricaoEncontrada;
      break;
    }
  }

  if (linhaCabecalho < 0) {
    throw new Error("Não encontrei as colunas Código e Descrição na primeira folha.");
  }

  const linhas: LinhaImportacao[] = [];
  const erros: string[] = [];
  for (let linha = linhaCabecalho + 1; linha <= intervalo.e.r; linha += 1) {
    const celulaCodigo = obterCelula(folha, linha, colunaCodigo);
    const celulaDescricao = obterCelula(folha, linha, colunaDescricao);
    const codigo = valorCelulaTexto(celulaCodigo);
    const descricao = valorCelulaTexto(celulaDescricao);
    if (!codigo && !descricao) continue;

    const numeroLinha = linha + 1;
    if (celulaCodigo?.f || celulaDescricao?.f) {
      erros.push(`Linha ${numeroLinha}: Código e Descrição não podem ser fórmulas.`);
    } else if (!codigo || !descricao) {
      erros.push(`Linha ${numeroLinha}: Código e Descrição são obrigatórios.`);
    } else {
      linhas.push({ codigo, descricao, linha: numeroLinha });
    }
  }

  if (linhas.length === 0 && erros.length === 0) {
    erros.push("A planilha não contém materiais após o cabeçalho.");
  }
  return { linhas, erros };
}

export function calcularPreviaImportacao(
  linhas: LinhaImportacao[],
  categoriaCodigo: number,
  materiais: MaterialAdmin[],
): PreviaImportacao {
  const inconsistencias: string[] = [];
  const ocorrencias = new Map<string, LinhaImportacao[]>();
  for (const linha of linhas) {
    const ocorrenciasCodigo = ocorrencias.get(linha.codigo) ?? [];
    ocorrenciasCodigo.push(linha);
    ocorrencias.set(linha.codigo, ocorrenciasCodigo);
  }

  for (const [codigo, duplicatas] of ocorrencias) {
    if (duplicatas.length > 1) {
      inconsistencias.push(
        `Código ${codigo} duplicado nas linhas ${duplicatas.map((linha) => linha.linha).join(", ")}.`,
      );
    }
  }

  const materiaisPorCodigo = new Map(materiais.map((material) => [material.codigo, material]));
  const novos: LinhaImportacao[] = [];
  const atualizados: LinhaImportacao[] = [];
  const associacoesCriadas: LinhaImportacao[] = [];
  const associacoesReativadas: LinhaImportacao[] = [];
  const materiaisReativados: LinhaImportacao[] = [];
  const linhasUnicas = linhas.filter((linha) => (ocorrencias.get(linha.codigo)?.length ?? 0) === 1);
  const codigosImportados = new Set(linhasUnicas.map((linha) => linha.codigo));

  for (const linha of linhasUnicas) {
    const material = materiaisPorCodigo.get(linha.codigo);
    if (!material) {
      novos.push(linha);
      continue;
    }

    const outrasAssociacoes = material.categorias.filter(
      (associacao) => associacao.categoriaCodigo !== categoriaCodigo && associacao.ativa,
    );
    if (material.descricao !== linha.descricao && outrasAssociacoes.length > 0) {
      inconsistencias.push(
        `Código ${linha.codigo}: descrição da planilha difere do cadastro compartilhado e o material está associado a ${outrasAssociacoes.map((associacao) => `${associacao.categoriaCodigo} — ${associacao.categoriaNome}`).join(", ")}.`,
      );
    } else if (material.descricao !== linha.descricao) {
      atualizados.push(linha);
    }

    const associacao = material.categorias.find((item) => item.categoriaCodigo === categoriaCodigo);
    if (!associacao) associacoesCriadas.push(linha);
    else if (!associacao.ativa) associacoesReativadas.push(linha);
    if (!material.ativo) materiaisReativados.push(linha);
  }

  const associacoesInativadas = materiais.filter(
    (material) =>
      material.categorias.some(
        (associacao) => associacao.categoriaCodigo === categoriaCodigo && associacao.ativa,
      ) && !codigosImportados.has(material.codigo),
  );

  return {
    linhasUnicas,
    novos,
    atualizados,
    associacoesCriadas,
    associacoesInativadas,
    associacoesReativadas,
    materiaisReativados,
    inconsistencias,
  };
}
