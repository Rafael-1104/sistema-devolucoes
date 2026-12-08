import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

export interface CategoriaZeladoria {
  codigo: number;
  nome: string;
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

async function listarCategoriasAtivas(): Promise<CategoriaZeladoria[]> {
  const { data, error } = await supabase
    .from("zel_categorias")
    .select("codigo, nome")
    .eq("ativa", true)
    .order("codigo");

  if (error) throw error;
  return ((data ?? []) as unknown[]).map(parseCategoriaZeladoria);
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
