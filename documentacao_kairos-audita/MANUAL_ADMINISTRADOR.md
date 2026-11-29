# Manual do Administrador — Auditoria Trabalhista

**Plataforma de Auditoria de Jornadas e Compliance Trabalhista (Auditoria Trabalhista)**  
**Versão:** v001  

---

## 1. Gestão do Painel Master

O **Painel Master** permite ao administrador gerenciar:
1. **Perfis de Acesso Granulares (RBAC v2.5)**: Criação, edição, clonagem (`perfis_clonar`) e inativação de perfis com atribuição granulada de 76 permissões individuais divididas em 12 categorias operacionais (inventário em `docs/MATRIZ_PERMISSOES.md`).
2. **Usuários da Plataforma**: Cadastro, bloqueio, ativação, alteração de perfil e redefinição de senhas com hashing SHA-256 + Salt.
3. **Logs de Operação, Segurança e Auditoria**: Registro completo e imutável de alterações de perfil, atribuição de permissões, logins, exportações e acessos.
4. **Parâmetros de Conexão Kairos API**: Configuração de chaves API REST e CNPJ de integração.

---

## 2. Permissões Associadas a Relatórios PDF

Para que um usuário possa emitir relatórios PDF, seu perfil de acesso deve possuir as seguintes permissões ativas:
* `relatorios_visualizar`: Acesso à aba de Relatórios Exportáveis.
* `relatorios_gerar_pdf`: Autorização para emissão e download de relatórios em formato PDF.
* `auditoria_exportar`: Autorização para exportação na tela de Auditoria de Jornadas.

---

## 2.1 Permissão do Módulo de Evidências

Para que um usuário use o **Módulo de Evidências**, seu perfil deve possuir:
* `evidencias_visualizar` ("Acessar Módulo de Evidências"): menu, aba e rotas `/api/evidencias/*` do módulo.
* `auditoria_visualizar`: necessária para carregar a lista de ocorrências usada no confronto.

Como configurar: **Painel Master → Perfis & Permissões → editar o perfil → categoria "Módulo de Evidências"**. A seleção é gravada no perfil; desmarcar impede imediatamente o acesso às rotas e remove o menu do usuário no próximo *heartbeat* da sessão (ou novo login). Perfis que já acessavam o módulo receberam a permissão uma única vez por migração aditiva; a escolha do administrador depois disso é respeitada. Detalhes em `MANUAL_EVIDENCIAS.md`.

---

## 2.2 Acesso Total (Administração) e as caixas de permissão

O perfil **Administrador** vem com a permissão *Acesso Total (Administração)*, que libera todos os módulos. Para retirar um módulo desse perfil (por exemplo, **Configurações do Sistema** / menu *Configurações Kairos*):
1. Painel Master → Perfis & Permissões → editar o perfil. Ao abrir, **todas as caixas aparecem marcadas** (é o acesso efetivo).
2. Desmarque o módulo (ou use *Desmarcar Categoria*). O *Acesso Total* é **desmarcado automaticamente** e passa a valer somente o que está marcado.
3. Salve. O menu do usuário se atualiza no próximo *heartbeat* da sessão (ou no próximo login) e as rotas do módulo passam a responder `403` imediatamente.

Observações: perfis já gravados com *Acesso Total* só mudam quando editados e salvos; sem o *Acesso Total*, o perfil também deixa de ter as funções que exigem especificamente essa permissão (ex.: ações administrativas restritas). O menu *Configurações Kairos* aparece enquanto o perfil tiver ao menos uma destas permissões: Visualizar Configurações, Empresa Conectada, Executar Sincronização ou Configurar REST API.

---

## 3. Logs de Auditoria de Exportação

Todas as ações de geração de PDF são registradas no arquivo de logs de operações (`op_logs.txt` / `logs.json`) e visíveis no menu **Logs de Operação**:
* **Tipo**: `Exportação de Relatório PDF`
* **Módulo**: `Relatórios` / `Auditoria`
* **Campos Armazenados**: Usuário emissor, tipo de relatório, período, total de registros exportados, data/hora.

---

## 4. Parâmetros de Auditoria (Escala de Folga)

Em **Configurações → Parâmetros de Auditoria** o administrador escolhe a **escala de folga adotada**: **6x1** (padrão) ou **5x2**.
* Apenas **Master** e **Administrador** podem alterar; o parâmetro vale para todas as empresas da base e valores fora das duas escalas são recusados pelo servidor.
* Ao salvar (com confirmação), todas as ocorrências são **recalculadas** com as marcações já coletadas; se o recálculo falhar, nada é alterado.
* O nome do desvio de trabalho sem folga passa a ser **"Escala de Folga 6x1"** ou **"Escala de Folga 5x2"** em toda a aplicação.
* A alteração é registrada no log de atividades (escala anterior e nova, e quantidade de ocorrências antes e depois).

---

## 5. Governança LGPD e Rastreabilidade da Auditoria de Domingos

1. **Adequação Integral à LGPD**:
   - A plataforma opera em total conformidade com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018).
   - Suítes de testes, documentação e logs padrão utilizam estritamente dados sintéticos e anônimos.
2. **Rastreabilidade Técnica da Auditoria (`DOMINGOS_SEGUIDOS`)**:
   - Quando o motor identifica marcações de ponto físicas sobrepostas a eventos administrativos (Cenário B), o sistema gera um log de auditoria com nível `INFO` registrando:
     - Data analisada;
     - Lançamento administrativo presente (Folga/DSR/Feriado);
     - Presença de batida física de ponto que prevaleceu sobre a informação administrativa.
   - O administrador pode consultar esses logs na aba de **Logs de Operação** para verificação de inconformidades operacionais de escala.

---

## 6. Procedimentos de Recuperação de Senha e Auto-Recuperação de Acesso Master

1. **Auto-Recuperação da Conta Master (`Auto-Healing`)**:
   - A conta Master do sistema (`tecnicodimepdf@gmail.com`) possui proteção automática contínua. Caso o acesso seja bloqueado por tentativas incorretas ou dados corrompidos, a reinicialização do servidor restabelecerá o status `ATIVO`, o perfil `Master` e as 3 perguntas de segurança padrão.
2. **Atribuição Automática de Perguntas de Segurança para Novos Usuários**:
   - Usuários cadastrados no Painel Administrativo sem preenchimento prévio das perguntas de segurança recebem automaticamente perguntas de verificação corporativa baseadas no e-mail, empresa e CNPJ no primeiro uso da funcionalidade "Esqueci minha senha".
3. **Bloqueios Temporários por Tentativas Incorretas**:
   - Excesso de 5 tentativas de login com senha incorreta gera bloqueio temporário de 15 minutos.
   - Excesso de 3 tentativas com respostas incorretas na recuperação gera bloqueio de 15 minutos.
   - Os bloqueios são registrados em tempo real na aba de **Logs de Operação e Segurança**.

