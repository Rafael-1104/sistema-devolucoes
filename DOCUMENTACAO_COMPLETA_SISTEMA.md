# Documentacao completa do Sistema de Devolucoes

## 1. Contexto e objetivo

O Sistema de Devolucoes controla o fluxo interno de devolucao de materiais industriais. O produto permite autenticar colaboradores, montar devolucoes por materiais e lotes, dividir cada item em volumes, gerar um CSV no formato do ARECO, vincular o numero da requisicao RM, consultar historicos e emitir uma folha final para assinatura. O projeto nao substitui o ERP ARECO: ele prepara dados para importacao e registra a rastreabilidade operacional no Supabase.

## 2. Visao geral

- Interface web responsiva, priorizada para desktop.
- Aplicacao React renderizada com TanStack Start/Router.
- Persistencia e autenticacao no Supabase.
- Quatro estados principais: em_montagem, csv_gerado, rm_vinculada e finalizada.
- Estrutura orientada a devolucoes, itens por lote e volumes por item.
- Integracao operacional com ARECO por arquivo CSV manual.
- Sem backend HTTP proprio no repositorio; o frontend utiliza diretamente o cliente Supabase.
- Sem migrations, seeds, procedures ou banco versionado no diretorio supabase; existe somente o arquivo de configuracao local.

## 3. Tecnologias utilizadas

| Categoria | Tecnologia | Versao declarada |
|---|---|---|
| Linguagem | TypeScript | ^5.8.3 |
| Interface | React | ^19.2.0 |
| Router/SSR | @tanstack/react-router | 1.170.41 |
| Framework | @tanstack/react-start | 1.168.60 |
| Dados | @tanstack/react-query | ^5.101.1 |
| Backend como servico | Supabase JS | ^2.112.3 |
| Build | Vite | ^8.2.0 |
| UI/estilos | Tailwind CSS | ^4.2.1 |
| Componentes | Radix UI | varios pacotes |
| Formularios | React Hook Form + Zod | ^7.71.2 / ^3.24.2 |
| Graficos | Recharts | ^2.15.4 |
| Icones | Lucide React | ^0.575.0 |
| Datas | date-fns | ^4.1.0 |
| Testes | nenhum teste automatizado encontrado | — |

Referencias: package.json, vite.config.ts, src/router.tsx, src/start.ts, src/server.ts.

## 4. Arquitetura

```mermaid
flowchart LR
  U[Usuario autenticado] --> R[TanStack Router]
  R --> L[Layout e rotas]
  L --> H[React Hooks / TanStack Query]
  H --> C[Cliente Supabase]
  C --> SA[Supabase Auth]
  C --> DB[(Postgres via REST)]
  C --> CSV[Geracao local CSV ARECO]
  CSV --> ERP[ARECO - importacao manual]
```

Componentes principais:

- Provedor global: QueryClient, ThemeProvider e AuthProvider em src/routes/__root.tsx.
- Protecao de rotas autenticadas: src/components/layout/AuthGate.tsx.
- Layout: src/components/layout/AppLayout.tsx.
- Estado de devolucoes: src/lib/devolucoes-store.ts.
- Acesso Supabase: src/lib/supabase.ts.
- Mapeamento resiliente de nomes de colunas: src/lib/supabase-flex.ts.
- Dados de dominio e formatacao: src/lib/mock-data.ts.
- Dashboard: src/lib/dashboard.ts e src/components/dashboard/VisaoGeralDashboard.tsx.

## 5. Estrutura de diretorios

- src/routes/: rotas e composicao de telas.
- src/components/layout/: autenticacao visual, header, sidebar e navegacao mobile.
- src/components/dashboard/: indicadores e graficos.
- src/components/devolucoes/: tabelas e editor de volumes.
- src/components/ui-kit/: componentes estruturais reutilizaveis.
- src/components/ui/: biblioteca Radix/Tailwind.
- src/lib/: regras de dominio, Supabase, autenticacao, tema e utilitarios.
- src/integrations/supabase/: integracao alternativa/auxiliar do cliente.
- public/: favicons, logos e imagem de login.
- supabase/config.toml/: identificador do projeto Supabase.
- arquivos raiz: manifestos, lockfile, config do Vite, TypeScript, ESLint e documentacao.

## 6. Inventario completo de funcionalidades

Contagem utilizada neste documento: 34 funcionalidades ou subfluxos concretos identificados.

1. Login por e-mail e senha.
2. Restauracao de sessao persistida.
3. Logout manual.
4. Logout automatico por inatividade.
5. Aviso antes do logout por inatividade.
6. Modo claro/escuro.
7. Protecao de tela sem autenticacao.
8. Navegacao por sidebar recolhida ou expandida.
9. Navegacao mobile horizontal.
10. Atalho F2 para continuar devolucao ativa.
11. Atalho F4 para ir a Consulta de Codigo.
12. Dashboard por periodo.
13. Indicadores de status.
14. Indicador de tempo medio de finalizacao.
15. Top 5 materiais mais utilizados.
16. Graficos de status e distribuicao.
17. Lista das devolucoes recentes.
18. Inicio de devolucao com identificador DEV-AAAA-NNNNN.
19. Retomada de devolucao em aberto.
20. Consulta de material por codigo.
21. Consulta por descricao contendo todas as palavras.
22. Cadastro de item por lote.
23. Cadastro de volumes numerados.
24. Deteccao de material duplicado na devolucao.
25. Edicao completa de item.
26. Edicao inline exclusiva do lote.
27. Remocao individual de item.
28. Exclusao completa de devolucao nao finalizada.
29. Consolidacao de itens iguais no CSV.
30. Geracao e download de CSV ARECO.
31. Vinculo e correcao da RM.
32. Finalizacao somente apos RM vinculada.
33. Historico pessoal por material.
34. Consulta e impressao de relatorio final.

O status do projeto para cada tela esta detalhado nas secoes seguintes.

## 7. Regras de negocio

- Uma devolucao pode ser em_montagem, csv_gerado, rm_vinculada ou finalizada.
- Devolucoes finalizadas nao podem ser editadas nem excluidas.
- Devolucoes nao finalizadas podem ser excluidas somente pela interface.
- Item exige codigo existente no catalogo, lote e pelo menos um volume positivo.
- Quantidade total do item e a soma das quantidades dos volumes.
- Codigo e descricao sao obtidos da tabela public.materiais.
- Codigo e lote sao tratados como texto.
- Busca por descricao usa AND implicito: todas as palavras informadas devem ocorrer.
- Itens identicos podem ser separados por lote ou editados.
- CSV consolida itens pelo codigo somando suas quantidades totais.
- CSV usa separador ponto-e-virgula e exporta somente Codigo;Quantidade.
- O lote e os volumes nao sao enviados ao CSV.
- RM e obrigatoria para disponibilizar o relatorio final.
- Finalizacao bloqueia novas alteracoes.
- Historico de material mostra apenas devolucoes criadas pelo usuario autenticado.
- Timeout de inatividade padrao: 2 horas.
- Aviso de inatividade padrao: 5 minutos antes do encerramento.

## 8. Fluxos operacionais

### Fluxo principal

```mermaid
flowchart TD
  A[Login] --> B[Nova devolucao]
  B --> C[Iniciar e criar registro]
  C --> D[Consultar codigo no catalogo]
  D --> E[Informar lote e volumes]
  E --> F[Adicionar ou editar item]
  F --> G{Itens corretos?}
  G -->|Nao| D
  G -->|Sim| H[Gerar CSV ARECO]
  H --> I[Importar CSV no ARECO]
  I --> J[Informar RM]
  J --> K[Gerar previa do relatorio]
  K --> L[Confirmar finalizacao]
  L --> M[Devolucao finalizada]
```

### Exclusao de devolucao

- Disponivel na pagina Devolucoes para registros nao finalizados.
- Exige confirmacao.
- Remove volumes, itens e a devolucao nesta ordem, com verificacoes apos cada operacao.
- Finalizadas sao bloqueadas.

### Finalizacao

- Disponivel no relatorio somente quando a devolucao possui RM.
- Exige confirmacao explicita.
- Tenta RPC finalizar_devolucao.
- Se a RPC nao existir, usa atualizacao direta para status finalizada.
- Confirma novamente o status pelo banco.

## 9. Banco de dados e modelos

Entidades inferidas diretamente do codigo:

### usuarios

Campos flexiveis reconhecidos:
- id
- nome, nome_completo, username ou email
- email
- cargo, perfil ou role
- ativo

Referencias: src/lib/usuarios.ts, src/lib/auth.tsx.

### materiais

Campos reconhecidos:
- codigo/codigo_material/cod
- descricao/descricao_material/nome

Referencia: src/lib/materiais.ts.

### devolucoes

Campos principais/alias reconhecidos:
- id
- identificador/codigo/numero
- rm/numero_rm/rm_numero
- status
- criado_por/usuario_id/user_id/criado_por_id
- criado_em/created_at/data_criacao
- alterado_por/alterado_em/updated_at
- csv_gerado_em
- csv_gerado_por
- rm_vinculada_em
- rm_vinculada_por
- finalizado_em/finalizada_em
- finalizado_por/finalizada_por

Referencia: src/lib/devolucoes-store.ts e src/lib/supabase-flex.ts.

### itens_devolucao

Campos principais:
- id
- devolucao_id
- material_codigo/codigo/codigo_material
- descricao
- lote
- quantidade_total/quantidade/qtd
- alterado_em/updated_at

Relacionamento: devolucao 1:N itens.

### volumes_item

Campos principais:
- id
- item_id
- numero
- quantidade

Relacionamento: item 1:N volumes.

```mermaid
erDiagram
  USUARIOS ||--o{ DEVOLUCOES : cria
  DEVOLUCOES ||--o{ ITENS_DEVOLUCAO : contem
  ITENS_DEVOLUCAO ||--o{ VOLUMES_ITEM : divide
  MATERIAIS ||--o{ ITENS_DEVOLUCAO : identifica
```

Nao foram encontrados scripts de DDL, migrations, seeds, indexes, constraints, views, triggers ou procedures no repositorio. As estruturas reais precisam ser exportadas diretamente do projeto Supabase antes da integracao.

## 10. Telas e componentes visuais

### Rotas autenticadas

| Rota | Tela | Estado |
|---|---|---|
| /login | Login | Implementada |
| / | Visao geral | Implementada |
| /nova-devolucao | Nova/editar devolucao | Implementada |
| /devolucoes | Historico e filtros | Implementada |
| /consulta-codigo | Consulta de materiais | Implementada |
| /historico-material | Historico pessoal por material | Implementada |
| /relatorios | Previa, impressao e finalizacao | Implementada |
| /usuarios | Listagem de usuarios | Implementada somente leitura |
| /configuracoes | Preferencias ficticias | Nao persistida |
| /diagnostico | Diagnostico de conexao | Implementada |

Detalhes das telas:

- Login: e-mail, senha, mostrar/ocultar senha, entrar e mensagens de erro.
- Visao geral: periodo, datas personalizadas, cinco indicadores, grafico de status, top materiais e devolucoes recentes.
- Nova devolucao: iniciar/retomar, formulario de item, volumes, tabela, edicao, remocao, CSV e RM.
- Devolucoes: busca com debounce, usuario, status, periodo, paginacao e exclusao.
- Consulta de Codigo: codigo exato ou descricao por palavras, limpar, copiar codigo.
- Historico de Material: consulta exata, resumo e navegacao para cada devolucao.
- Relatorios: selecionar RM, gerar previa, imprimir, confirmar finalizacao.
- Usuarios: botoes Novo usuario e Editar existem visualmente, mas nao possuem implementacao funcional.
- Configuracoes: campos e switches usam valores default; nao persistem alteracoes.
- Diagnostico: leitura das tabelas, sessao atual e vinculo auth.users -> usuarios.

O layout usa sidebar fixa em desktop, navegacao mobile, header, tema claro/escuro e componentes Radix.

## 11. APIs e integracoes

Nao existe um servidor HTTP REST proprio no frontend. Supabase fornece:

- Supabase Auth: signInWithPassword, signOut, getSession, getUser e onAuthStateChange.
- PostgREST por supabase.from(...).select/insert/update/delete.
- RPC opcional: finalizar_devolucao.
- ARECO: integracao indireta por CSV local, sem API no codigo.

Operacoes relevantes:

| Operacao | Tabelas | Metodo Supabase |
|---|---|---|
| Criar devolucao | devolucoes | insert |
| Listar detalhes | devolucoes, itens_devolucao, volumes_item, usuarios, materiais | select |
| Filtrar/paginar | devolucoes, itens_devolucao, volumes_item | select/range/count |
| Adicionar item | itens_devolucao, volumes_item | insert |
| Atualizar item | itens_devolucao, volumes_item | update/delete/insert |
| Remover item | itens_devolucao, volumes_item | delete |
| Gerar estado CSV | devolucoes | update |
| Vincular RM | devolucoes | update |
| Finalizar | RPC ou devolucoes | rpc/update |
| Excluir devolucao | volumes_item, itens_devolucao, devolucoes | delete |

Exemplo de CSV:

```csv
Codigo;Quantidade
MAT-001;12
MAT-002;7
```

## 12. Autenticacao e permissoes

- Supabase Auth confirma e-mail e senha.
- Sessao persistida localmente com chave sistema-devolucoes-auth.
- AuthGate impede acesso ao conteudo autenticado sem sessao.
- Perfil complementar vem de public.usuarios pelo ID do auth user.
- O codigo nao implementa matriz formal de roles nem verifica cargo/perfil para autorizar acoes.
- Os usuarios sao supostamente protegidos por RLS no Supabase, mas policies nao foram encontradas no repositorio.
- A ausencia de role-based access control deve ser tratada como limitacao ou responsabilidade do backend.

## 13. Seguranca e auditoria

Controles encontrados:
- somente chave publicavel no frontend;
- sessao persistida e refresh automatico;
- logout por inatividade;
- bloqueio de edicao de devolucao finalizada;
- verificacao pos-exclusao;
- confirmacao para operacoes destrutivas;
- metadados de criacao, alteracao, CSV, RM e finalizacao reconhecidos por aliases.
- Lovable error reporting para erros especificos.

Riscos/limitacoes:
- a chave publicavel real estava em um arquivo .env local e deve ser tratada como credencial sensivel no pacote;
- policies RLS nao estao no repositorio;
- nao existe trilha completa de auditoria versionada em migrations;
- nao ha CSRF proprio, pois Supabase usa seu modelo de autenticacao;
- o historico de navegador contem emails e IDs conforme a sessao.

## 14. Dependencias

Dependencias externas obrigatorias:
- Supabase hospedado.
- Tabelas public.usuarios, public.materiais, public.devolucoes, public.itens_devolucao e public.volumes_item.
- Supabase Auth configurado.
- Variaveis VITE_APP_SUPABASE_URL e VITE_APP_SUPABASE_PUBLISHABLE_KEY.
- RLS/policies compativeis com as operacoes.

Dependencias opcionais:
- RPC finalizar_devolucao; ha fallback de atualizacao direta.
- ARECO para importacao manual do CSV.
- Internet para Google Fonts no head.

## 15. Instalacao e configuracao

```sh
npm install
cp .env.example .env
npm run dev
```

O arquivo .env de exemplo deve conter:

```env
VITE_APP_SUPABASE_URL=https://example-project.supabase.co
VITE_APP_SUPABASE_PUBLISHABLE_KEY=publishable-key-placeholder
VITE_INACTIVITY_TIMEOUT_MS=7200000
VITE_WARNING_TIME_MS=300000
```

Comandos:

- npm run dev
- npm run build
- npm run preview
- npm run lint
- npm run format

## 16. Testes existentes

Nao foram encontrados arquivos *.test.ts, *.test.tsx, *.spec.ts ou *.spec.tsx no projeto. A aplicacao possui verificacoes manualmente implementadas no diagnostico, mas nao uma suite automatizada.

## 17. Componentes reutilizaveis

Altamente reutilizaveis:
- Panel e Field.
- StatusBadge.
- Button e componentes UI Radix.
- AppLayout, Header, Sidebar e MobileNav.
- ItensDevolucaoTable.
- VolumesEditor.
- AuthGate.
- ThemeProvider.
- AuthProvider.
- Supabase flex mapper.
- formatadores de data e totais.
- CSV exporter.

## 18. Estrategia sugerida de integracao

Ordem sugerida:

1. Exportar esquema real do Supabase e mapear RLS.
2. Adaptar o dominio Devolucao/Item/Volume ao modelo do destino.
3. Integrar autenticacao e perfis.
4. Migrar consulta de materiais.
5. Migrar criacao, edicao e volumes.
6. Migrar estados e finalizacao.
7. Migrar CSV ARECO.
8. Migrar filtros, paginacao e historico.
9. Migrar dashboard e relatorios.
10. Integrar auditoria e test automation.

Complexidade:
- baixa: dashboard, consulta de codigo, tema, tabela e componentes UI;
- media: devolucoes, filtros, materiais, CSV, relatorios e historico;
- alta: autenticacao/permissoes, RLS, finalizacao transacional, exclusao completa e migracao de schema.

## 19. Riscos e conflitos

- Destino pode usar nomes ou tipos diferentes no esquema.
- Nomes de campos sao flexibilizados, mas isso nao substitui um contrato formal.
- Exclusao manual em tres tabelas pode perder integridade sem transacao ou cascade.
- A RPC de finalizacao pode nao existir no destino.
- O CSV possui modelo ARECO proprietario.
- A RLS pode impedir a leitura ou exclusao.
- O sistema nao possui matriz de papeis, apesar da tela Usuarios.
- Configuracoes de interface nao sao persistidas.
- Sem migrations nao e seguro presumir a estrutura real.
- Nao ha testes automatizados para confirmar regressao.

## 20. Limitacoes e problemas conhecidos

- Usuarios e Configuracoes sao parcialmente implementados.
- Usuario nao pode criar ou editar usuarios pela tela.
- Configuracoes nao persistem.
- Existencia real de migrations, RLS, triggers e procedures nao pode ser confirmada.
- Integração ARECO limitada a CSV; nao existe API/outbound oficial.
- Capturas de tela nao estavam disponiveis no repositorio.
- Dados reais nao podem ser importados sem exportacao segura do banco.
- Nao foi executado Supabase contra ambiente real nesta analise.

## 21. Referencias aos arquivos

- src/routes/__root.tsx
- src/routes/index.tsx
- src/routes/login.tsx
- src/routes/nova-devolucao.tsx
- src/routes/devolucoes.tsx
- src/routes/consulta-codigo.tsx
- src/routes/historico-material.tsx
- src/routes/relatorios.tsx
- src/routes/usuarios.tsx
- src/routes/configuracoes.tsx
- src/routes/diagnostico.tsx
- src/lib/auth.tsx
- src/lib/devolucoes-store.ts
- src/lib/supabase.ts
- src/lib/supabase-flex.ts
- src/lib/dashboard.ts
- src/lib/materiais.ts
- src/lib/historico-material.ts
- src/lib/csv.ts
- src/lib/mock-data.ts
- src/lib/usuarios.ts
- src/components/devolucoes/VolumesEditor.tsx
- src/components/devolucoes/ItensDevolucaoTable.tsx
- src/components/layout/Sidebar.tsx
- src/components/layout/Header.tsx
- src/components/layout/AuthGate.tsx
- src/styles.css
- package.json
- supabase/config.toml

## 22. Checklist de funcionalidades para comparacao

- [ ] Login e sessao
- [ ] Logout manual e por inatividade
- [ ] Perfis e permissoes
- [ ] Dashboard por periodo
- [ ] Graficos e indicadores
- [ ] Criacao de devolucao
- [ ] Consulta de materiais
- [ ] Cadastro por lote
- [ ] Volumes
- [ ] Edicao de itens
- [ ] Remocao de itens
- [ ] Exclusao de devolucao
- [ ] CSV ARECO
- [ ] Vinculo de RM
- [ ] Finalizacao
- [ ] Historico de material
- [ ] Relatorio impresso
- [ ] Busca e filtros
- [ ] Paginacao
- [ ] Usuarios
- [ ] Configuracoes
- [ ] Tema claro/escuro
- [ ] Navegacao desktop/mobile
- [ ] RLS e auditoria
