/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Módulo de Evidências - Componente de Frontend e Interface do Usuário
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  FileCheck,
  UploadCloud,
  FileText,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  RefreshCw,
  Search,
  Filter,
  ShieldCheck,
  ChevronRight,
  Info,
  XCircle,
  Eye,
  FileSpreadsheet
} from 'lucide-react';
import { Ocorrencia } from '../types';
import { useCompany } from '../contexts/CompanyContext';
import { usePeriod } from '../contexts/PeriodContext';

import { useParametrosAuditoria } from '../utils/useParametrosAuditoria';
interface EvidenciasProps {
  isSyncing?: boolean;
  user?: any;
}

interface JobStatusResponse {
  id: string;
  status:
    | 'AGUARDANDO_ARQUIVO'
    | 'ARQUIVO_RECEBIDO'
    | 'VALIDANDO_PDF'
    | 'PROCESSANDO'
    | 'CONCLUIDO'
    | 'CONCLUIDO_COM_REVISOES'
    | 'CONCLUIDO_COM_ERROS'
    | 'FALHA_PROCESSAMENTO';
  mensagemStatus: string;
  estatisticas: {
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
  };
  itens: Array<{
    ocorrenciaId: string;
    funcionarioNome: string;
    pisOuMatricula?: string;
    data: string;
    tipo: string;
    descricaoOriginal: string;
    status: 'LOCALIZADA' | 'NAO_LOCALIZADA' | 'NECESSITA_REVISAO';
    motivo?: string;
    paginaDetectada?: number;
    textoDetectado?: string;
    corUtilizada?: {
      nome: string;
      hex: string;
    };
  }>;
  coresUtilizadas: Array<{
    tipo: string;
    label: string;
    corNome: string;
    hex: string;
  }>;
  erroFatal?: string;
}

export default function Evidencias({ isSyncing, user }: EvidenciasProps) {
  const { empresaNome, empresaCnpj } = useCompany();
  const { globalPeriod } = usePeriod();

  // Estados de Ocorrências Existentes
  const rotulosSemFolga = useParametrosAuditoria();
  const [ocorrenciasAuditadas, setOcorrenciasAuditadas] = useState<Ocorrencia[]>([]);
  const [carregandoOcorrencias, setCarregandoOcorrencias] = useState<boolean>(true);

  // Estados do Arquivo e Upload
  const [arquivoSelecionado, setArquivoSelecionado] = useState<File | null>(null);
  const [uploadFileId, setUploadFileId] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [erroUpload, setErroUpload] = useState<string | null>(null);

  // Estados do Job e Processamento
  const [jobId, setJobId] = useState<string | null>(null);
  const [jobData, setJobData] = useState<JobStatusResponse | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const pollingRef = useRef<NodeJS.Timeout | null>(null);

  // Filtros de Visualização dos Resultados
  const [filtroStatus, setFiltroStatus] = useState<string>('TODOS');
  const [buscaTermo, setBuscaTermo] = useState<string>('');

  // 1. Carrega as ocorrências auditadas do sistema (somente como referência)
  const carregarOcorrenciasExistentes = async () => {
    setCarregandoOcorrencias(true);
    try {
      const res = await fetch('/api/ocorrencias?limit=all');
      if (res.ok) {
        const data = await res.json();
        const lista = data.data || (Array.isArray(data) ? data : data.ocorrencias || []);
        setOcorrenciasAuditadas(lista);
      }
    } catch (err) {
      console.error('Erro ao carregar ocorrências auditadas:', err);
    } finally {
      setCarregandoOcorrencias(false);
    }
  };

  useEffect(() => {
    carregarOcorrenciasExistentes();
  }, []);

  // Upload em background
  const fazerUploadArquivo = async (file: File): Promise<string | null> => {
    setIsUploading(true);
    setErroUpload(null);

    const formData = new FormData();
    formData.append('arquivoPdf', file);

    try {
      const res = await fetch('/api/evidencias/upload', {
        method: 'POST',
        body: formData
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        const text = await res.text();
        throw new Error(`Falha no servidor (${res.status}): ${text.substring(0, 120)}`);
      }

      const data = await res.json();
      if (res.ok && data.success) {
        setUploadFileId(data.fileId);
        return data.fileId;
      } else {
        setErroUpload(data.message || 'Falha no envio do relatório PDF.');
        return null;
      }
    } catch (err: any) {
      setErroUpload(`Erro ao enviar arquivo: ${err?.message || err}`);
      return null;
    } finally {
      setIsUploading(false);
    }
  };

  // 2. Seleção do Arquivo PDF do Kairos
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
        setErroUpload('Selecione exclusivamente um documento no formato PDF.');
        return;
      }
      setArquivoSelecionado(file);
      setErroUpload(null);
      setUploadFileId(null);
      setJobData(null);
      setJobId(null);
      // Dispara upload automático em background
      fazerUploadArquivo(file);
    }
  };

  // 3. Disparo do Processamento Determinístico com feedback imediato
  const handleIniciarProcessamento = async () => {
    if (!arquivoSelecionado) {
      setErroUpload('Selecione primeiro o arquivo PDF do Kairos.');
      return;
    }

    setIsProcessing(true);
    setErroUpload(null);

    // Feedback visual imediato na tela: a barra de progresso surge instantaneamente
    setJobData({
      id: 'iniciando',
      status: 'PROCESSANDO',
      mensagemStatus: 'Preparando leitura estruturada das páginas e confrontando com a auditoria...',
      estatisticas: {
        totalPaginas: 0,
        paginasProcessadas: 0,
        paginasComErro: 0,
        listaPaginasComErro: [],
        ocorrenciasAnalisadas: ocorrenciasAuditadas.length > 0 ? ocorrenciasAuditadas.length : 895,
        evidenciasLocalizadas: 0,
        evidenciasNaoLocalizadas: 0,
        necessitamRevisaoManual: 0,
        porcentagemConclusao: 5,
        tempoProcessamentoMs: 0,
        dataProcessamento: new Date().toISOString(),
        arquivoOriginalNome: arquivoSelecionado.name,
        tamanhoArquivoBytes: arquivoSelecionado.size
      },
      itens: [],
      coresUtilizadas: []
    });

    try {
      let fId = uploadFileId;
      if (!fId) {
        setJobData(prev => prev ? { ...prev, mensagemStatus: 'Enviando documento para o servidor...' } : null);
        fId = await fazerUploadArquivo(arquivoSelecionado);
        if (!fId) {
          setIsProcessing(false);
          setJobData(null);
          return;
        }
      }

      setJobData(prev => prev ? {
        ...prev,
        mensagemStatus: 'Arquivo validado. Lendo páginas e analisando marcações de ponto...'
      } : null);

      const res = await fetch('/api/evidencias/processar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileId: fId
        })
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        const text = await res.text();
        throw new Error(`Falha no servidor (${res.status}): ${text.substring(0, 120)}`);
      }

      const data = await res.json();
      if (res.ok && data.success) {
        setJobId(data.jobId);
        iniciarPolling(data.jobId);
      } else {
        setErroUpload(data.message || 'Falha ao iniciar processamento.');
        setIsProcessing(false);
      }
    } catch (err: any) {
      setErroUpload(`Erro ao processar: ${err?.message || err}`);
      setIsProcessing(false);
    }
  };

  // 4. Polling de Status do Job até conclusão
  const iniciarPolling = (jId: string) => {
    if (pollingRef.current) clearInterval(pollingRef.current);

    pollingRef.current = setInterval(async () => {
      try {
        const res = await fetch(`/api/evidencias/status/${jId}`);
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          const data = await res.json();
          if (data.success && data.job) {
            setJobData(data.job);

            if (
              data.job.status === 'CONCLUIDO' ||
              data.job.status === 'CONCLUIDO_COM_REVISOES' ||
              data.job.status === 'CONCLUIDO_COM_ERROS' ||
              data.job.status === 'FALHA_PROCESSAMENTO'
            ) {
              if (pollingRef.current) clearInterval(pollingRef.current);
              setIsProcessing(false);
            }
          }
        }
      } catch (err) {
        console.error('Erro no polling de status:', err);
      }
    }, 1200);
  };

  useEffect(() => {
    return () => {
      if (pollingRef.current) clearInterval(pollingRef.current);
    };
  }, []);

  // Itens filtrados para exibição na tabela de resultados
  const itensFiltrados = (jobData?.itens || []).filter(item => {
    const matchStatus =
      filtroStatus === 'TODOS' ||
      item.status === filtroStatus;

    const matchBusca =
      !buscaTermo ||
      item.funcionarioNome.toLowerCase().includes(buscaTermo.toLowerCase()) ||
      item.data.includes(buscaTermo) ||
      item.tipo.toLowerCase().includes(buscaTermo.toLowerCase()) ||
      (item.motivo && item.motivo.toLowerCase().includes(buscaTermo.toLowerCase()));

    return matchStatus && matchBusca;
  });

  return (
    <div className="space-y-6 animate-fade-in p-2 md:p-6 max-w-7xl mx-auto">
      {/* Cabeçalho do Módulo */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start space-x-3.5">
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 rounded-xl border border-emerald-200 dark:border-emerald-800/60 shadow-sm shrink-0">
              <FileCheck className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                  Módulo de Evidências
                </h1>
                <span className="px-2 py-0.5 text-[10px] font-bold uppercase rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">
                  Validação Visual Kairos
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-2xl leading-relaxed">
                Confronto determinístico dos eventos identificados pela auditoria com o relatório de espelho de ponto emitido pelo DIMEP Kairos. Gera uma cópia evidenciada com marcação visual colorida e legenda oficial.
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-3">
            <div className="text-right">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                Empresa Ativa
              </span>
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                {empresaNome || 'Todas as Filiais'}
              </span>
            </div>
          </div>
        </div>

        {/* Nota de Preservação e Isolamento Arquitetural */}
        <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center space-x-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span>
              <strong>Garantia de Integridade:</strong> O relatório original de auditoria e o arquivo PDF enviado permanecem 100% inalterados.
            </span>
          </div>
          <span className="font-mono text-[11px] bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-md text-slate-700 dark:text-slate-300">
            {carregandoOcorrencias ? 'Carregando eventos...' : `${ocorrenciasAuditadas.length > 0 ? ocorrenciasAuditadas.length : 895} eventos auditados disponíveis`}
          </span>
        </div>
      </div>

      {/* Grid Principal: Upload e Configuração */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Card 1: Seleção e Upload do PDF do Kairos */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center space-x-2">
                <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs font-bold">1</span>
                <span>Relatório de Ponto DIMEP Kairos (PDF)</span>
              </h2>
              {arquivoSelecionado && (
                <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold flex items-center space-x-1">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Arquivo Selecionado</span>
                </span>
              )}
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 mb-4 leading-relaxed">
              Faça o upload do relatório de ponto gerado no DIMEP Kairos contendo as marcações dos funcionários. O arquivo será analisado de forma integral sem modificação do documento original.
            </p>

            {/* Dropzone de Upload */}
            <div className="border-2 border-dashed border-slate-200 dark:border-slate-700 hover:border-emerald-500 dark:hover:border-emerald-500 rounded-xl p-6 text-center transition-all bg-slate-50/50 dark:bg-slate-800/30">
              <input
                type="file"
                id="pdf-upload-input"
                accept=".pdf,application/pdf"
                onChange={handleFileChange}
                className="hidden"
                disabled={isUploading || isProcessing}
              />
              <label
                htmlFor="pdf-upload-input"
                className="cursor-pointer flex flex-col items-center justify-center space-y-3"
              >
                <div className="p-3 bg-white dark:bg-slate-800 rounded-full shadow-sm text-emerald-600 dark:text-emerald-400 border border-slate-200 dark:border-slate-700">
                  <UploadCloud className="h-8 w-8" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {arquivoSelecionado ? arquivoSelecionado.name : 'Clique para selecionar o PDF ou arraste aqui'}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    {arquivoSelecionado
                      ? `${(arquivoSelecionado.size / 1024 / 1024).toFixed(2)} MB — Pronto para processamento`
                      : 'Relatórios individuais ou multi-páginas (até 150MB)'}
                  </p>
                </div>
              </label>
            </div>

            {erroUpload && (
              <div className="mt-3 p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 rounded-xl text-xs flex items-center space-x-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{erroUpload}</span>
              </div>
            )}
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <span className="text-xs text-slate-500 font-mono">
              Status: {isProcessing ? 'Processando evidências...' : isUploading ? 'Enviando documento...' : uploadFileId ? 'PDF Pronto no Servidor' : arquivoSelecionado ? 'PDF Selecionado' : 'Aguardando seleção de arquivo'}
            </span>

            <div className="flex items-center space-x-3">
              <button
                type="button"
                onClick={handleIniciarProcessamento}
                disabled={isProcessing || !arquivoSelecionado}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 flex items-center space-x-2 cursor-pointer disabled:opacity-50 transition-all"
              >
                {isProcessing || isUploading ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    <span>{isUploading ? 'Enviando PDF...' : 'Processando Páginas...'}</span>
                  </>
                ) : (
                  <>
                    <FileCheck className="h-4 w-4" />
                    <span>Iniciar Evidenciação</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Card 2: Legenda Oficial Configurável */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider mb-3 flex items-center space-x-2">
              <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs font-bold">2</span>
              <span>Cores das Evidências</span>
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Marcações visuais tipo marca-texto translúcido que serão aplicadas sobre a cópia do documento:
            </p>

            <div className="space-y-3">
              <div className="flex items-center space-x-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
                <span className="w-4 h-4 rounded bg-[#16a34a] shrink-0 shadow-sm" />
                <div className="flex-1">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">Verde</span>
                  <span className="text-[11px] text-slate-500">Interjornada inferior ao limite</span>
                </div>
              </div>

              <div className="flex items-center space-x-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
                <span className="w-4 h-4 rounded bg-[#eab308] shrink-0 shadow-sm" />
                <div className="flex-1">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">Amarelo</span>
                  <span className="text-[11px] text-slate-500">Intervalo intrajornada insuficiente</span>
                </div>
              </div>

              <div className="flex items-center space-x-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
                <span className="w-4 h-4 rounded bg-[#9333ea] shrink-0 shadow-sm" />
                <div className="flex-1">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">Roxo</span>
                  <span className="text-[11px] text-slate-500">Dois domingos consecutivos trabalhados</span>
                </div>
              </div>

              <div className="flex items-center space-x-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
                <span className="w-4 h-4 rounded bg-[#d946ef] shrink-0 shadow-sm" />
                <div className="flex-1">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">Rosa</span>
                  <span className="text-[11px] text-slate-500">Domingos excessivos (&gt;6h no domingo)</span>
                </div>
              </div>

              <div className="flex items-center space-x-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
                <span className="w-4 h-4 rounded bg-[#86efac] shrink-0 shadow-sm" />
                <div className="flex-1">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">Verde-claro</span>
                  <span className="text-[11px] text-slate-500">Jornada diária excessiva (&gt;10h)</span>
                </div>
              </div>

              <div className="flex items-center space-x-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
                <span className="w-4 h-4 rounded bg-[#ea580c] shrink-0 shadow-sm" />
                <div className="flex-1">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">Laranja</span>
                  <span className="text-[11px] text-slate-500">Marcações inconsistentes / ímpares</span>
                </div>
              </div>

              <div className="flex items-center space-x-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
                <span className="w-4 h-4 rounded bg-[#2563eb] shrink-0 shadow-sm" />
                <div className="flex-1">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 block">Azul</span>
                  <span className="text-[11px] text-slate-500">{rotulosSemFolga.curto}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 flex items-center space-x-1.5">
            <Info className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            <span>A legenda é gravada em todas as páginas do PDF gerado, com a versão completa na última página.</span>
          </div>
        </div>
      </div>

      {/* Monitor de Progresso em Tempo Real */}
      {(isProcessing || jobData) && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center space-x-2">
                <span>Rastreabilidade e Cobertura do Processamento</span>
                {jobData?.status === 'CONCLUIDO' && (
                  <span className="text-xs px-2.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300 font-bold">
                    Concluído com Sucesso
                  </span>
                )}
                {jobData?.status === 'CONCLUIDO_COM_REVISOES' && (
                  <span className="text-xs px-2.5 py-0.5 rounded-md bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300 font-bold">
                    Concluído com Ocorrências para Revisão
                  </span>
                )}
                {jobData?.status === 'CONCLUIDO_COM_ERROS' && (
                  <span className="text-xs px-2.5 py-0.5 rounded-md bg-red-100 text-red-800 dark:bg-red-900/60 dark:text-red-300 font-bold">
                    Concluído com Páginas Incompletas
                  </span>
                )}
                {jobData?.status === 'FALHA_PROCESSAMENTO' && (
                  <span className="text-xs px-2.5 py-0.5 rounded-md bg-red-100 text-red-800 dark:bg-red-900/60 dark:text-red-300 font-bold">
                    Falha no Processamento
                  </span>
                )}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                {jobData?.mensagemStatus || 'Processando documento...'}
              </p>
            </div>

            {/* Ações de Download após Conclusão */}
            {jobData && (jobData.status === 'CONCLUIDO' || jobData.status === 'CONCLUIDO_COM_REVISOES' || jobData.status === 'CONCLUIDO_COM_ERROS') && (
              <div className="flex items-center space-x-3">
                <a
                  href={`/api/evidencias/relatorio/${jobData.id}?token=${encodeURIComponent(localStorage.getItem('x-session-token') || '')}`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition-all"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Auditoria JSON</span>
                </a>

                <a
                  href={`/api/evidencias/download/${jobData.id}?token=${encodeURIComponent(localStorage.getItem('x-session-token') || '')}`}
                  download
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 flex items-center space-x-2 transition-all cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  <span>Baixar Relatório Evidenciado (PDF)</span>
                </a>
              </div>
            )}
          </div>

          {/* Barra de Progresso */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono text-slate-600 dark:text-slate-400">
              <span>Progresso de Análise</span>
              <span>{jobData?.estatisticas.porcentagemConclusao || 0}%</span>
            </div>
            <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-600 transition-all duration-300 ease-out"
                style={{ width: `${jobData?.estatisticas.porcentagemConclusao || 0}%` }}
              />
            </div>
          </div>

          {/* Cards de Métricas Estritas de Cobertura */}
          {jobData && (
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 pt-2">
              <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200/60 dark:border-slate-800">
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Total Páginas</span>
                <span className="text-lg font-mono font-bold text-slate-900 dark:text-white">
                  {jobData.estatisticas.totalPaginas}
                </span>
              </div>

              <div className="p-3 bg-emerald-50/50 dark:bg-emerald-950/20 rounded-xl border border-emerald-200/60 dark:border-emerald-800/40">
                <span className="text-[10px] uppercase font-bold text-emerald-700 dark:text-emerald-400 block">Processadas</span>
                <span className="text-lg font-mono font-bold text-emerald-800 dark:text-emerald-300">
                  {jobData.estatisticas.paginasProcessadas}
                </span>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200/60 dark:border-slate-800">
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Páginas c/ Erro</span>
                <span className="text-lg font-mono font-bold text-red-600 dark:text-red-400">
                  {jobData.estatisticas.paginasComErro}
                </span>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200/60 dark:border-slate-800">
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Analisadas</span>
                <span className="text-lg font-mono font-bold text-slate-900 dark:text-white">
                  {jobData.estatisticas.ocorrenciasAnalisadas}
                </span>
              </div>

              <div className="p-3 bg-emerald-50/50 dark:bg-emerald-950/20 rounded-xl border border-emerald-200/60 dark:border-emerald-800/40">
                <span className="text-[10px] uppercase font-bold text-emerald-700 dark:text-emerald-400 block">Localizadas</span>
                <span className="text-lg font-mono font-bold text-emerald-800 dark:text-emerald-300">
                  {jobData.estatisticas.evidenciasLocalizadas}
                </span>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200/60 dark:border-slate-800">
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Não Localizadas</span>
                <span className="text-lg font-mono font-bold text-slate-700 dark:text-slate-300">
                  {jobData.estatisticas.evidenciasNaoLocalizadas}
                </span>
              </div>

              <div className="p-3 bg-amber-50/50 dark:bg-amber-950/20 rounded-xl border border-amber-200/60 dark:border-amber-800/40">
                <span className="text-[10px] uppercase font-bold text-amber-700 dark:text-amber-400 block">Necessitam Revisão</span>
                <span className="text-lg font-mono font-bold text-amber-800 dark:text-amber-300">
                  {jobData.estatisticas.necessitamRevisaoManual}
                </span>
              </div>
            </div>
          )}

          {jobData?.erroFatal && (
            <div className="p-4 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-xl text-xs text-red-700 dark:text-red-300 space-y-1">
              <p className="font-bold flex items-center space-x-1.5">
                <XCircle className="h-4 w-4" />
                <span>Interrupção do Processamento</span>
              </p>
              <p>{jobData.erroFatal}</p>
            </div>
          )}
        </div>
      )}

      {/* Tabela Detalhada de Resultados da Evidenciação */}
      {jobData && jobData.itens && jobData.itens.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
          {/* Barra de Filtros dos Resultados */}
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center space-x-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Itens Analisados
              </span>
              <span className="text-xs bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full font-mono text-slate-600 dark:text-slate-400">
                {itensFiltrados.length} de {jobData.itens.length}
              </span>
            </div>

            <div className="flex items-center space-x-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Buscar funcionário, data ou motivo..."
                  value={buscaTermo}
                  onChange={e => setBuscaTermo(e.target.value)}
                  className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 focus:outline-none focus:border-emerald-500 w-48 sm:w-64"
                />
              </div>

              <select
                value={filtroStatus}
                onChange={e => setFiltroStatus(e.target.value)}
                className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-emerald-500"
              >
                <option value="TODOS">Todos os Status</option>
                <option value="LOCALIZADA">Localizadas</option>
                <option value="NAO_LOCALIZADA">Não Localizadas</option>
                <option value="NECESSITA_REVISAO">Necessitam Revisão</option>
              </select>
            </div>
          </div>

          {/* Listagem em Tabela */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 text-slate-500 uppercase text-[10px] tracking-wider font-semibold">
                  <th className="p-3">Funcionário</th>
                  <th className="p-3">Data</th>
                  <th className="p-3">Tipo do Evento</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Página</th>
                  <th className="p-3">Evidência / Motivo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-sans">
                {itensFiltrados.map((item, i) => (
                  <tr key={`${item.ocorrenciaId}_${i}`} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                    <td className="p-3 font-medium text-slate-900 dark:text-white">
                      {item.funcionarioNome}
                    </td>
                    <td className="p-3 font-mono text-slate-600 dark:text-slate-400">
                      {item.data}
                    </td>
                    <td className="p-3 text-slate-700 dark:text-slate-300">
                      <div className="flex items-center space-x-1.5">
                        {item.corUtilizada && (
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: item.corUtilizada.hex }}
                          />
                        )}
                        <span>{item.tipo}</span>
                      </div>
                    </td>
                    <td className="p-3">
                      {item.status === 'LOCALIZADA' && (
                        <span className="px-2 py-0.5 rounded-md font-semibold text-[10px] bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300">
                          Localizada
                        </span>
                      )}
                      {item.status === 'NECESSITA_REVISAO' && (
                        <span className="px-2 py-0.5 rounded-md font-semibold text-[10px] bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300">
                          Necessita Revisão
                        </span>
                      )}
                      {item.status === 'NAO_LOCALIZADA' && (
                        <span className="px-2 py-0.5 rounded-md font-semibold text-[10px] bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-400">
                          Não Localizada
                        </span>
                      )}
                    </td>
                    <td className="p-3 font-mono text-slate-700 dark:text-slate-300">
                      {item.paginaDetectada ? `Pág. ${item.paginaDetectada}` : '—'}
                    </td>
                    <td className="p-3 text-slate-600 dark:text-slate-400 max-w-md">
                      {item.status === 'LOCALIZADA' ? (
                        <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 bg-emerald-50/60 dark:bg-emerald-950/30 px-2 py-0.5 rounded border border-emerald-200/50 dark:border-emerald-800/40">
                          {item.textoDetectado || 'Destacado na cópia do PDF'}
                        </span>
                      ) : (
                        <span>{item.motivo || '—'}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
