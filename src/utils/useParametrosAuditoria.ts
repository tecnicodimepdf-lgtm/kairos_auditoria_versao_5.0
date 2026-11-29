/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import {
  DEFAULT_MAX_DIAS_SEM_FOLGA,
  normalizarMaxDiasSemFolga,
  rotuloSemFolgaCurto,
  rotuloSemFolgaLongo,
  rotuloSemFolgaBadge,
} from '../types';

/**
 * Fonte única, no navegador, do parâmetro "máximo de dias consecutivos sem folga".
 *
 * - Lê de GET /api/parametros-auditoria (liberado a qualquer usuário autenticado,
 *   diferente de /api/config, que exige permissão de configuração).
 * - Mantém um cache de módulo para não repetir requisições entre telas.
 * - `publicarMaxDiasSemFolga` é chamado pela tela de Configuração após salvar,
 *   atualizando imediatamente todas as telas abertas.
 * - Em qualquer falha usa o padrão histórico (6), que reproduz os rótulos anteriores
 *   ("Escala de Folga 6x1").
 */

let valorAtual: number = DEFAULT_MAX_DIAS_SEM_FOLGA;
let carregado = false;
let emVoo: Promise<void> | null = null;
const ouvintes = new Set<(v: number) => void>();

function notificar() {
  ouvintes.forEach((fn) => fn(valorAtual));
}

async function carregar(): Promise<void> {
  if (emVoo) return emVoo;
  emVoo = (async () => {
    try {
      const res = await fetch('/api/parametros-auditoria');
      if (res.ok) {
        const data = await res.json();
        valorAtual = normalizarMaxDiasSemFolga(data?.parametrosAuditoria?.maxDiasSemFolga);
        carregado = true;
        notificar();
      }
    } catch {
      // Mantém o padrão; tentará novamente na próxima montagem.
    } finally {
      emVoo = null;
    }
  })();
  return emVoo;
}

/** Publica um novo valor (após salvar na tela de Configuração). */
export function publicarMaxDiasSemFolga(valor: number): void {
  valorAtual = normalizarMaxDiasSemFolga(valor);
  carregado = true;
  notificar();
}

export interface RotulosSemFolga {
  maxDiasSemFolga: number;
  /** Quantidade de dias seguidos em que o evento é gerado (máximo + 1). */
  diasGatilho: number;
  /** Ex.: "Escala de Folga 6x1" */
  curto: string;
  /** Ex.: "Escala de Folga 6x1" */
  longo: string;
  /** Ex.: "Escala de Folga 6x1" */
  badge: string;
}

export function useParametrosAuditoria(): RotulosSemFolga {
  const [max, setMax] = useState<number>(valorAtual);

  useEffect(() => {
    ouvintes.add(setMax);
    setMax(valorAtual);
    if (!carregado) {
      void carregar();
    }
    return () => {
      ouvintes.delete(setMax);
    };
  }, []);

  return {
    maxDiasSemFolga: max,
    diasGatilho: max + 1,
    curto: rotuloSemFolgaCurto(max),
    longo: rotuloSemFolgaLongo(max),
    badge: rotuloSemFolgaBadge(max),
  };
}
