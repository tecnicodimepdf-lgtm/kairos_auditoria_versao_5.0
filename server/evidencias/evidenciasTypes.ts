/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Módulo de Evidências - Tipagens e Contratos de Dados
 */

export type TipoOcorrenciaEvidencia =
  | 'interjornada'
  | 'intrajornada'
  | 'domingos_consecutivos'
  | 'jornada_excessiva'
  | 'marcacao_inconsistente'
  | 'outro';

export type StatusEvidencia =
  | 'LOCALIZADA'
  | 'NAO_LOCALIZADA'
  | 'NECESSITA_REVISAO';

export interface BoundingBoxEvidencia {
  pagina: number; // 1-indexado
  x: number;
  y: number;
  largura: number;
  altura: number;
  textoEncontrado: string;
}

export type CategoriaResultadoEvidencia =
  | 'LOCALIZADA'
  | 'FUNCIONARIO_AUSENTE_NO_DOCUMENTO'
  | 'DATA_FORA_DO_PERIODO'
  | 'AMBIGUIDADE';

export interface EvidenciaItemResultado {
  ocorrenciaId: string;
  funcionarioId?: string;
  funcionarioNome: string;
  pisOuMatricula?: string;
  data: string; // YYYY-MM-DD ou DD/MM/AAAA
  tipo: string;
  descricaoOriginal: string;
  status: StatusEvidencia;
  motivo?: string;
  categoria?: CategoriaResultadoEvidencia;
  paginaDetectada?: number;
  textoDetectado?: string;
  boundingBoxes?: BoundingBoxEvidencia[];
  corUtilizada?: {
    nome: string;
    hex: string;
    rgb: [number, number, number];
  };
}

export type JobStatusEvidencias =
  | 'AGUARDANDO_ARQUIVO'
  | 'ARQUIVO_RECEBIDO'
  | 'VALIDANDO_PDF'
  | 'PROCESSANDO'
  | 'CONCLUIDO'
  | 'CONCLUIDO_COM_REVISOES'
  | 'CONCLUIDO_COM_ERROS'
  | 'FALHA_PROCESSAMENTO';

/**
 * Indicadores de qualidade da análise: separam o que é falha real de leitura
 * do que está fora do escopo do documento (funcionário ausente ou data fora
 * do período), de modo que a taxa de localização reflita apenas as
 * ocorrências que o documento realmente permite evidenciar.
 */
export interface IndicadoresAnalise {
  ocorrenciasForaDoEscopo: number;
  funcionarioAusenteNoDocumento: number;
  dataForaDoPeriodo: number;
  ocorrenciasElegiveis: number; // analisadas - fora do escopo
  taxaLocalizacaoElegiveisPct: number; // localizadas / elegíveis
  taxaLocalizacaoGeralPct: number; // localizadas / analisadas
  funcionariosDistintosNoDocumento: number;
  funcionariosAusentesDistintos: number;
  listaFuncionariosAusentes: string[];
  periodoDocumento?: { inicio: string; fim: string }; // YYYY-MM-DD
  primeiroFuncionarioDocumento?: string;
  ultimoFuncionarioDocumento?: string;
  alertas: string[];
}

export interface EstatisticasProcessamento {
  totalPaginas: number;
  paginasProcessadas: number;
  paginasComErro: number;
  listaPaginasComErro: Array<{ pagina: number; erro: string }>;
  ocorrenciasAnalisadas: number;
  evidenciasLocalizadas: number;
  evidenciasNaoLocalizadas: number;
  necessitamRevisaoManual: number;
  porcentagemConclusao: number;
  tempoProcessamentoMs: number;
  dataProcessamento: string;
  arquivoOriginalNome: string;
  tamanhoArquivoBytes: number;
  indicadores?: IndicadoresAnalise;
}

export interface JobProcessamentoEvidencias {
  id: string;
  status: JobStatusEvidencias;
  mensagemStatus: string;
  arquivoOriginalPath: string;
  arquivoEvidenciadoPath?: string;
  estatisticas: EstatisticasProcessamento;
  itens: EvidenciaItemResultado[];
  coresUtilizadas: Array<{
    tipo: string;
    label: string;
    corNome: string;
    hex: string;
  }>;
  criadoEm: string;
  atualizadoEm: string;
  erroFatal?: string;
}
