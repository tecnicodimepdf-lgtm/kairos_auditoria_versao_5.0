/**
 * Regras da seleção de permissões no Gerenciamento de Perfis.
 *
 * "Acesso Total (Administração)" (`admin_acesso_total`) libera TODAS as permissões no servidor e no
 * front-end, ignorando qualquer caixa desmarcada. Para que a matriz de permissões diga a verdade:
 *  - ao ABRIR um perfil com Acesso Total, todas as caixas aparecem marcadas (é o acesso efetivo);
 *  - ao DESMARCAR qualquer permissão, o Acesso Total é removido automaticamente, e passa a valer
 *    exatamente o que está marcado.
 * Perfis já gravados não são alterados até serem editados e salvos.
 */

export const CURINGAS_ACESSO_TOTAL = ['admin_acesso_total', '*'];

/**
 * Permissões sem caixa na tela, cobertas pelo Acesso Total e ligadas a um módulo (prefixo dos ids
 * desse módulo). Só permanecem enquanto o módulo ainda tiver alguma permissão marcada.
 */
export const PERMISSOES_INTERNAS: Record<string, string> = {
  configuracao_editar: 'configuracao_',
  funcionarios_gerar_relatorios: 'funcionarios_',
};

const temCuringa = (perms: string[]) => perms.some((p) => CURINGAS_ACESSO_TOTAL.includes(p));

/** Mostra o acesso efetivo: perfil com Acesso Total aparece com todas as caixas marcadas. */
export function expandirAcessoTotal(perms: string[], idsCatalogo: string[]): string[] {
  if (!temCuringa(perms)) return perms;
  return Array.from(new Set([...idsCatalogo, ...Object.keys(PERMISSOES_INTERNAS), ...perms]));
}

/** Se deixou de estar tudo marcado, o Acesso Total não vale mais e é removido. */
export function normalizarAcessoTotal(perms: string[], idsCatalogo: string[]): string[] {
  if (!temCuringa(perms)) return perms;
  if (idsCatalogo.every((id) => perms.includes(id))) return perms;
  return perms.filter((p) => {
    if (CURINGAS_ACESSO_TOTAL.includes(p)) return false;
    const prefixo = PERMISSOES_INTERNAS[p];
    if (prefixo) return perms.some((x) => x !== p && x.startsWith(prefixo) && idsCatalogo.includes(x));
    return true;
  });
}
