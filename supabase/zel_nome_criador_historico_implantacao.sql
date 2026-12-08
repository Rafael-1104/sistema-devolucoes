-- Execute the entire file in the Supabase SQL Editor for project
-- jwkqlzbgjxjhgefplsqo. Before running, confirm this exact project ref in
-- the Dashboard project selector or URL, then uncomment the SET LOCAL line.
-- The script aborts if the manual confirmation is absent or does not match.

BEGIN;

-- SET LOCAL zeladoria.confirmed_project_ref = 'jwkqlzbgjxjhgefplsqo';

DO $preflight$
DECLARE
  v_confirmed_project_ref text := nullif(
    pg_catalog.current_setting('zeladoria.confirmed_project_ref', true),
    ''
  );
  v_bypasses_rls boolean;
  v_pedidos_owner text;
  v_usuarios_owner text;
BEGIN
  IF v_confirmed_project_ref IS DISTINCT FROM 'jwkqlzbgjxjhgefplsqo' THEN
    RAISE EXCEPTION
      'Manual project confirmation missing or incorrect. Confirm jwkqlzbgjxjhgefplsqo in the Dashboard and enable the SET LOCAL line.';
  END IF;

  IF current_database() <> 'postgres' THEN
    RAISE EXCEPTION 'Unexpected database: %.', current_database();
  END IF;

  IF current_user <> 'postgres' OR session_user <> 'postgres' THEN
    RAISE EXCEPTION
      'Run this script in Supabase SQL Editor as postgres. Current role: %, session role: %.',
      current_user,
      session_user;
  END IF;

  SELECT r.rolbypassrls
  INTO v_bypasses_rls
  FROM pg_catalog.pg_roles AS r
  WHERE r.rolname = current_user;

  IF NOT coalesce(v_bypasses_rls, false) THEN
    RAISE EXCEPTION 'The executing role cannot bypass RLS for the SECURITY DEFINER function.';
  END IF;

  IF pg_catalog.to_regclass('public.zel_pedidos') IS NULL
     OR pg_catalog.to_regclass('public.usuarios') IS NULL THEN
    RAISE EXCEPTION 'Required tables public.zel_pedidos or public.usuarios are missing.';
  END IF;

  SELECT pg_catalog.pg_get_userbyid(c.relowner)
  INTO v_pedidos_owner
  FROM pg_catalog.pg_class AS c
  WHERE c.oid = 'public.zel_pedidos'::regclass;

  SELECT pg_catalog.pg_get_userbyid(c.relowner)
  INTO v_usuarios_owner
  FROM pg_catalog.pg_class AS c
  WHERE c.oid = 'public.usuarios'::regclass;

  IF v_pedidos_owner <> current_user OR v_usuarios_owner <> current_user THEN
    RAISE EXCEPTION
      'Unexpected table owners. zel_pedidos: %, usuarios: %.',
      v_pedidos_owner,
      v_usuarios_owner;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_attribute AS a
    WHERE a.attrelid = 'public.zel_pedidos'::regclass
      AND a.attname = 'identificador'
      AND a.atttypid = 'text'::regtype
      AND NOT a.attisdropped
  ) OR NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_attribute AS a
    WHERE a.attrelid = 'public.zel_pedidos'::regclass
      AND a.attname = 'criado_por'
      AND a.atttypid = 'uuid'::regtype
      AND NOT a.attisdropped
  ) OR NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_attribute AS a
    WHERE a.attrelid = 'public.zel_pedidos'::regclass
      AND a.attname = 'status'
      AND a.atttypid = 'text'::regtype
      AND NOT a.attisdropped
  ) OR NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_attribute AS a
    WHERE a.attrelid = 'public.usuarios'::regclass
      AND a.attname = 'id'
      AND a.atttypid = 'uuid'::regtype
      AND NOT a.attisdropped
  ) OR NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_attribute AS a
    WHERE a.attrelid = 'public.usuarios'::regclass
      AND a.attname = 'nome'
      AND a.atttypid = 'text'::regtype
      AND NOT a.attisdropped
  ) THEN
    RAISE EXCEPTION 'Required columns or column types do not match the reviewed schema.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_constraint AS c
    WHERE c.conname = 'zel_pedidos_criado_por_fkey'
      AND c.conrelid = 'public.zel_pedidos'::regclass
      AND c.confrelid = 'public.usuarios'::regclass
      AND c.contype = 'f'
      AND c.convalidated
  ) THEN
    RAISE EXCEPTION 'The validated creator foreign key is missing or differs from the reviewed schema.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_proc AS p
    JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'zel_listar_nomes_criadores_historico'
  ) THEN
    RAISE EXCEPTION
      'A public.zel_listar_nomes_criadores_historico function already exists; nothing was replaced.';
  END IF;
END;
$preflight$;

CREATE FUNCTION public.zel_listar_nomes_criadores_historico(p_identificadores text[])
RETURNS TABLE (identificador text, criador_nome text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado.'
      USING ERRCODE = '28000';
  END IF;

  IF p_identificadores IS NULL OR cardinality(p_identificadores) = 0 THEN
    RETURN;
  END IF;

  IF cardinality(p_identificadores) > 100 THEN
    RAISE EXCEPTION 'A consulta excede o limite de pedidos permitido.'
      USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  SELECT p.identificador, u.nome
  FROM public.zel_pedidos AS p
  JOIN public.usuarios AS u ON u.id = p.criado_por
  WHERE p.identificador = ANY (p_identificadores)
    AND p.status = 'finalizada';
END;
$function$;

REVOKE ALL ON FUNCTION public.zel_listar_nomes_criadores_historico(text[])
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.zel_listar_nomes_criadores_historico(text[])
  TO authenticated;

DO $postcheck$
DECLARE
  v_function oid;
  v_owner text;
  v_is_security_definer boolean;
  v_settings text[];
  v_identity_arguments text;
  v_result_type text;
  v_authenticated_oid oid;
BEGIN
  v_function :=
    pg_catalog.to_regprocedure('public.zel_listar_nomes_criadores_historico(text[])')::oid;

  IF v_function IS NULL THEN
    RAISE EXCEPTION 'Post-check failed: the RPC was not created.';
  END IF;

  SELECT
    pg_catalog.pg_get_userbyid(p.proowner),
    p.prosecdef,
    p.proconfig,
    pg_catalog.pg_get_function_identity_arguments(p.oid),
    pg_catalog.pg_get_function_result(p.oid)
  INTO
    v_owner,
    v_is_security_definer,
    v_settings,
    v_identity_arguments,
    v_result_type
  FROM pg_catalog.pg_proc AS p
  WHERE p.oid = v_function;

  IF v_owner <> 'postgres' THEN
    RAISE EXCEPTION 'Post-check failed: unexpected function owner %.', v_owner;
  END IF;

  IF NOT v_is_security_definer THEN
    RAISE EXCEPTION 'Post-check failed: SECURITY DEFINER is not enabled.';
  END IF;

  IF v_settings IS DISTINCT FROM ARRAY['search_path=pg_catalog']::text[] THEN
    RAISE EXCEPTION 'Post-check failed: search_path is not exactly the reviewed safe path.';
  END IF;

  IF v_identity_arguments <> 'p_identificadores text[]'
     OR v_result_type <> 'TABLE(identificador text, criador_nome text)' THEN
    RAISE EXCEPTION
      'Post-check failed: unexpected RPC signature or return shape: (%) -> %.',
      v_identity_arguments,
      v_result_type;
  END IF;

  SELECT r.oid
  INTO v_authenticated_oid
  FROM pg_catalog.pg_roles AS r
  WHERE r.rolname = 'authenticated';

  IF v_authenticated_oid IS NULL
     OR NOT pg_catalog.has_function_privilege('authenticated', v_function, 'EXECUTE') THEN
    RAISE EXCEPTION 'Post-check failed: authenticated does not have EXECUTE.';
  END IF;

  IF pg_catalog.has_function_privilege('anon', v_function, 'EXECUTE') THEN
    RAISE EXCEPTION 'Post-check failed: anon has EXECUTE.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_proc AS p
    CROSS JOIN LATERAL pg_catalog.aclexplode(
      coalesce(p.proacl, pg_catalog.acldefault('f', p.proowner))
    ) AS acl
    WHERE p.oid = v_function
      AND acl.grantee = 0
      AND acl.privilege_type = 'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'Post-check failed: PUBLIC has EXECUTE.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_proc AS p
    CROSS JOIN LATERAL pg_catalog.aclexplode(
      coalesce(p.proacl, pg_catalog.acldefault('f', p.proowner))
    ) AS acl
    WHERE p.oid = v_function
      AND acl.grantee = v_authenticated_oid
      AND acl.privilege_type = 'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'Post-check failed: authenticated lacks an explicit EXECUTE grant.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_proc AS p
    CROSS JOIN LATERAL pg_catalog.aclexplode(
      coalesce(p.proacl, pg_catalog.acldefault('f', p.proowner))
    ) AS acl
    WHERE p.oid = v_function
      AND acl.privilege_type = 'EXECUTE'
      AND acl.grantee NOT IN (0, v_authenticated_oid, p.proowner)
  ) THEN
    RAISE EXCEPTION 'Post-check failed: an unexpected role has EXECUTE.';
  END IF;
END;
$postcheck$;

COMMIT;
