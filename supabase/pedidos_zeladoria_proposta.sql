-- PROPOSTA — Pedidos da Zeladoria
-- Este arquivo ainda nao foi executado. Ele cria somente objetos zel_*.
-- O UUID administrativo abaixo foi confirmado em auth.users e public.usuarios.

begin;

create table public.zel_categorias (
  codigo integer primary key check (codigo in (1008, 1009, 1010, 1011, 1012)),
  nome text not null unique,
  ativa boolean not null default true,
  criado_em timestamptz not null default now()
);

insert into public.zel_categorias (codigo, nome) values
  (1008, 'Zeladoria'),
  (1009, 'EPI''s'),
  (1010, 'Papelaria'),
  (1011, 'Indiretos'),
  (1012, 'Informática')
on conflict (codigo) do nothing;

create table public.zel_materiais (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique check (btrim(codigo) <> ''),
  descricao text not null check (btrim(descricao) <> ''),
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  alterado_em timestamptz not null default now()
);

create table public.zel_material_categoria (
  material_id uuid not null references public.zel_materiais(id) on delete restrict,
  categoria_codigo integer not null references public.zel_categorias(codigo) on delete restrict,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  primary key (material_id, categoria_codigo)
);

create table public.zel_administradores (
  usuario_id uuid primary key references public.usuarios(id) on delete restrict,
  criado_em timestamptz not null default now()
);

insert into public.zel_administradores (usuario_id)
values ('2443f8ec-3a16-4962-8051-c86d04e8f0ba'::uuid);

create table public.zel_pedido_sequencias (
  ano integer primary key,
  ultimo_numero integer not null check (ultimo_numero between 1 and 99999)
);

create table public.zel_pedidos (
  id uuid primary key default gen_random_uuid(),
  identificador text not null unique,
  categoria_codigo integer not null references public.zel_categorias(codigo) on delete restrict,
  status text not null default 'em_montagem'
    check (status in ('em_montagem', 'csv_gerado', 'rm_vinculada', 'finalizada', 'cancelada')),
  criado_por uuid not null references public.usuarios(id) on delete restrict,
  criado_em timestamptz not null default now(),
  alterado_em timestamptz not null default now(),
  conteudo_versao integer not null default 1 check (conteudo_versao > 0),
  csv_conteudo_versao integer,
  csv_desatualizado boolean generated always as (
    csv_conteudo_versao is not null and csv_conteudo_versao <> conteudo_versao
  ) stored,
  csv_gerado_por uuid references public.usuarios(id) on delete restrict,
  csv_gerado_em timestamptz,
  rm text unique check (rm is null or (rm <> '' and rm = btrim(rm))),
  rm_original text check (rm_original is null or (rm_original <> '' and rm_original = btrim(rm_original))),
  rm_vinculada_por uuid references public.usuarios(id) on delete restrict,
  rm_vinculada_em timestamptz,
  rm_corrigida_de text check (rm_corrigida_de is null or (rm_corrigida_de <> '' and rm_corrigida_de = btrim(rm_corrigida_de))),
  rm_corrigida_por uuid references public.usuarios(id) on delete restrict,
  rm_corrigida_em timestamptz,
  finalizado_por uuid references public.usuarios(id) on delete restrict,
  finalizado_em timestamptz,
  cancelado_por uuid references public.usuarios(id) on delete restrict,
  cancelado_em timestamptz,
  motivo_cancelamento text,
  check (csv_conteudo_versao is null or csv_conteudo_versao > 0),
  check ((rm is null) = (rm_original is null)),
  check ((rm_original is null) = (rm_vinculada_por is null)),
  check ((csv_gerado_por is null) = (csv_gerado_em is null)),
  check ((rm_vinculada_por is null) = (rm_vinculada_em is null)),
  check ((rm_corrigida_de is null) = (rm_corrigida_por is null)),
  check ((rm_corrigida_por is null) = (rm_corrigida_em is null)),
  check ((finalizado_por is null) = (finalizado_em is null)),
  check ((cancelado_por is null) = (cancelado_em is null)),
  check (status not in ('rm_vinculada', 'finalizada') or rm is not null),
  check ((status = 'finalizada') = (finalizado_em is not null)),
  check ((status = 'cancelada') = (cancelado_em is not null)),
  check (
    (status = 'cancelada' and nullif(btrim(motivo_cancelamento), '') is not null)
    or (status <> 'cancelada' and motivo_cancelamento is null)
  )
);

create table public.zel_pedido_itens (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references public.zel_pedidos(id) on delete restrict,
  material_id uuid not null references public.zel_materiais(id) on delete restrict,
  codigo_material_snapshot text not null,
  descricao_material_snapshot text not null,
  quantidade integer not null check (quantidade > 0),
  criado_em timestamptz not null default now(),
  alterado_em timestamptz not null default now(),
  constraint zel_pedido_itens_pedido_material_unique unique (pedido_id, material_id)
);

create index zel_pedidos_criador_data_idx
  on public.zel_pedidos (criado_por, criado_em desc);
create index zel_pedidos_categoria_status_idx
  on public.zel_pedidos (categoria_codigo, status);
create index zel_material_categoria_categoria_idx
  on public.zel_material_categoria (categoria_codigo);
create index zel_pedido_itens_material_idx
  on public.zel_pedido_itens (material_id);

create or replace function public.zel_marcar_material_alterado()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $function$
begin
  new.alterado_em := clock_timestamp();
  return new;
end;
$function$;

create trigger zel_materiais_marcar_alteracao
before update on public.zel_materiais
for each row execute function public.zel_marcar_material_alterado();

create or replace function public.zel_eh_admin_materiais()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $function$
  select exists (
    select 1
    from public.zel_administradores a
    where a.usuario_id = auth.uid()
  );
$function$;

create or replace function public.zel_preparar_pedido()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_ano integer;
  v_numero integer;
begin
  if auth.uid() is null then
    raise exception 'Sessao autenticada obrigatoria para criar pedido.';
  end if;

  if not exists (
    select 1 from public.zel_categorias c
    where c.codigo = new.categoria_codigo and c.ativa
  ) then
    raise exception 'Categoria inexistente ou inativa.';
  end if;

  new.criado_por := auth.uid();
  new.criado_em := clock_timestamp();
  new.alterado_em := new.criado_em;
  new.identificador := null;
  new.status := 'em_montagem';
  new.conteudo_versao := 1;
  new.csv_conteudo_versao := null;
  new.csv_gerado_por := null;
  new.csv_gerado_em := null;
  new.rm := null;
  new.rm_original := null;
  new.rm_vinculada_por := null;
  new.rm_vinculada_em := null;
  new.rm_corrigida_de := null;
  new.rm_corrigida_por := null;
  new.rm_corrigida_em := null;
  new.finalizado_por := null;
  new.finalizado_em := null;
  new.cancelado_por := null;
  new.cancelado_em := null;
  new.motivo_cancelamento := null;

  v_ano := extract(year from timezone('America/Sao_Paulo', new.criado_em))::integer;

  insert into public.zel_pedido_sequencias (ano, ultimo_numero)
  values (v_ano, 1)
  on conflict (ano) do update
    set ultimo_numero = public.zel_pedido_sequencias.ultimo_numero + 1
    where public.zel_pedido_sequencias.ultimo_numero < 99999
  returning ultimo_numero into v_numero;

  if v_numero is null then
    raise exception 'Limite anual de 99999 pedidos atingido para %.', v_ano;
  end if;

  new.identificador := format('ZEL-%s-%s', v_ano, lpad(v_numero::text, 5, '0'));
  return new;
end;
$function$;

create trigger zel_pedidos_preparar_insert
before insert on public.zel_pedidos
for each row execute function public.zel_preparar_pedido();

create or replace function public.zel_validar_item_pedido()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_pedido_id uuid;
  v_categoria integer;
  v_criado_por uuid;
  v_status text;
  v_codigo text;
  v_descricao text;
begin
  if tg_op = 'DELETE' then
    v_pedido_id := old.pedido_id;
  else
    v_pedido_id := new.pedido_id;
  end if;

  select p.categoria_codigo, p.criado_por, p.status
    into v_categoria, v_criado_por, v_status
  from public.zel_pedidos p
  where p.id = v_pedido_id
  for update;

  if not found
     or v_criado_por is distinct from auth.uid()
     or v_status not in ('em_montagem', 'csv_gerado') then
    raise exception 'Pedido indisponivel para alteracao por este usuario.';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;

  if not exists (
    select 1
    from public.zel_categorias c
    where c.codigo = v_categoria
      and c.ativa
  ) then
    raise exception 'Categoria do pedido inexistente ou inativa.';
  end if;

  if tg_op = 'INSERT' then
    select m.codigo, m.descricao
      into v_codigo, v_descricao
    from public.zel_materiais m
    join public.zel_material_categoria mc
      on mc.material_id = m.id
     and mc.categoria_codigo = v_categoria
     and mc.ativo
    where m.id = new.material_id
      and m.ativo;

    if not found then
      raise exception 'Material ativo nao associado a categoria do pedido.';
    end if;

    new.codigo_material_snapshot := v_codigo;
    new.descricao_material_snapshot := v_descricao;
    new.criado_em := clock_timestamp();
  else
    if new.pedido_id is distinct from old.pedido_id
       or new.material_id is distinct from old.material_id then
      raise exception 'Pedido e material do item nao podem ser alterados.';
    end if;

    new.pedido_id := old.pedido_id;
    new.material_id := old.material_id;
    new.codigo_material_snapshot := old.codigo_material_snapshot;
    new.descricao_material_snapshot := old.descricao_material_snapshot;
    new.criado_em := old.criado_em;
  end if;

  new.alterado_em := clock_timestamp();
  return new;
end;
$function$;

create trigger zel_pedido_itens_validar
before insert or update or delete on public.zel_pedido_itens
for each row execute function public.zel_validar_item_pedido();

create or replace function public.zel_incrementar_versao_pedido()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_pedido_id uuid;
begin
  if tg_op = 'UPDATE' then
    if new.quantidade is not distinct from old.quantidade then
      return new;
    end if;
  end if;

  if tg_op = 'DELETE' then
    v_pedido_id := old.pedido_id;
  else
    v_pedido_id := new.pedido_id;
  end if;

  update public.zel_pedidos
  set conteudo_versao = conteudo_versao + 1,
      alterado_em = clock_timestamp()
  where id = v_pedido_id;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$function$;

create trigger zel_pedido_itens_incrementar_versao
after insert or update or delete on public.zel_pedido_itens
for each row execute function public.zel_incrementar_versao_pedido();

-- UPSERT da aplicacao usa (pedido_id, material_id) como chave e atualiza apenas quantidade.
-- A aplicacao deve enviar a versao lida junto com os dados usados para montar o CSV.
create or replace function public.zel_registrar_csv(
  p_pedido_id uuid,
  p_versao_conteudo integer
)
returns public.zel_pedidos
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_pedido public.zel_pedidos;
begin
  if auth.uid() is null or p_versao_conteudo is null then
    raise exception 'Sessao autenticada e versao do conteudo sao obrigatorias.';
  end if;

  select p.*
    into v_pedido
  from public.zel_pedidos p
  where p.id = p_pedido_id
    and p.criado_por = auth.uid()
    and p.status in ('em_montagem', 'csv_gerado')
  for update;

  if not found then
    raise exception 'Pedido nao encontrado ou indisponivel para gerar CSV.';
  end if;

  if v_pedido.conteudo_versao <> p_versao_conteudo then
    raise exception 'O conteudo do pedido mudou durante a geracao do CSV; gere o arquivo novamente.';
  end if;

  if not exists (
    select 1
    from public.zel_pedido_itens i
    where i.pedido_id = p_pedido_id
  ) then
    raise exception 'Nao e possivel registrar CSV de pedido sem itens.';
  end if;

  update public.zel_pedidos
  set status = 'csv_gerado',
      csv_conteudo_versao = conteudo_versao,
      csv_gerado_por = auth.uid(),
      csv_gerado_em = clock_timestamp(),
      alterado_em = clock_timestamp()
  where id = p_pedido_id
    and criado_por = auth.uid()
    and status in ('em_montagem', 'csv_gerado')
    and conteudo_versao = p_versao_conteudo
  returning * into v_pedido;

  if not found then
    raise exception 'O conteudo do pedido mudou durante a geracao do CSV; gere o arquivo novamente.';
  end if;

  return v_pedido;
end;
$function$;

create or replace function public.zel_vincular_rm(p_pedido_id uuid, p_rm text)
returns public.zel_pedidos
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_rm text := nullif(btrim(p_rm), '');
  v_pedido public.zel_pedidos;
begin
  if auth.uid() is null or v_rm is null then
    raise exception 'Usuario autenticado e RM preenchida sao obrigatorios.';
  end if;

  select p.*
    into v_pedido
  from public.zel_pedidos p
  where p.id = p_pedido_id
    and p.criado_por = auth.uid()
    and p.status in ('csv_gerado', 'rm_vinculada')
    and p.csv_conteudo_versao = p.conteudo_versao
  for update;

  if not found then
    raise exception 'Pedido nao encontrado, CSV desatualizado ou indisponivel para vincular RM.';
  end if;

  if v_pedido.status = 'rm_vinculada' then
    if v_pedido.rm is not distinct from v_rm then
      return v_pedido;
    end if;

    update public.zel_pedidos
    set rm = v_rm,
        rm_corrigida_de = v_pedido.rm,
        rm_corrigida_por = auth.uid(),
        rm_corrigida_em = clock_timestamp(),
        alterado_em = clock_timestamp()
    where id = p_pedido_id
    returning * into v_pedido;
  else
    update public.zel_pedidos
    set status = 'rm_vinculada',
        rm = v_rm,
        rm_original = v_rm,
        rm_vinculada_por = auth.uid(),
        rm_vinculada_em = clock_timestamp(),
        alterado_em = clock_timestamp()
    where id = p_pedido_id
    returning * into v_pedido;
  end if;

  return v_pedido;
end;
$function$;

create or replace function public.zel_finalizar_pedido(p_pedido_id uuid)
returns public.zel_pedidos
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_pedido public.zel_pedidos;
begin
  if auth.uid() is null then
    raise exception 'Sessao autenticada obrigatoria.';
  end if;

  update public.zel_pedidos
  set status = 'finalizada',
      finalizado_por = auth.uid(),
      finalizado_em = clock_timestamp(),
      alterado_em = clock_timestamp()
  where id = p_pedido_id
    and criado_por = auth.uid()
    and status = 'rm_vinculada'
    and rm is not null
    and csv_conteudo_versao = conteudo_versao
  returning * into v_pedido;

  if not found then
    raise exception 'Pedido nao encontrado ou indisponivel para finalizar.';
  end if;

  return v_pedido;
end;
$function$;

create or replace function public.zel_cancelar_pedido(p_pedido_id uuid, p_motivo text)
returns public.zel_pedidos
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_motivo text := nullif(btrim(p_motivo), '');
  v_pedido public.zel_pedidos;
begin
  if auth.uid() is null or v_motivo is null then
    raise exception 'Usuario autenticado e motivo do cancelamento sao obrigatorios.';
  end if;

  update public.zel_pedidos
  set status = 'cancelada',
      cancelado_por = auth.uid(),
      cancelado_em = clock_timestamp(),
      motivo_cancelamento = v_motivo,
      alterado_em = clock_timestamp()
  where id = p_pedido_id
    and criado_por = auth.uid()
    and status in ('em_montagem', 'csv_gerado')
  returning * into v_pedido;

  if not found then
    raise exception 'Pedido nao encontrado ou indisponivel para cancelar.';
  end if;

  return v_pedido;
end;
$function$;

create or replace function public.zel_alterar_categoria_pedido(
  p_pedido_id uuid,
  p_categoria_codigo integer
)
returns public.zel_pedidos
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_pedido public.zel_pedidos;
begin
  if auth.uid() is null then
    raise exception 'Sessao autenticada obrigatoria.';
  end if;

  perform 1
  from public.zel_pedidos p
  where p.id = p_pedido_id
    and p.criado_por = auth.uid()
    and p.status in ('em_montagem', 'csv_gerado')
  for update;

  if not found then
    raise exception 'Pedido nao encontrado ou indisponivel para alterar categoria.';
  end if;

  if not exists (
    select 1 from public.zel_categorias c
    where c.codigo = p_categoria_codigo and c.ativa
  ) then
    raise exception 'Categoria inexistente ou inativa.';
  end if;

  if exists (
    select 1
    from public.zel_pedido_itens i
    where i.pedido_id = p_pedido_id
      and not exists (
        select 1
        from public.zel_material_categoria mc
        join public.zel_materiais m
          on m.id = mc.material_id and m.ativo
        where mc.material_id = i.material_id
          and mc.categoria_codigo = p_categoria_codigo
          and mc.ativo
      )
  ) then
    raise exception 'Remova ou ajuste itens sem associacao com a nova categoria antes de troca-la.';
  end if;

  update public.zel_pedidos
  set categoria_codigo = p_categoria_codigo,
      conteudo_versao = conteudo_versao + 1,
      alterado_em = clock_timestamp()
  where id = p_pedido_id
    and criado_por = auth.uid()
    and status in ('em_montagem', 'csv_gerado')
  returning * into v_pedido;

  if not found then
    raise exception 'Pedido nao encontrado ou indisponivel para alterar categoria.';
  end if;

  return v_pedido;
end;
$function$;

alter table public.zel_categorias enable row level security;
alter table public.zel_materiais enable row level security;
alter table public.zel_material_categoria enable row level security;
alter table public.zel_administradores enable row level security;
alter table public.zel_pedido_sequencias enable row level security;
alter table public.zel_pedidos enable row level security;
alter table public.zel_pedido_itens enable row level security;

create policy zel_categorias_select_ativas
  on public.zel_categorias for select to authenticated
  using (ativa or public.zel_eh_admin_materiais());
create policy zel_categorias_admin
  on public.zel_categorias for all to authenticated
  using (public.zel_eh_admin_materiais())
  with check (public.zel_eh_admin_materiais());

create policy zel_materiais_select_ativos
  on public.zel_materiais for select to authenticated
  using (ativo or public.zel_eh_admin_materiais());
create policy zel_materiais_admin
  on public.zel_materiais for all to authenticated
  using (public.zel_eh_admin_materiais())
  with check (public.zel_eh_admin_materiais());

create policy zel_material_categoria_select_ativas
  on public.zel_material_categoria for select to authenticated
  using (
    public.zel_eh_admin_materiais()
    or (
      ativo
      and exists (
        select 1 from public.zel_materiais m
        join public.zel_categorias c on c.codigo = zel_material_categoria.categoria_codigo
        where m.id = zel_material_categoria.material_id
          and m.ativo and c.ativa
      )
    )
  );
create policy zel_material_categoria_admin
  on public.zel_material_categoria for all to authenticated
  using (public.zel_eh_admin_materiais())
  with check (public.zel_eh_admin_materiais());

create policy zel_pedidos_select_proprios_ou_terminais
  on public.zel_pedidos for select to authenticated
  using (
    criado_por = auth.uid()
    or status in ('finalizada', 'cancelada')
  );
create policy zel_pedidos_insert_proprio
  on public.zel_pedidos for insert to authenticated
  with check (criado_por = auth.uid() and status = 'em_montagem');

create policy zel_pedido_itens_select_pedido_visivel
  on public.zel_pedido_itens for select to authenticated
  using (
    exists (
      select 1 from public.zel_pedidos p
      where p.id = zel_pedido_itens.pedido_id
        and (p.criado_por = auth.uid() or p.status in ('finalizada', 'cancelada'))
    )
  );
create policy zel_pedido_itens_insert_pedido_proprio_aberto
  on public.zel_pedido_itens for insert to authenticated
  with check (
    exists (
      select 1 from public.zel_pedidos p
      where p.id = zel_pedido_itens.pedido_id
        and p.criado_por = auth.uid()
        and p.status in ('em_montagem', 'csv_gerado')
    )
  );
create policy zel_pedido_itens_update_pedido_proprio_aberto
  on public.zel_pedido_itens for update to authenticated
  using (
    exists (
      select 1 from public.zel_pedidos p
      where p.id = zel_pedido_itens.pedido_id
        and p.criado_por = auth.uid()
        and p.status in ('em_montagem', 'csv_gerado')
    )
  )
  with check (
    exists (
      select 1 from public.zel_pedidos p
      where p.id = zel_pedido_itens.pedido_id
        and p.criado_por = auth.uid()
        and p.status in ('em_montagem', 'csv_gerado')
    )
  );
create policy zel_pedido_itens_delete_pedido_proprio_aberto
  on public.zel_pedido_itens for delete to authenticated
  using (
    exists (
      select 1 from public.zel_pedidos p
      where p.id = zel_pedido_itens.pedido_id
        and p.criado_por = auth.uid()
        and p.status in ('em_montagem', 'csv_gerado')
    )
  );

revoke all on table
  public.zel_categorias,
  public.zel_materiais,
  public.zel_material_categoria,
  public.zel_administradores,
  public.zel_pedido_sequencias,
  public.zel_pedidos,
  public.zel_pedido_itens
from public, anon, authenticated;

grant select, insert on public.zel_categorias to authenticated;
grant update (nome, ativa) on public.zel_categorias to authenticated;
grant select, insert on public.zel_materiais to authenticated;
grant update (codigo, descricao, ativo) on public.zel_materiais to authenticated;
grant select, insert on public.zel_material_categoria to authenticated;
grant update (ativo) on public.zel_material_categoria to authenticated;
grant select on public.zel_pedidos to authenticated;
grant insert (categoria_codigo) on public.zel_pedidos to authenticated;
grant select, insert, delete on public.zel_pedido_itens to authenticated;
grant update (pedido_id, material_id, quantidade) on public.zel_pedido_itens to authenticated;

revoke all on function public.zel_eh_admin_materiais() from public, anon, authenticated;
grant execute on function public.zel_eh_admin_materiais() to authenticated;
revoke all on function public.zel_marcar_material_alterado() from public, anon, authenticated;
revoke all on function public.zel_preparar_pedido() from public, anon, authenticated;
revoke all on function public.zel_validar_item_pedido() from public, anon, authenticated;
revoke all on function public.zel_incrementar_versao_pedido() from public, anon, authenticated;
revoke all on function public.zel_registrar_csv(uuid, integer) from public, anon, authenticated;
revoke all on function public.zel_vincular_rm(uuid, text) from public, anon, authenticated;
revoke all on function public.zel_finalizar_pedido(uuid) from public, anon, authenticated;
revoke all on function public.zel_cancelar_pedido(uuid, text) from public, anon, authenticated;
revoke all on function public.zel_alterar_categoria_pedido(uuid, integer) from public, anon, authenticated;
grant execute on function public.zel_registrar_csv(uuid, integer) to authenticated;
grant execute on function public.zel_vincular_rm(uuid, text) to authenticated;
grant execute on function public.zel_finalizar_pedido(uuid) to authenticated;
grant execute on function public.zel_cancelar_pedido(uuid, text) to authenticated;
grant execute on function public.zel_alterar_categoria_pedido(uuid, integer) to authenticated;

commit;
