# Manual do Módulo de Evidências — Auditoria Trabalhista

O **Módulo de Evidências** confronta as ocorrências auditadas pelo sistema com o **PDF original do espelho de ponto** emitido pelo Dimep Kairos e devolve uma **cópia do PDF com cada ocorrência marcada em cores**, legenda em todas as páginas e um relatório de rastreabilidade. O arquivo original nunca é alterado.

---

## 1. Quem pode usar (permissões)

| Necessidade | Permissão |
| :--- | :--- |
| Ver o menu, abrir a aba e usar as rotas do módulo | `evidencias_visualizar` ("Acessar Módulo de Evidências") |
| Carregar a lista de ocorrências usada no confronto | `auditoria_visualizar` (rota `/api/ocorrencias`) |

- Perfis com acesso total (Master e Administrador) usam o módulo sem configuração adicional.
- Para conceder ou retirar o acesso: **Painel Master → Perfis & Permissões → editar o perfil → categoria "Módulo de Evidências"**. A escolha é gravada no próprio perfil (`permissoes`).
- **Bloqueio das rotas**: imediato. **Menu do usuário já logado**: atualizado pelo *heartbeat* da sessão (alguns minutos) ou no próximo login.
- Os perfis que já acessavam o módulo antes da criação da permissão (que possuíam `auditoria_visualizar`) receberam a permissão uma única vez por uma migração aditiva; o que o administrador desmarcar depois é respeitado. Perfis padrão de bancos novos já nascem com ela.

---

## 2. Passo a passo de uso

1. **Atualize a auditoria**: sincronize os dados do Kairos (Configurações) para que as ocorrências estejam atualizadas.
2. **Abra o menu "Módulo de Evidências"**.
3. **Envie o PDF do espelho de ponto** emitido pelo Kairos (somente `.pdf`, até **150 MB**). O espelho esperado é o do Kairos (paisagem, uma página por funcionário).
4. Clique em **"Iniciar Evidenciação"** e acompanhe o progresso.
5. Ao final, confira os indicadores e a lista de itens e use **"Baixar Relatório Evidenciado (PDF)"**. O relatório de rastreabilidade (JSON) também fica disponível para download.

---

## 3. Cores e legenda

Cada tipo de desvio recebe uma cor translúcida sobre a linha do dia:

| Cor | Desvio |
| :--- | :--- |
| Verde | Interjornada insuficiente (< 11h) |
| Amarelo | Intervalo intrajornada insuficiente |
| Roxo | Dois domingos seguidos trabalhados |
| Rosa | Domingo excessivo (> 6h) |
| Verde-claro | Jornada excessiva (> 10h) |
| Laranja | Marcação ímpar / inconsistente |
| Azul | Escala de Folga (nome conforme o parâmetro: **Escala de Folga 6x1** ou **5x2**) |
| Cinza | Outras ocorrências auditadas |

A legenda é gravada em **todas as páginas** (faixa compacta na margem livre, respeitando a rotação da página) e há uma **página final** com a legenda detalhada, o resumo do processamento e os pontos de atenção.

---

## 4. Como o confronto funciona

1. O texto e as coordenadas do PDF são lidos página a página (`pdf-parse`).
2. Cada página é associada a um funcionário por **PIS**, **matrícula** ou **nome** (o PIS só é comparado quando tem 8 ou mais dígitos, evitando falsos positivos com matrículas curtas).
3. Em cada página, a **data** da ocorrência localiza a linha correta.
4. A marcação colorida é desenhada sobre a linha (`pdf-lib`).
5. Casos duvidosos **não são adivinhados**: dois candidatos idênticos (por exemplo, homônimos na mesma data) ficam como `NECESSITA_REVISAO`. Se a matrícula da auditoria difere da matrícula impressa na página, a página é descartada para aquele funcionário.

### Resultado por item

| Status | Significado |
| :--- | :--- |
| `LOCALIZADA` | Linha encontrada e marcada |
| `NAO_LOCALIZADA` | Não foi possível localizar (veja a categoria abaixo) |
| `NECESSITA_REVISAO` | Ambiguidade que exige conferência manual |

Categorias: `LOCALIZADA`, `FUNCIONARIO_AUSENTE_NO_DOCUMENTO`, `DATA_FORA_DO_PERIODO`, `AMBIGUIDADE`.

---

## 5. Indicadores de cobertura

O relatório (`estatisticas.indicadores`) separa o que é **falha de leitura** do que está **fora do escopo do documento**, para que a taxa de localização seja significativa:

- ocorrências fora do escopo (funcionário ausente no PDF + data fora do período);
- ocorrências elegíveis e **taxa de localização sobre as elegíveis**, além da taxa geral;
- período coberto pelo documento, funcionários distintos, primeira e última página;
- lista de funcionários ausentes e **alertas** em texto (também impressos na página final).

Exemplo de leitura: um espelho de 402 páginas que termina em ordem alfabética antes do fim da lista indica que o PDF está **incompleto** — reemita o espelho completo e até a data da auditoria.

---

## 6. API do módulo

Todas as rotas exigem sessão válida e a permissão `evidencias_visualizar` (cabeçalho `x-session-token` ou, nos links de download, `?token=`). Sem sessão ou sem permissão a resposta é `403`.

| Método | Rota | Descrição |
| :--- | :--- | :--- |
| `POST` | `/api/evidencias/upload` | Envia o PDF (campo `arquivoPdf`, até 150 MB, somente `.pdf`). Retorna `fileId`. |
| `POST` | `/api/evidencias/processar` | Inicia o confronto (`fileId`; opcionalmente `ocorrencias`). Retorna o `jobId`. |
| `GET` | `/api/evidencias/status/:jobId` | Progresso e resultado do processamento. |
| `GET` | `/api/evidencias/download/:jobId` | Baixa o PDF evidenciado. |
| `GET` | `/api/evidencias/relatorio/:jobId` | Relatório de rastreabilidade em JSON. |

---

## 7. Armazenamento e boas práticas

- Pastas: `data/evidencias/uploads` (originais), `data/evidencias/output` (PDFs evidenciados) e `data/evidencias/logs` (relatórios JSON).
- **Não há rotina automática de limpeza**: defina uma política de retenção e exclusão desses arquivos (eles contêm dados pessoais — LGPD) e restrinja o acesso à pasta `data/`.
- O identificador do processamento (`jobId`) permite baixar o resultado por qualquer usuário com a permissão do módulo; trate-o como informação restrita.
- Emita o espelho **completo** (todos os funcionários) e cobrindo o período auditado para obter a maior taxa de localização.

---

## 8. Testes automatizados

- `tests/modulo_evidencias.test.ts`: confronto, marcação e preservação do original.
- `tests/evidencias_permissao.test.ts`: catálogo, migração, perfis padrão e proteção das rotas.
- Execução: `node node_modules/tsx/dist/cli.mjs tests/evidencias_permissao.test.ts`
