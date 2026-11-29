/**
 * SUÍTE DE TESTES: PERMISSÃO DO MÓDULO DE EVIDÊNCIAS (`evidencias_visualizar`)
 *
 * Roda sem servidor, em um diretório temporário isolado (o banco resolve data/ a partir do cwd).
 *  1. Catálogo da tela (AdminPanel) e lista do servidor (server.ts) contêm a permissão.
 *  2. Migração única e aditiva: perfis que já acessavam Evidências (via auditoria_visualizar) recebem a
 *     permissão; nada é removido; Master/acesso total e perfis sem Auditoria não mudam.
 *  3. A migração não é refeita: o que o administrador desmarcar depois é respeitado.
 *  4. Banco novo: perfis padrão que já acessavam o módulo continuam acessando.
 *  5. Controle no servidor: o guarda de rota usa a mesma permissão.
 *
 * Execução: node node_modules/tsx/dist/cli.mjs tests/evidencias_permissao.test.ts
 */

import fs from 'fs';
import os from 'os';
import path from 'path';

const PERM = 'evidencias_visualizar';
const MIGRACAO_ID = 'permissao_evidencias_visualizar_v1';
const RAIZ = process.cwd();

export async function runEvidenciasPermissaoTests(): Promise<boolean> {
  console.log('====================================================');
  console.log('   SUÍTE: PERMISSÃO DO MÓDULO DE EVIDÊNCIAS');
  console.log('====================================================\n');

  let passed = 0;
  let total = 0;
  const assert = (descricao: string, condicao: boolean) => {
    total++;
    if (condicao) { console.log(`[PASS] ${descricao}`); passed++; }
    else { console.error(`[FAIL] ${descricao}`); process.exitCode = 1; }
  };

  // ---- 1. Catálogo da tela e lista do servidor (leitura estática dos arquivos-fonte)
  const ui = fs.readFileSync(path.join(RAIZ, 'src/components/AdminPanel.tsx'), 'utf-8');
  const catalogo = ui.slice(ui.indexOf('export const PERMISSOES_DISPONIVEIS'), ui.indexOf('const OPCOES_PERGUNTAS'));
  assert('Catálogo da tela inclui a categoria "Módulo de Evidências" com a permissão', catalogo.includes("categoria: 'Módulo de Evidências'") && catalogo.includes(`id: '${PERM}'`));
  assert('A permissão aparece uma única vez no catálogo da tela', (catalogo.match(new RegExp(`id: '${PERM}'`, 'g')) || []).length === 1);
  const srv = fs.readFileSync(path.join(RAIZ, 'server.ts'), 'utf-8');
  const listaSrv = srv.slice(srv.indexOf('export const ALL_PERMISSIONS_IDS'), srv.indexOf('];', srv.indexOf('export const ALL_PERMISSIONS_IDS')));
  assert('Lista de permissões do servidor inclui a permissão', listaSrv.includes(`'${PERM}'`));
  assert('As rotas /api/evidencias são protegidas pela mesma permissão (guarda antes do router)', /app\.use\('\/api\/evidencias',[\s\S]{0,400}hasPermission\(user, 'evidencias_visualizar'\)[\s\S]{0,300}evidenciasRouter\)/.test(srv));
  const sidebar = fs.readFileSync(path.join(RAIZ, 'src/components/Sidebar.tsx'), 'utf-8');
  assert('Menu "Módulo de Evidências" usa a permissão própria', /id: 'evidencias'[^\n]*requiredPerms: \['evidencias_visualizar'\]/.test(sidebar));
  const app = fs.readFileSync(path.join(RAIZ, 'src/App.tsx'), 'utf-8');
  assert('A aba "evidencias" é protegida em hasTabPermission', /case 'evidencias':\s*return hasPermission\(user, 'evidencias_visualizar'\)/.test(app));

  // ---- 2 a 4. Banco em diretório temporário
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'evid-perm-'));
  fs.mkdirSync(path.join(tmp, 'data'));
  process.chdir(tmp);
  try {
    // 4. Banco novo (sem arquivo): perfis padrão
    const { Database } = await import('../server/db');
    const novo = new Database();
    const padrao = (nome: string) => novo.getProfiles().find(p => p.nome === nome)!;
    assert('Banco novo: Supervisor, Consulta e Operacional (já acessavam o módulo) recebem a permissão', [padrao('Supervisor'), padrao('Consulta'), padrao('Operacional')].every(p => p.permissoes.includes(PERM)));
    assert('Banco novo: Master e Administrador (acesso total) não precisam da permissão explícita', !padrao('Master').permissoes.includes(PERM) && padrao('Administrador').permissoes.includes('admin_acesso_total'));
    assert('Banco novo: marcador da migração gravado', (novo.getConfig().migracoesExecutadas || []).includes(MIGRACAO_ID));

    // 2. Banco LEGADO: sem marcador e sem a permissão em nenhum perfil
    const arquivo = path.join(tmp, 'data', 'db.json');
    const legado = JSON.parse(fs.readFileSync(arquivo, 'utf-8'));
    delete legado.config.migracoesExecutadas;
    legado.profiles.forEach((p: any) => { p.permissoes = p.permissoes.filter((x: string) => x !== PERM); });
    legado.profiles.push(
      { id: 'prof_a', nome: 'Auditor', descricao: 'x', status: 'ATIVO', permissoes: ['login_acesso', 'auditoria_visualizar'], dataUltimaAlteracao: '2026-01-01' },
      { id: 'prof_r', nome: 'SoRelatorios', descricao: 'x', status: 'ATIVO', permissoes: ['login_acesso', 'relatorios_visualizar'], dataUltimaAlteracao: '2026-01-01' },
    );
    const antes = JSON.parse(JSON.stringify(legado.profiles));
    fs.writeFileSync(arquivo, JSON.stringify(legado));

    const migrado = new Database();
    const perfisDepois = migrado.getProfiles();
    const por = (nome: string) => perfisDepois.find(p => p.nome === nome)!;
    assert('Migração: perfis com auditoria_visualizar (sem acesso total) receberam a permissão', ['Supervisor', 'Consulta', 'Operacional', 'Auditor'].every(n => por(n).permissoes.includes(PERM)));
    assert('Migração: Master, Administrador e perfil sem Auditoria NÃO foram alterados', !por('Master').permissoes.includes(PERM) && !por('Administrador').permissoes.includes(PERM) && !por('SoRelatorios').permissoes.includes(PERM));
    const semPerda = antes.every((p: any) => {
      const depois = perfisDepois.find(x => x.id === p.id)!;
      const aditivo = depois.permissoes.filter((x: string) => !p.permissoes.includes(x));
      return p.permissoes.every((x: string) => depois.permissoes.includes(x)) && aditivo.every((x: string) => x === PERM)
        && depois.nome === p.nome && depois.descricao === p.descricao && depois.status === p.status && depois.dataUltimaAlteracao === p.dataUltimaAlteracao;
    });
    assert('Migração é somente aditiva: nenhuma permissão removida e nenhum outro campo do perfil alterado', semPerda);
    assert('Migração: marcador gravado em config.migracoesExecutadas', (migrado.getConfig().migracoesExecutadas || []).includes(MIGRACAO_ID));

    // 3. Administrador desmarca Evidências no perfil Auditor; novo carregamento não pode refazer a migração
    const perfis = migrado.getProfiles();
    const aud = perfis.find(p => p.nome === 'Auditor')!;
    aud.permissoes = aud.permissoes.filter(x => x !== PERM);
    migrado.saveProfiles(perfis);
    const recarregado = new Database();
    const aud2 = recarregado.getProfiles().find(p => p.nome === 'Auditor')!;
    assert('Desmarcar Evidências persiste após recarregar o banco (migração não é refeita)', !aud2.permissoes.includes(PERM) && aud2.permissoes.includes('auditoria_visualizar'));
    assert('Marcador não é duplicado em recargas', (recarregado.getConfig().migracoesExecutadas || []).filter(x => x === MIGRACAO_ID).length === 1);
  } finally {
    process.chdir(RAIZ);
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  console.log(`\nRESULTADO DA SUÍTE: ${passed}/${total} CASOS APROVADOS.`);
  return passed === total;
}

if (process.argv[1] && process.argv[1].endsWith('evidencias_permissao.test.ts')) {
  runEvidenciasPermissaoTests().then(ok => { if (!ok) process.exitCode = 1; });
}
