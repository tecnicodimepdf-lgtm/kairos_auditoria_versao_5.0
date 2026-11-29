# Matriz de Permissões — Auditoria Trabalhista

Inventário das **76 permissões granulares** em **12 categorias** disponíveis no Gerenciamento de Perfis e Permissões (Painel Master). Gerado a partir do catálogo `PERMISSOES_DISPONIVEIS` (`src/components/AdminPanel.tsx`) e dos perfis padrão criados por `server/db.ts`.

## Como ler

- Cada permissão é um `id` guardado no array `permissoes` do perfil (`data/db.json`). O servidor valida com `hasPermission(user, id)`; o front-end esconde menus e abas com a mesma permissão.
- **Master** e **Administrador** possuem `admin_acesso_total` e acessam tudo; por isso não aparecem marcados item a item.
- As colunas Supervisor, Consulta e Operacional mostram o que cada **perfil padrão de um banco novo** concede. Bancos já em uso mantêm os perfis como foram configurados; perfis personalizados podem diferir.
- ✔ = concedida pelo perfil padrão.
- **Acesso Total e as caixas:** em um perfil com *Acesso Total (Administração)* marcado, todas as permissões ficam liberadas. Na tela de perfis, ao abrir esse perfil todas as caixas aparecem marcadas e, ao desmarcar qualquer permissão (ou categoria), o *Acesso Total* é removido automaticamente e passa a valer somente o que está marcado.

## Módulo de Evidências

A permissão `evidencias_visualizar` ("Acessar Módulo de Evidências") controla o menu, a aba e **todas** as rotas `/api/evidencias/*`. Para carregar as ocorrências do confronto o módulo usa `/api/ocorrencias`, que exige `auditoria_visualizar`; um perfil que deva usar o módulo por completo precisa das duas. Veja o [Manual do Módulo de Evidências](../MANUAL_EVIDENCIAS.md).

## Permissões por categoria

### Acesso Geral & Autenticação

| ID | Permissão | Descrição | Supervisor | Consulta | Operacional |
|---|---|---|:-:|:-:|:-:|
| `admin_acesso_total` | Acesso Total (Administração) | Concede todos os privilégios operacionais e administrativos no sistema. Só permanece marcado com todas as permissões marcadas: ao desmarcar qualquer outra, é desmarcado automaticamente. |  |  |  |
| `login_acesso` | Acesso ao Sistema | Permite realizar login e acessar a plataforma. | ✔ | ✔ | ✔ |
| `login_recuperacao` | Recuperação de Senha | Permite utilizar o fluxo de recuperação de senha por perguntas. | ✔ | ✔ | ✔ |
| `login_alteracao_senha` | Alteração de Senha | Permite alterar a própria senha no perfil. | ✔ | ✔ | ✔ |

### Dashboard Executivo

| ID | Permissão | Descrição | Supervisor | Consulta | Operacional |
|---|---|---|:-:|:-:|:-:|
| `dashboard_executivo_visualizar` | Visualizar Dashboard Executivo | Permite visualizar o Dashboard Executivo e seus gráficos. | ✔ | ✔ | ✔ |
| `dashboard_executivo_filtros` | Utilizar Filtros no Executivo | Permite aplicar filtros dinâmicos no Dashboard Executivo. | ✔ | ✔ |  |
| `dashboard_executivo_expandir_graficos` | Expandir Gráficos | Permite abrir gráficos em modo expandido / detalhado. | ✔ | ✔ |  |
| `dashboard_executivo_exportar` | Exportar Informações | Permite exportar dados do Dashboard Executivo. | ✔ |  |  |
| `dashboard_executivo_atalhos` | Navegar pelos Atalhos | Permite utilizar os atalhos rápidos do Dashboard. | ✔ | ✔ | ✔ |

### Dashboard RH / CLT

| ID | Permissão | Descrição | Supervisor | Consulta | Operacional |
|---|---|---|:-:|:-:|:-:|
| `dashboard_rh_visualizar` | Visualizar Dashboard RH / CLT | Permite visualizar o Dashboard de indicadores de RH. | ✔ | ✔ |  |
| `dashboard_rh_filtros` | Aplicar Filtros no RH | Permite filtrar dados de passivo trabalhista e horas extras. | ✔ | ✔ |  |
| `dashboard_rh_relatorios` | Acessar Relatórios do RH | Permite navegar diretamente aos relatórios analíticos de RH. | ✔ |  |  |
| `dashboard_rh_navegar` | Navegar entre Módulos | Permite alternar entre visualizações do Dashboard RH. | ✔ | ✔ |  |

### BI / Analítico (Dashboard Gerencial)

| ID | Permissão | Descrição | Supervisor | Consulta | Operacional |
|---|---|---|:-:|:-:|:-:|
| `dashboard_gerencial_visualizar` | Visualizar Dashboard Gerencial | Permite visualizar gráficos e KPIs de BI Gerencial. | ✔ | ✔ |  |
| `dashboard_gerencial_filtros` | Aplicar Filtros no BI | Permite filtrar métricas por departamento, período e empresa. | ✔ | ✔ |  |
| `dashboard_gerencial_exportar` | Exportar Dados do BI | Permite exportar os relatórios e métricas de BI. | ✔ |  |  |

### Auditoria de Jornadas

| ID | Permissão | Descrição | Supervisor | Consulta | Operacional |
|---|---|---|:-:|:-:|:-:|
| `auditoria_visualizar` | Visualizar Auditoria | Visualização da lista de cartões de ponto e não conformidades. | ✔ | ✔ | ✔ |
| `auditoria_filtrar` | Filtrar e Classificar | Permite aplicar filtros por período, setor, turno ou alerta. | ✔ | ✔ |  |
| `auditoria_executar` | Executar Motor de Auditoria | Permite disparar motor de cálculo CLT e recalcular jornadas. | ✔ |  | ✔ |
| `auditoria_exportar_csv` | Exportar Resultados em CSV | Permite exportar dados brutos da auditoria em CSV. | ✔ |  |  |
| `auditoria_gerar_pdf` | Gerar Relatório em PDF | Permite emitir espelho e consolidado de auditoria em PDF. | ✔ |  |  |
| `auditoria_imprimir` | Imprimir Tela | Permite enviar tela de auditoria para impressão. | ✔ | ✔ |  |
| `auditoria_agrupar_departamento` | Agrupar por Departamento | Permite agrupar os relatórios de auditoria por departamento. | ✔ | ✔ |  |
| `auditoria_detalhes` | Visualizar Detalhes do Ponto | Permite abrir os marcadores individuais do cartão de ponto. | ✔ | ✔ |  |

### Funcionários

| ID | Permissão | Descrição | Supervisor | Consulta | Operacional |
|---|---|---|:-:|:-:|:-:|
| `funcionarios_visualizar` | Visualizar Funcionários | Acesso de leitura à base de colaboradores. | ✔ | ✔ | ✔ |
| `funcionarios_consultar` | Consultar Funcionários | Permite pesquisar e consultar fichas cadastrais. | ✔ | ✔ | ✔ |
| `funcionarios_ativos` | Visualizar Colaboradores Ativos | Permite filtrar e visualizar funcionários em atividade. | ✔ | ✔ | ✔ |
| `funcionarios_desligados` | Visualizar Colaboradores Desligados | Permite visualizar histórico de funcionários desligados. | ✔ |  |  |
| `funcionarios_exportar` | Exportar Lista de Funcionários | Permite exportar cadastros de funcionários. | ✔ |  |  |
| `funcionarios_historico` | Visualizar Histórico do Colaborador | Permite visualizar movimentações e alterações de cadastro. | ✔ | ✔ |  |
| `funcionarios_pesquisa` | Pesquisar Funcionários | Permite utilizar o campo de busca rápida de funcionários. | ✔ | ✔ | ✔ |

### Configurações do Sistema

| ID | Permissão | Descrição | Supervisor | Consulta | Operacional |
|---|---|---|:-:|:-:|:-:|
| `configuracao_visualizar` | Visualizar Configurações | Leitura das configurações de integração. | ✔ | ✔ | ✔ |
| `configuracao_empresa` | Visualizar Empresa Conectada | Permite consultar a empresa e CNPJ parametrizados. | ✔ | ✔ | ✔ |
| `configuracao_sincronizar` | Executar Sincronização | Permite iniciar a sincronização em lote com a API externa. | ✔ |  | ✔ |
| `configuracao_rest_api` | Configurar REST API (API Key e Host) | Permite alterar a URL da API e chaves de acesso. |  |  |  |
| `configuracao_logs` | Visualizar Logs de Sincronização | Permite consultar o histórico de sincronizações de lote. | ✔ |  | ✔ |
| `configuracao_atualizar` | Atualização de Dados do Sistema | Permite atualizar tabelas mestre de horário e parâmetros. |  |  |  |
| `configuracao_multiempresa` | Gerenciar Empresas da Integração REST (Multiempresa) | Permite cadastrar, editar, excluir e alternar empresas conectadas da integração REST. |  |  |  |

### Relatórios Exportáveis

| ID | Permissão | Descrição | Supervisor | Consulta | Operacional |
|---|---|---|:-:|:-:|:-:|
| `relatorios_visualizar` | Visualizar Módulo Relatórios | Acesso ao painel principal de relatórios. | ✔ | ✔ |  |
| `relatorios_auditoria_pessoa` | Auditoria Consolidada por Pessoa | Permite emitir o relatório individualizado por trabalhador. | ✔ | ✔ |  |
| `relatorios_auditoria_departamento` | Auditoria Consolidada por Depto | Permite emitir relatório agrupado por setor. | ✔ | ✔ |  |
| `relatorios_auditoria_geral` | Auditoria Geral Trabalhista | Permite emitir relatório sintético de toda a empresa. | ✔ | ✔ |  |
| `relatorios_resumo_executivo` | Resumo Executivo | Permite emitir a síntese gerencial de conformidade CLT. | ✔ | ✔ |  |
| `relatorios_ocorrencias` | Ocorrências e Divergências CLT | Permite emitir relatório de erros de marcação e faltas. | ✔ | ✔ |  |
| `relatorios_gerar_pdf` | Gerar PDF | Permite exportar qualquer relatório em formato PDF. | ✔ |  |  |
| `relatorios_gerar_csv` | Gerar CSV | Permite exportar relatórios em planilha CSV. | ✔ |  |  |
| `relatorios_exportar_dados` | Exportar Dados Brutos | Permite baixar dados brutos dos relatórios. | ✔ |  |  |

### Módulo de Evidências

| ID | Permissão | Descrição | Supervisor | Consulta | Operacional |
|---|---|---|:-:|:-:|:-:|
| `evidencias_visualizar` | Acessar Módulo de Evidências | Permite abrir o Módulo de Evidências, enviar o espelho de ponto em PDF, processar a conferência e baixar o PDF evidenciado. Para carregar as ocorrências do confronto, o perfil também precisa de Visualizar Auditoria. | ✔ | ✔ | ✔ |

### Painel Master

| ID | Permissão | Descrição | Supervisor | Consulta | Operacional |
|---|---|---|:-:|:-:|:-:|
| `painel_master_acesso` | Acessar Painel Master | Permite abrir a interface do Painel Master. |  |  |  |
| `painel_master_usuarios` | Gestão de Usuários | Acesso à aba de gerenciamento de usuários. |  |  |  |
| `painel_master_perfis` | Gestão de Perfis | Acesso à aba de perfis de permissão. |  |  |  |
| `painel_master_permissoes` | Matriz de Permissões | Permite alterar a matriz global de permissões. |  |  |  |
| `painel_master_backup` | Exportar Backup | Permite realizar o download do banco de dados completo. |  |  |  |
| `painel_master_restauracao` | Restaurar Backup | Permite restaurar backups do banco de dados. |  |  |  |
| `painel_master_logs` | Visualizar Logs Técnicos | Acesso ao log detalhado de auditoria de operações. |  |  |  |
| `painel_master_stats` | Estatísticas e Métricas de Uso | Permite visualizar estatísticas de acessos e volumetria. |  |  |  |
| `painel_master_configuracoes` | Alterar Configurações Avançadas | Permite configurar parâmetros globais do sistema. |  |  |  |
| `painel_master_administracao` | Administração do Sistema | Acesso a ferramentas avançadas de administração. |  |  |  |
| `painel_master_auditoria` | Auditoria de Acessos | Consultar tentativas e ips de acesso. |  |  |  |
| `painel_master_banco_dados` | Banco de Dados / Limpeza | Acesso a funções de manutenção e limpeza de base. |  |  |  |
| `painel_master_empresa` | Gestão de Empresa Conectada | Permite alterar a empresa mestre e parâmetro de CNPJ. |  |  |  |
| `painel_master_seguranca` | Configurações de Segurança | Configuração de bloqueios, expiração e parâmetros. |  |  |  |
| `painel_master_break_glass` | Modo de Emergência (Break Glass) | Permite ativar o modo de emergência isolado. |  |  |  |

### Administração de Usuários & Perfis

| ID | Permissão | Descrição | Supervisor | Consulta | Operacional |
|---|---|---|:-:|:-:|:-:|
| `usuarios_criar` | Criar Usuários | Permite cadastrar novos usuários no sistema. |  |  |  |
| `usuarios_editar` | Editar Usuários | Permite editar dados e permissões de usuários. |  |  |  |
| `usuarios_excluir` | Excluir Usuários | Permite remover usuários cadastrados. |  |  |  |
| `usuarios_bloquear` | Bloquear Usuários | Permite suspender ou desbloquear acessos. |  |  |  |
| `usuarios_ativar` | Ativar Usuários | Permite reativar usuários inativos. |  |  |  |
| `usuarios_reset_senha` | Resetar Senha | Permite redefinir a senha de qualquer usuário. |  |  |  |
| `usuarios_alterar_perfil` | Alterar Perfil do Usuário | Permite alterar o perfil de acesso associado ao usuário. |  |  |  |
| `perfis_criar` | Criar Perfil | Criação de perfis de acesso personalizados. |  |  |  |
| `perfis_editar` | Editar Perfil | Edição de permissões e escopos de perfis criados. |  |  |  |
| `perfis_excluir` | Excluir Perfil | Exclusão de perfis sem usuários vinculados. |  |  |  |
| `perfis_clonar` | Clonar Perfil | Permite duplicar um perfil existente como modelo. |  |  |  |

### Logs do Sistema

| ID | Permissão | Descrição | Supervisor | Consulta | Operacional |
|---|---|---|:-:|:-:|:-:|
| `logs_visualizar` | Visualizar Logs | Leitura do histórico de operações e alterações por usuário. |  |  |  |
| `logs_exportar` | Exportar Logs | Permite exportar o histórico de auditoria e logs do sistema. |  |  |  |

## Permissões internas fora do catálogo da tela

`configuracao_editar` e `funcionarios_gerar_relatorios` existem na lista do servidor (`ALL_PERMISSIONS_IDS`) e são verificadas em algumas rotas, mas **não** aparecem no Gerenciamento de Perfis; hoje só chegam a perfis com acesso total ou criados com elas explicitamente.

## Manutenção

Ao criar uma permissão nova: (1) incluir em `PERMISSOES_DISPONIVEIS` (AdminPanel.tsx); (2) incluir em `ALL_PERMISSIONS_IDS` (server.ts); (3) aplicar `hasPermission` nas rotas e `requiredPerms`/`hasTabPermission` no front-end; (4) decidir se perfis existentes precisam de migração aditiva (ver `migrarPermissaoEvidencias` em `server/db.ts`) e (5) registrar no CHANGELOG.
