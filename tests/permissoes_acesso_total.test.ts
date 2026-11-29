/**
 * SUÍTE DE TESTES: ACESSO TOTAL x CAIXAS DE PERMISSÃO (Gerenciamento de Perfis)
 *
 * Garante que desmarcar uma permissão em um perfil com "Acesso Total" tenha efeito:
 *  1. Abrir um perfil com Acesso Total mostra todas as caixas marcadas (acesso efetivo).
 *  2. Desmarcar qualquer permissão remove o Acesso Total e preserva o restante.
 *  3. Permissões internas (sem caixa) acompanham o módulo: saem junto com o último item do módulo.
 *  4. Perfis sem Acesso Total não são alterados.
 *
 * Execução: node node_modules/tsx/dist/cli.mjs tests/permissoes_acesso_total.test.ts
 */
import fs from 'fs';
import path from 'path';
import { expandirAcessoTotal, normalizarAcessoTotal, PERMISSOES_INTERNAS } from '../src/utils/permissoesPerfil';

export function runPermissoesAcessoTotalTests(): boolean {
  console.log('====================================================');
  console.log('   SUÍTE: ACESSO TOTAL x CAIXAS DE PERMISSÃO');
  console.log('====================================================\n');
  let passed = 0, total = 0;
  const assert = (d: string, c: boolean) => { total++; if (c) { console.log(`[PASS] ${d}`); passed++; } else { console.error(`[FAIL] ${d}`); process.exitCode = 1; } };

  // catálogo real lido do código-fonte da tela
  const ui = fs.readFileSync(path.join(process.cwd(), 'src/components/AdminPanel.tsx'), 'utf-8');
  const cat = ui.slice(ui.indexOf('export const PERMISSOES_DISPONIVEIS'), ui.indexOf('const IDS_CATALOGO'));
  const ids = Array.from(cat.matchAll(/\{ id: '([a-z_]+)', nome:/g)).map(m => m[1]);
  const config = ids.filter(i => i.startsWith('configuracao_'));

  assert(`Catálogo lido do código (${ids.length} permissões; ${config.length} de Configurações)`, ids.length > 70 && config.length === 7 && ids.includes('admin_acesso_total'));

  // Perfil Administrador "legado": curinga + lista parcial (faltam itens que só o curinga cobria)
  const admin = ['admin_acesso_total', 'login_acesso', 'configuracao_visualizar', 'relatorios_visualizar'];
  const aberto = expandirAcessoTotal(admin, ids);
  assert('1) Perfil com Acesso Total abre com TODAS as caixas marcadas', ids.every(i => aberto.includes(i)));
  assert('   e inclui as permissões internas (cobertas pelo curinga)', Object.keys(PERMISSOES_INTERNAS).every(i => aberto.includes(i)));
  assert('   sem alterar quem não tem Acesso Total', expandirAcessoTotal(['login_acesso'], ids).join() === 'login_acesso');
  assert('   "Marcar tudo" mantém o Acesso Total', normalizarAcessoTotal(aberto, ids).includes('admin_acesso_total'));

  // Desmarcar a categoria Configurações inteira
  const semConfig = normalizarAcessoTotal(aberto.filter(i => !config.includes(i)), ids);
  assert('2) Desmarcar Configurações remove o Acesso Total automaticamente', !semConfig.includes('admin_acesso_total'));
  assert('   nenhuma permissão de Configurações permanece', config.every(i => !semConfig.includes(i)));
  assert('   a permissão interna do módulo (configuracao_editar) também sai', !semConfig.includes('configuracao_editar'));
  const esperado = ids.filter(i => !config.includes(i) && i !== 'admin_acesso_total');
  assert('   todo o restante permanece marcado (nada mais é perdido)', esperado.every(i => semConfig.includes(i)));
  assert('   a permissão interna de Funcionários permanece (módulo ainda marcado)', semConfig.includes('funcionarios_gerar_relatorios'));

  // Desmarcar outro módulo (Evidências): Configurações segue funcionando
  const semEvid = normalizarAcessoTotal(aberto.filter(i => i !== 'evidencias_visualizar'), ids);
  assert('3) Desmarcar outro módulo (Evidências) remove o Acesso Total', !semEvid.includes('admin_acesso_total') && !semEvid.includes('evidencias_visualizar'));
  assert('   mas Configurações continua completo, incluindo configuracao_editar', config.every(i => semEvid.includes(i)) && semEvid.includes('configuracao_editar'));

  // Desmarcar um único item de Configurações: o módulo ainda tem permissões
  const umItem = normalizarAcessoTotal(aberto.filter(i => i !== 'configuracao_visualizar'), ids);
  assert('   desmarcar só 1 item de Configurações mantém configuracao_editar (módulo ainda tem itens)', umItem.includes('configuracao_editar') && !umItem.includes('configuracao_visualizar'));

  // Perfis sem Acesso Total
  const comum = ['login_acesso', 'auditoria_visualizar', 'configuracao_editar'];
  assert('4) Perfil sem Acesso Total não é alterado (nem permissões ocultas)', normalizarAcessoTotal(comum, ids).join() === comum.join());
  assert('   curinga legado "*" também é tratado', !normalizarAcessoTotal(['*', ...ids.filter(i => i !== 'evidencias_visualizar')], ids).includes('*'));

  console.log(`\nRESULTADO DA SUÍTE: ${passed}/${total} CASOS APROVADOS.`);
  return passed === total;
}

if (process.argv[1] && process.argv[1].endsWith('permissoes_acesso_total.test.ts')) { runPermissoesAcessoTotalTests(); }
