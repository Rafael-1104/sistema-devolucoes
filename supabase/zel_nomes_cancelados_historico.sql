-- REGISTRO — RPC de nomes para o historico de pedidos cancelados.
-- SQL aplicado manualmente no projeto Supabase de producao jwkqlzbgjxjhgefplsqo
-- em 08/12/2026. Este arquivo registra o SQL aplicado; nao e uma migracao pendente.
--
-- A funcao SECURITY DEFINER requer proprietario autorizado a consultar
-- zel_pedidos e usuarios mesmo com RLS habilitada.

begin;

create function public.zel_listar_nomes_cancelados_historico(
  p_identificadores text[]
)
returns table (
  identificador text,
  criador_nome text,
  cancelador_nome text
)
language plpgsql
stable
security definer
set search_path = pg_catalog
as $function$
begin
  if auth.uid() is null then
    raise exception 'Usuario nao autenticado.'
      using errcode = '28000';
  end if;

  if p_identificadores is null or cardinality(p_identificadores) = 0 then
    return;
  end if;

  if cardinality(p_identificadores) > 100 then
    raise exception 'A consulta excede o limite de pedidos permitido.'
      using errcode = '22023';
  end if;

  return query
  select p.identificador, criador.nome, cancelador.nome
  from public.zel_pedidos as p
  left join public.usuarios as criador
    on criador.id = p.criado_por
  left join public.usuarios as cancelador
    on cancelador.id = p.cancelado_por
  where p.identificador = any (p_identificadores)
    and p.status = 'cancelada';
end;
$function$;

revoke all on function public.zel_listar_nomes_cancelados_historico(text[])
  from public, anon, authenticated;
grant execute on function public.zel_listar_nomes_cancelados_historico(text[])
  to authenticated;

commit;
