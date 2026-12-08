BEGIN;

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

COMMIT;
