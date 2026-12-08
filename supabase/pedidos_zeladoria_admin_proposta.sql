-- Proposta de RPCs administrativos do modulo Pedidos da Zeladoria.
-- Pressupoe que a estrutura zel_* ja existe. Este script nao cria tabelas,
-- nao altera politicas RLS e nao modifica objetos do modulo Devolucoes.
-- Nao executar sem revisao e autorizacao explicita.

begin;

do $precondicoes$
begin
  if to_regclass('public.zel_categorias') is null
     or to_regclass('public.zel_materiais') is null
     or to_regclass('public.zel_material_categoria') is null
     or to_regclass('public.zel_administradores') is null then
    raise exception 'As tabelas base do modulo Zeladoria nao estao completas.';
  end if;

  if to_regprocedure('public.zel_eh_admin_materiais()') is null then
    raise exception 'A funcao zel_eh_admin_materiais() nao existe.';
  end if;
end;
$precondicoes$;

create function public.zel_admin_criar_material(
  p_codigo text,
  p_descricao text,
  p_categoria_codigo integer
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_codigo text := nullif(btrim(p_codigo), '');
  v_descricao text := nullif(btrim(p_descricao), '');
  v_material_id uuid;
begin
  if auth.uid() is null or not public.zel_eh_admin_materiais() then
    raise exception using
      errcode = '42501',
      message = 'Somente administradores de materiais podem cadastrar materiais.';
  end if;

  if v_codigo is null or v_descricao is null or p_categoria_codigo is null then
    raise exception 'Codigo, descricao e categoria sao obrigatorios.';
  end if;

  perform 1
  from public.zel_categorias c
  where c.codigo = p_categoria_codigo
    and c.ativa
  for share;

  if not found then
    raise exception 'A categoria nao existe ou esta inativa.';
  end if;

  if exists (
    select 1
    from public.zel_materiais m
    where m.codigo = v_codigo
  ) then
    raise exception 'O codigo % ja esta registrado no catalogo geral.', v_codigo
      using errcode = '23505';
  end if;

  insert into public.zel_materiais (codigo, descricao, ativo)
  values (v_codigo, v_descricao, true)
  returning id into v_material_id;

  insert into public.zel_material_categoria (
    material_id,
    categoria_codigo,
    ativo
  )
  values (v_material_id, p_categoria_codigo, true);

  return jsonb_build_object(
    'id', v_material_id,
    'codigo', v_codigo,
    'descricao', v_descricao,
    'categoria_codigo', p_categoria_codigo
  );
end;
$function$;

create function public.zel_admin_editar_material(
  p_material_id uuid,
  p_codigo text,
  p_descricao text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_codigo text := nullif(btrim(p_codigo), '');
  v_descricao text := nullif(btrim(p_descricao), '');
  v_material public.zel_materiais;
begin
  if auth.uid() is null or not public.zel_eh_admin_materiais() then
    raise exception using
      errcode = '42501',
      message = 'Somente administradores de materiais podem editar materiais.';
  end if;

  if p_material_id is null or v_codigo is null or v_descricao is null then
    raise exception 'Material, codigo e descricao sao obrigatorios.';
  end if;

  begin
    update public.zel_materiais m
    set codigo = v_codigo,
        descricao = v_descricao
    where m.id = p_material_id
    returning m.* into v_material;
  exception
    when unique_violation then
      raise exception 'O codigo % ja esta registrado no catalogo geral.', v_codigo
        using errcode = '23505';
  end;

  if not found then
    raise exception 'Material nao encontrado.';
  end if;

  return jsonb_build_object(
    'id', v_material.id,
    'codigo', v_material.codigo,
    'descricao', v_material.descricao,
    'ativo', v_material.ativo
  );
end;
$function$;

create function public.zel_admin_inativar_associacao(
  p_material_id uuid,
  p_categoria_codigo integer
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_material_ativo boolean;
begin
  if auth.uid() is null or not public.zel_eh_admin_materiais() then
    raise exception using
      errcode = '42501',
      message = 'Somente administradores de materiais podem inativar associacoes.';
  end if;

  if p_material_id is null or p_categoria_codigo is null then
    raise exception 'Material e categoria sao obrigatorios.';
  end if;

  select m.ativo
    into v_material_ativo
  from public.zel_materiais m
  where m.id = p_material_id
  for update;

  if not found then
    raise exception 'Material nao encontrado.';
  end if;

  update public.zel_material_categoria mc
  set ativo = false
  where mc.material_id = p_material_id
    and mc.categoria_codigo = p_categoria_codigo;

  if not found then
    raise exception 'Associacao de material e categoria nao encontrada.';
  end if;

  update public.zel_materiais m
  set ativo = exists (
    select 1
    from public.zel_material_categoria mc
    where mc.material_id = p_material_id
      and mc.ativo
  )
  where m.id = p_material_id
  returning m.ativo into v_material_ativo;

  if not found then
    raise exception 'Material nao encontrado.';
  end if;

  return jsonb_build_object(
    'material_id', p_material_id,
    'categoria_codigo', p_categoria_codigo,
    'associacao_ativa', false,
    'material_ativo', v_material_ativo
  );
end;
$function$;

create function public.zel_admin_importar_materiais(
  p_categoria_codigo integer,
  p_itens jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_item record;
  v_codigo text;
  v_descricao text;
  v_material_id uuid;
  v_descricao_atual text;
  v_material_ativo boolean;
  v_associacao_ativa boolean;
  v_codigo_conflitante text;
  v_ids_inativados uuid[] := array[]::uuid[];
  v_codigos_novos text[] := array[]::text[];
  v_codigos_atualizados text[] := array[]::text[];
  v_codigos_associacoes_criadas text[] := array[]::text[];
  v_codigos_associacoes_reativadas text[] := array[]::text[];
  v_codigos_associacoes_inativadas text[] := array[]::text[];
  v_codigos_materiais_reativados text[] := array[]::text[];
  v_codigos_materiais_reativados_apos_inativacao text[] := array[]::text[];
  v_codigos_materiais_inativados text[] := array[]::text[];
  v_novos integer := 0;
  v_atualizados integer := 0;
  v_associacoes_criadas integer := 0;
  v_associacoes_reativadas integer := 0;
  v_associacoes_inativadas integer := 0;
  v_materiais_reativados integer := 0;
  v_materiais_globalmente_inativados integer := 0;
begin
  if auth.uid() is null or not public.zel_eh_admin_materiais() then
    raise exception using
      errcode = '42501',
      message = 'Somente administradores de materiais podem importar planilhas.';
  end if;

  if p_itens is null or jsonb_typeof(p_itens) is distinct from 'array' then
    raise exception 'O conteudo da importacao precisa ser uma lista JSON de materiais.';
  end if;

  if jsonb_array_length(p_itens) = 0 then
    raise exception 'A importacao precisa conter pelo menos um material valido.';
  end if;

  perform 1
  from public.zel_categorias c
  where c.codigo = p_categoria_codigo
    and c.ativa
  for share;

  if not found then
    raise exception 'A categoria nao existe ou esta inativa.';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_itens) as entrada(item)
    where jsonb_typeof(entrada.item) is distinct from 'object'
       or jsonb_typeof(entrada.item -> 'codigo') is distinct from 'string'
       or jsonb_typeof(entrada.item -> 'descricao') is distinct from 'string'
       or nullif(btrim(entrada.item ->> 'codigo'), '') is null
       or nullif(btrim(entrada.item ->> 'descricao'), '') is null
  ) then
    raise exception 'Cada linha precisa ter codigo e descricao como texto nao vazio.';
  end if;

  if exists (
    select 1
    from (
      select btrim(entrada.item ->> 'codigo') as codigo
      from jsonb_array_elements(p_itens) as entrada(item)
      group by btrim(entrada.item ->> 'codigo')
      having count(*) > 1
    ) duplicados
  ) then
    raise exception 'A planilha contem codigos duplicados.';
  end if;

  select m.codigo
    into v_codigo_conflitante
  from jsonb_array_elements(p_itens) as entrada(item)
  join public.zel_materiais m
    on m.codigo = btrim(entrada.item ->> 'codigo')
  where m.descricao is distinct from btrim(entrada.item ->> 'descricao')
    and exists (
      select 1
      from public.zel_material_categoria mc
      where mc.material_id = m.id
        and mc.categoria_codigo <> p_categoria_codigo
        and mc.ativo
    )
  order by m.codigo
  limit 1;

  if found then
    raise exception
      'O codigo % possui descricao diferente em associacoes de outras categorias; revise o cadastro antes de importar.',
      v_codigo_conflitante
      using errcode = '23514';
  end if;

  perform m.id
  from public.zel_materiais m
  where exists (
    select 1
    from jsonb_array_elements(p_itens) as entrada(item)
    where btrim(entrada.item ->> 'codigo') = m.codigo
  )
  or exists (
    select 1
    from public.zel_material_categoria mc
    where mc.material_id = m.id
      and mc.categoria_codigo = p_categoria_codigo
      and mc.ativo
      and not exists (
        select 1
        from jsonb_array_elements(p_itens) as entrada(item)
        where btrim(entrada.item ->> 'codigo') = m.codigo
      )
  )
  order by m.id
  for update;

  for v_item in
    select
      btrim(entrada.item ->> 'codigo') as codigo,
      btrim(entrada.item ->> 'descricao') as descricao
    from jsonb_array_elements(p_itens) as entrada(item)
    order by btrim(entrada.item ->> 'codigo')
  loop
    v_material_id := null;
    v_descricao_atual := null;
    v_material_ativo := null;

    select m.id, m.descricao, m.ativo
      into v_material_id, v_descricao_atual, v_material_ativo
    from public.zel_materiais m
    where m.codigo = v_item.codigo
    for update;

    if found then
      if v_descricao_atual is distinct from v_item.descricao
         and exists (
           select 1
           from public.zel_material_categoria mc
           where mc.material_id = v_material_id
             and mc.categoria_codigo <> p_categoria_codigo
             and mc.ativo
         ) then
        raise exception
          'O codigo % possui descricao diferente em associacoes de outras categorias; revise o cadastro antes de importar.',
          v_item.codigo
          using errcode = '23514';
      end if;

      if v_descricao_atual is distinct from v_item.descricao then
        v_codigos_atualizados := array_append(v_codigos_atualizados, v_item.codigo);
        v_atualizados := v_atualizados + 1;
      end if;

      if not v_material_ativo then
        v_codigos_materiais_reativados := array_append(
          v_codigos_materiais_reativados,
          v_item.codigo
        );
        v_materiais_reativados := v_materiais_reativados + 1;
      end if;

      if v_descricao_atual is distinct from v_item.descricao
         or not v_material_ativo then
        update public.zel_materiais m
        set descricao = v_item.descricao,
            ativo = true
        where m.id = v_material_id;
      end if;
    else
      insert into public.zel_materiais (codigo, descricao, ativo)
      values (v_item.codigo, v_item.descricao, true)
      returning id into v_material_id;

      v_codigos_novos := array_append(v_codigos_novos, v_item.codigo);
      v_novos := v_novos + 1;
    end if;

    v_associacao_ativa := null;
    select mc.ativo
      into v_associacao_ativa
    from public.zel_material_categoria mc
    where mc.material_id = v_material_id
      and mc.categoria_codigo = p_categoria_codigo
    for update;

    if found then
      if not v_associacao_ativa then
        update public.zel_material_categoria mc
        set ativo = true
        where mc.material_id = v_material_id
          and mc.categoria_codigo = p_categoria_codigo;

        v_codigos_associacoes_reativadas := array_append(
          v_codigos_associacoes_reativadas,
          v_item.codigo
        );
        v_associacoes_reativadas := v_associacoes_reativadas + 1;
      end if;
    else
      insert into public.zel_material_categoria (
        material_id,
        categoria_codigo,
        ativo
      )
      values (v_material_id, p_categoria_codigo, true);

      v_codigos_associacoes_criadas := array_append(
        v_codigos_associacoes_criadas,
        v_item.codigo
      );
      v_associacoes_criadas := v_associacoes_criadas + 1;
    end if;
  end loop;

  with inativadas as (
    update public.zel_material_categoria mc
    set ativo = false
    where mc.categoria_codigo = p_categoria_codigo
      and mc.ativo
      and not exists (
        select 1
        from jsonb_array_elements(p_itens) as entrada(item)
        join public.zel_materiais m
          on m.codigo = btrim(entrada.item ->> 'codigo')
        where m.id = mc.material_id
      )
    returning mc.material_id
  )
  select
    coalesce(array_agg(inativadas.material_id), array[]::uuid[]),
    count(*)::integer
    into v_ids_inativados, v_associacoes_inativadas
  from inativadas;

  select coalesce(array_agg(m.codigo order by m.codigo), array[]::text[])
    into v_codigos_associacoes_inativadas
  from unnest(v_ids_inativados) as ids(material_id)
  join public.zel_materiais m on m.id = ids.material_id;

  with ajustados as (
    update public.zel_materiais m
    set ativo = exists (
      select 1
      from public.zel_material_categoria mc
      where mc.material_id = m.id
        and mc.ativo
    )
    where m.id = any(v_ids_inativados)
      and m.ativo is distinct from (exists (
        select 1
        from public.zel_material_categoria mc
        where mc.material_id = m.id
          and mc.ativo
      ))
    returning m.codigo, m.ativo
  )
  select
    coalesce(
      array_agg(ajustados.codigo order by ajustados.codigo)
        filter (where ajustados.ativo),
      array[]::text[]
    ),
    coalesce(
      array_agg(ajustados.codigo order by ajustados.codigo)
        filter (where not ajustados.ativo),
      array[]::text[]
    )
    into
      v_codigos_materiais_reativados_apos_inativacao,
      v_codigos_materiais_inativados
  from ajustados;

  v_codigos_materiais_reativados := array_cat(
    v_codigos_materiais_reativados,
    v_codigos_materiais_reativados_apos_inativacao
  );
  v_materiais_reativados := cardinality(v_codigos_materiais_reativados);
  v_materiais_globalmente_inativados := cardinality(v_codigos_materiais_inativados);

  return jsonb_build_object(
    'novos', v_novos,
    'atualizados', v_atualizados,
    'associacoes_criadas', v_associacoes_criadas,
    'associacoes_inativadas', v_associacoes_inativadas,
    'associacoes_reativadas', v_associacoes_reativadas,
    'materiais_reativados', v_materiais_reativados,
    'materiais_globalmente_inativados', v_materiais_globalmente_inativados,
    'codigos_novos', to_jsonb(v_codigos_novos),
    'codigos_atualizados', to_jsonb(v_codigos_atualizados),
    'codigos_associacoes_criadas', to_jsonb(v_codigos_associacoes_criadas),
    'codigos_associacoes_inativadas', to_jsonb(v_codigos_associacoes_inativadas),
    'codigos_associacoes_reativadas', to_jsonb(v_codigos_associacoes_reativadas),
    'codigos_materiais_reativados', to_jsonb(v_codigos_materiais_reativados),
    'codigos_materiais_globalmente_inativados', to_jsonb(v_codigos_materiais_inativados)
  );
end;
$function$;

revoke all on function public.zel_admin_criar_material(text, text, integer)
  from public, anon, authenticated;
revoke all on function public.zel_admin_editar_material(uuid, text, text)
  from public, anon, authenticated;
revoke all on function public.zel_admin_inativar_associacao(uuid, integer)
  from public, anon, authenticated;
revoke all on function public.zel_admin_importar_materiais(integer, jsonb)
  from public, anon, authenticated;

grant execute on function public.zel_admin_criar_material(text, text, integer)
  to authenticated;
grant execute on function public.zel_admin_editar_material(uuid, text, text)
  to authenticated;
grant execute on function public.zel_admin_inativar_associacao(uuid, integer)
  to authenticated;
grant execute on function public.zel_admin_importar_materiais(integer, jsonb)
  to authenticated;

commit;
