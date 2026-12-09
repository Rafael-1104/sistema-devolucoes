const comparadorDescricao = new Intl.Collator("pt-BR", { sensitivity: "accent" });
const comparadorCodigo = new Intl.Collator("pt-BR", { numeric: true, sensitivity: "base" });

export function ordenarMateriaisPorDescricao<T extends { codigo: string; descricao: string }>(
  materiais: readonly T[],
): T[] {
  return [...materiais].sort(
    (a, b) =>
      comparadorDescricao.compare(a.descricao, b.descricao) ||
      comparadorCodigo.compare(a.codigo, b.codigo),
  );
}
