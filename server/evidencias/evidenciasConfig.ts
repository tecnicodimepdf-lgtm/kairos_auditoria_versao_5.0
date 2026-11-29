/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Módulo de Evidências - Configurações de Cores e Regras de Destaque
 */

export interface EvidenciaCorConfig {
  id: string;
  label: string;
  corNome: string;
  hex: string;
  // Valores normalizados 0.0 a 1.0 para pdf-lib rgb()
  rgb: [number, number, number];
  opacidade: number;
}

import { rotuloSemFolgaCurto } from '../../src/types';

export const CORES_EVIDENCIAS: Record<string, EvidenciaCorConfig> = {
  interjornada: {
    id: 'interjornada',
    label: 'Interjornada curto (<11h de descanso)',
    corNome: 'Verde',
    hex: '#16a34a', // Verde forte
    rgb: [0.086, 0.639, 0.29],
    opacidade: 0.38
  },
  intrajornada: {
    id: 'intrajornada',
    label: 'Intervalo intrajornada insuficiente',
    corNome: 'Amarelo',
    hex: '#eab308', // Amarelo
    rgb: [0.917, 0.701, 0.031],
    opacidade: 0.42
  },
  domingos_consecutivos: {
    id: 'domingos_consecutivos',
    label: 'Dois domingos consecutivos trabalhados',
    corNome: 'Roxo',
    hex: '#9333ea', // Roxo
    rgb: [0.576, 0.2, 0.917],
    opacidade: 0.38
  },
  domingo_excessivo: {
    id: 'domingo_excessivo',
    label: 'Domingos excessivos (>6h no domingo)',
    corNome: 'Rosa',
    hex: '#d946ef', // Rosa / Magenta
    rgb: [0.851, 0.275, 0.937],
    opacidade: 0.40
  },
  jornada_excessiva: {
    id: 'jornada_excessiva',
    label: 'Jornada excessiva (>10h)',
    corNome: 'Verde-claro',
    hex: '#86efac', // Verde-claro
    rgb: [0.525, 0.937, 0.674],
    opacidade: 0.45
  },
  marcacao_inconsistente: {
    id: 'marcacao_inconsistente',
    label: 'Marcações inconsistentes / ímpares',
    corNome: 'Laranja',
    hex: '#ea580c', // Laranja
    rgb: [0.917, 0.345, 0.047],
    opacidade: 0.38
  },
  sem_folga_7_dias: {
    id: 'sem_folga_7_dias',
    label: rotuloSemFolgaCurto(), // valor padrão; ajustarCorAoParametro() aplica o parâmetro vigente
    corNome: 'Azul',
    hex: '#2563eb', // Azul
    rgb: [0.145, 0.388, 0.921],
    opacidade: 0.35
  },
  padrao: {
    id: 'padrao',
    label: 'Outras Ocorrências Auditadas',
    corNome: 'Cinza',
    hex: '#6b7280', // Cinza
    rgb: [0.42, 0.447, 0.502],
    opacidade: 0.35
  }
};

/**
 * Normaliza o tipo de ocorrência textual para a chave do mapa de cores
 */
export function mapearTipoOcorrenciaParaCor(tipo: string): EvidenciaCorConfig {
  const norm = (tipo || '')
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (norm.includes('INTERJORNADA')) {
    return CORES_EVIDENCIAS.interjornada;
  }
  if (norm.includes('INTRAJORNADA') || norm.includes('INTERVALO')) {
    return CORES_EVIDENCIAS.intrajornada;
  }
  if (norm.includes('DOMINGO_EXCESSIVO') || norm.includes('DOMINGOS_EXCESSIVOS')) {
    return CORES_EVIDENCIAS.domingo_excessivo;
  }
  if (norm.includes('DOMINGOS_SEGUIDOS') || norm.includes('DOMINGOS_CONSECUTIVOS') || norm.includes('DOMINGO')) {
    return CORES_EVIDENCIAS.domingos_consecutivos;
  }
  if (norm.includes('JORNADA_EXCESSIVA') || norm.includes('EXCESSIVA') || norm.includes('>10H') || norm.includes('EXTRA') || norm.includes('LIMITE')) {
    return CORES_EVIDENCIAS.jornada_excessiva;
  }
  if (norm.includes('MARCACAO_IMPAR') || norm.includes('INCONSISTEN') || norm.includes('IMPAR') || norm.includes('INCOMPLETA')) {
    return CORES_EVIDENCIAS.marcacao_inconsistente;
  }
  if (norm.includes('SEM_FOLGA') || norm.includes('FOLGA_7_DIAS') || norm.includes('7_DIAS') || norm.includes('7 DIAS')) {
    return CORES_EVIDENCIAS.sem_folga_7_dias;
  }

  return CORES_EVIDENCIAS.padrao;
}

/**
 * Aplica o parâmetro de auditoria ao rótulo da cor do evento "Trabalho s/ Folga":
 * o nome precisa espelhar o parâmetro efetivamente usado pelo motor (ex.: 5 -> "> 5 Dias").
 * As demais cores são devolvidas sem alteração.
 */
export function ajustarCorAoParametro(cor: EvidenciaCorConfig, maxDiasSemFolga?: number): EvidenciaCorConfig {
  if (cor.id !== 'sem_folga_7_dias') return cor;
  return { ...cor, label: rotuloSemFolgaCurto(maxDiasSemFolga) };
}
