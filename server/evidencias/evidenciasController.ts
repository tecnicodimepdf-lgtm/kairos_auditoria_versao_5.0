/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Módulo de Evidências - Controlador Express e Rotas REST Isoladas
 */

import { Router, Request, Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { dbInstance } from '../db';
import { EvidenciasProcessor } from './evidenciasProcessor';
import { JobProcessamentoEvidencias, EstatisticasProcessamento } from './evidenciasTypes';
import { Ocorrencia } from '../../src/types';

const router = Router();

// Garante que os diretórios operacionais isolados existam
const uploadsDir = path.resolve('data/evidencias/uploads');
const outputDir = path.resolve('data/evidencias/output');
const logsDir = path.resolve('data/evidencias/logs');

[uploadsDir, outputDir, logsDir].forEach(dir => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

// Configuração segura do Multer para upload em disco
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeName = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
    const randomSuffix = crypto.randomBytes(6).toString('hex');
    cb(null, `${safeName}_${Date.now()}_${randomSuffix}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: 150 * 1024 * 1024 // Suporte a PDFs grandes de até 150MB
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext !== '.pdf') {
      return cb(new Error('Apenas arquivos no formato PDF são aceitos.'));
    }
    cb(null, true);
  }
});

// Mapa de jobs em memória
const jobsMap = new Map<string, JobProcessamentoEvidencias>();

// 1. Rota de Upload do PDF Original do Kairos
router.post('/upload', (req: Request, res: Response) => {
  upload.single('arquivoPdf')(req, res, (err: any) => {
    if (err) {
      return res.status(400).json({
        success: false,
        message: err.message || 'Erro ao processar o arquivo enviado.'
      });
    }

    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Nenhum arquivo PDF foi enviado.' });
    }

    const fileId = path.basename(req.file.filename);
    return res.json({
      success: true,
      fileId,
      filename: req.file.originalname,
      size: req.file.size,
      path: req.file.path
    });
  });
});

// 2. Rota para Iniciar o Processamento Determinístico
router.post('/processar', async (req: Request, res: Response) => {
  try {
    const { fileId, ocorrencias: ocorrenciasCustom } = req.body;

    if (!fileId) {
      return res.status(400).json({ success: false, message: 'O identificador do arquivo (fileId) é obrigatório.' });
    }

    const filePath = path.join(uploadsDir, fileId);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, message: 'Arquivo original não localizado no servidor.' });
    }

    // Se nenhuma lista específica de ocorrências foi fornecida, utiliza as ocorrências existentes do banco de auditoria
    let ocorrenciasParaProcessar: Ocorrencia[] = [];
    if (Array.isArray(ocorrenciasCustom) && ocorrenciasCustom.length > 0) {
      ocorrenciasParaProcessar = ocorrenciasCustom;
    } else {
      ocorrenciasParaProcessar = dbInstance.getOcorrencias();
    }

    if (ocorrenciasParaProcessar.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Nenhuma ocorrência de auditoria disponível para confronto. Execute a auditoria previamente ou forneça ocorrências válidas.'
      });
    }

    // Mapa de apoio com PIS e Matrícula dos funcionários existentes
    const funcionarios = dbInstance.getFuncionarios();
    const funcMap = new Map<string, { pis?: string; matricula?: string }>();
    funcionarios.forEach(f => {
      funcMap.set(f.id, { pis: f.pis, matricula: f.matricula });
    });

    const jobId = `job_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

    // Estado inicial do Job
    const initialJob: JobProcessamentoEvidencias = {
      id: jobId,
      status: 'PROCESSANDO',
      mensagemStatus: 'Iniciando o processamento do relatório de ponto...',
      arquivoOriginalPath: filePath,
      estatisticas: {
        totalPaginas: 0,
        paginasProcessadas: 0,
        paginasComErro: 0,
        listaPaginasComErro: [],
        ocorrenciasAnalisadas: ocorrenciasParaProcessar.length,
        evidenciasLocalizadas: 0,
        evidenciasNaoLocalizadas: 0,
        necessitamRevisaoManual: 0,
        porcentagemConclusao: 0,
        tempoProcessamentoMs: 0,
        dataProcessamento: new Date().toISOString(),
        arquivoOriginalNome: fileId,
        tamanhoArquivoBytes: fs.statSync(filePath).size
      },
      itens: [],
      coresUtilizadas: [],
      criadoEm: new Date().toISOString(),
      atualizadoEm: new Date().toISOString()
    };

    jobsMap.set(jobId, initialJob);

    // Responde imediatamente ao cliente com o jobId para acompanhamento
    res.json({
      success: true,
      jobId,
      message: 'Processamento iniciado com sucesso.'
    });

    // Executa em segundo plano com atualização em tempo real do estado do job
    (async () => {
      try {
        const jobFinal = await EvidenciasProcessor.processar({
          jobId,
          arquivoOriginalPath: filePath,
          arquivoOriginalNome: fileId,
          ocorrencias: ocorrenciasParaProcessar,
          funcionariosMap: funcMap,
          maxDiasSemFolga: dbInstance.getParametrosAuditoria().maxDiasSemFolga,
          onProgress: (stats: EstatisticasProcessamento, msg: string) => {
            const current = jobsMap.get(jobId);
            if (current) {
              current.estatisticas = stats;
              current.mensagemStatus = msg;
              current.atualizadoEm = new Date().toISOString();
            }
          }
        });

        jobsMap.set(jobId, jobFinal);
      } catch (err: any) {
        console.error(`[Módulo de Evidências] Erro no job ${jobId}:`, err);
        const current = jobsMap.get(jobId);
        if (current) {
          current.status = 'FALHA_PROCESSAMENTO';
          current.mensagemStatus = `Falha no processamento: ${err?.message || err}`;
          current.erroFatal = err?.message || String(err);
          current.atualizadoEm = new Date().toISOString();
        }
      }
    })();

  } catch (err: any) {
    return res.status(500).json({ success: false, message: `Erro ao iniciar processamento: ${err?.message || err}` });
  }
});

// 3. Rota de Consulta de Status do Job
router.get('/status/:jobId', (req: Request, res: Response) => {
  const { jobId } = req.params;
  const job = jobsMap.get(jobId);

  if (!job) {
    // Tenta carregar do disco caso o servidor tenha reiniciado
    const logPath = path.join(logsDir, `job_${jobId}.json`);
    if (fs.existsSync(logPath)) {
      try {
        const diskJob = JSON.parse(fs.readFileSync(logPath, 'utf-8'));
        jobsMap.set(jobId, diskJob);
        return res.json({ success: true, job: diskJob });
      } catch (e) {}
    }
    return res.status(404).json({ success: false, message: 'Job de processamento não encontrado.' });
  }

  return res.json({
    success: true,
    job
  });
});

// 4. Rota de Download do PDF Evidenciado
router.get('/download/:jobId', (req: Request, res: Response) => {
  const { jobId } = req.params;
  const job = jobsMap.get(jobId);

  if (!job || !job.arquivoEvidenciadoPath) {
    const logPath = path.join(logsDir, `job_${jobId}.json`);
    if (fs.existsSync(logPath)) {
      try {
        const diskJob = JSON.parse(fs.readFileSync(logPath, 'utf-8'));
        if (diskJob.arquivoEvidenciadoPath && fs.existsSync(diskJob.arquivoEvidenciadoPath)) {
          return res.download(diskJob.arquivoEvidenciadoPath);
        }
      } catch (e) {}
    }
    return res.status(404).json({ success: false, message: 'Arquivo evidenciado não disponível.' });
  }

  if (!fs.existsSync(job.arquivoEvidenciadoPath)) {
    return res.status(404).json({ success: false, message: 'Arquivo físico evidenciado não encontrado no servidor.' });
  }

  const downloadFilename = `espelho_ponto_evidenciado_${job.estatisticas.arquivoOriginalNome}`;
  res.download(job.arquivoEvidenciadoPath, downloadFilename);
});

// 5. Rota de Relatório de Rastreabilidade em JSON
router.get('/relatorio/:jobId', (req: Request, res: Response) => {
  const { jobId } = req.params;
  const job = jobsMap.get(jobId);

  if (job) {
    return res.json({ success: true, relatorio: job });
  }

  const logPath = path.join(logsDir, `job_${jobId}.json`);
  if (fs.existsSync(logPath)) {
    try {
      const diskJob = JSON.parse(fs.readFileSync(logPath, 'utf-8'));
      return res.json({ success: true, relatorio: diskJob });
    } catch (e) {}
  }

  return res.status(404).json({ success: false, message: 'Relatório de rastreabilidade não encontrado.' });
});

router.use((err: any, _req: Request, res: Response, _next: any) => {
  console.error('[Evidências Error Handler]:', err);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Erro no servidor do módulo de evidências.'
  });
});

export const evidenciasRouter = router;
