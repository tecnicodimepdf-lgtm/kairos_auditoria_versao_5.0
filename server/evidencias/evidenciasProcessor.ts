/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Módulo de Evidências - Processador Principal de PDFs e Geração do Relatório Evidenciado
 */

import fs from 'fs';
import path from 'path';
import { PDFDocument, PDFPage, PDFFont, rgb, degrees, StandardFonts } from 'pdf-lib';
import { PDFParse } from 'pdf-parse';
import { Ocorrencia } from '../../src/types';
import {
  JobProcessamentoEvidencias,
  EvidenciaItemResultado,
  EstatisticasProcessamento,
  BoundingBoxEvidencia,
  IndicadoresAnalise
} from './evidenciasTypes';
import { CORES_EVIDENCIAS, mapearTipoOcorrenciaParaCor, ajustarCorAoParametro } from './evidenciasConfig';
import { rotuloSemFolgaCurto } from '../../src/types';
import {
  confrontarOcorrenciaComPDF,
  extrairCabecalhoFuncionario,
  normalizarTexto,
  PaginaAnalise,
  TextItemWithCoords
} from './evidenciasMatcher';

/**
 * Rótulos curtos (para a faixa de legenda impressa em CADA página do espelho,
 * sem tomar o espaço das colunas de marcação). O rótulo completo continua
 * disponível na página de legenda anexada ao final do documento.
 */
const LEGENDA_ROTULO_CURTO: Record<string, string> = {
  interjornada: 'Interjornada <11h',
  intrajornada: 'Intervalo insuf.',
  domingos_consecutivos: '2 domingos seguidos',
  domingo_excessivo: 'Domingo excessivo',
  jornada_excessiva: 'Jornada excessiva',
  marcacao_inconsistente: 'Marcação ímpar',
  sem_folga_7_dias: rotuloSemFolgaCurto(), // substituído pelo parâmetro vigente em desenharFaixaLegendaNaPagina
  padrao: 'Outras ocorrências'
};

/**
 * Grava uma faixa compacta com a legenda de cores diretamente na margem livre
 * de CADA página do espelho de ponto (além da página de legenda detalhada
 * anexada ao final), para que qualquer página, mesmo impressa isoladamente,
 * seja autoexplicativa quanto ao significado das cores utilizadas.
 *
 * A posição é calculada a partir da rotação da própria página (comum no
 * espelho de ponto Kairos, que é emitido em paisagem via /Rotate 90), de modo
 * que o texto apareça sempre na orientação normal de leitura para quem vê o
 * PDF renderizado, e dentro da margem já livre de conteúdo original.
 */
function desenharFaixaLegendaNaPagina(
  page: PDFPage,
  fontRegular: PDFFont,
  maxDiasSemFolga?: number
): void {
  const { width, height } = page.getSize();
  const rotacao = ((page.getRotation().angle % 360) + 360) % 360;

  const espessuraFaixa = 15;
  const margemBorda = 2;
  const tamanhoFonte = 5;
  const tamanhoAmostra = 5;
  const espacoEntreItens = 8;

  const itens = Object.values(CORES_EVIDENCIAS).map(cor => ({
    cor,
    rotulo: cor.id === 'sem_folga_7_dias'
      ? rotuloSemFolgaCurto(maxDiasSemFolga)
      : (LEGENDA_ROTULO_CURTO[cor.id] || cor.label)
  }));

  // Eixo "comprido" (onde os itens da legenda são distribuídos em sequência)
  // e eixo "curto" (espessura da faixa), de acordo com a rotação da página.
  let eixoComprido: number;
  let baseEixoCurto: number;
  let rotacaoTexto: number;

  switch (rotacao) {
    case 90:
      eixoComprido = height;
      baseEixoCurto = margemBorda;
      rotacaoTexto = 90;
      break;
    case 270:
      eixoComprido = height;
      baseEixoCurto = width - margemBorda - espessuraFaixa;
      rotacaoTexto = 270;
      break;
    case 180:
      eixoComprido = width;
      baseEixoCurto = height - margemBorda - espessuraFaixa;
      rotacaoTexto = 180;
      break;
    default:
      eixoComprido = width;
      baseEixoCurto = margemBorda;
      rotacaoTexto = 0;
      break;
  }

  // Para rotações de 180/270 o eixo comprido é percorrido em sentido inverso
  // (o texto, desenhado com `rotate`, avança na direção (cos, sin) do ângulo).
  const sentidoInverso = rotacao === 180 || rotacao === 270;
  const orientadoPorY = rotacao === 90 || rotacao === 270; // eixo comprido = Y

  // Centro da faixa no eixo curto e deslocamento da linha de base do texto.
  // O "topo" das letras aponta para (-1,0) em 90°, (+1,0) em 270°, (0,+1) em 0°
  // e (0,-1) em 180°; a linha de base fica meia altura de letra do centro.
  const centroCurto = baseEixoCurto + (espessuraFaixa - 2 * margemBorda) / 2;
  const meiaAlturaLetra = tamanhoFonte * 0.36;
  const baselineCurto = (rotacao === 90 || rotacao === 180)
    ? centroCurto + meiaAlturaLetra
    : centroCurto - meiaAlturaLetra;

  // Começa depois do logotipo DIMEP (canto do cabeçalho original)
  const inicioCursor = 62;
  let cursor = inicioCursor;
  const limite = eixoComprido - 8;

  for (const item of itens) {
    const textoCompleto = `${item.cor.corNome}: ${item.rotulo}`;
    const larguraTexto = fontRegular.widthOfTextAtSize(textoCompleto, tamanhoFonte);
    const larguraTotalItem = tamanhoAmostra + 3 + larguraTexto + espacoEntreItens;
    if (cursor + larguraTotalItem > limite) break;

    const pos = sentidoInverso ? eixoComprido - cursor : cursor;
    const dir = sentidoInverso ? -1 : 1;

    // Amostra de cor: quadrado centralizado na faixa
    const amostraLongoIni = sentidoInverso ? pos - tamanhoAmostra : pos;
    const amostraCurtoIni = centroCurto - tamanhoAmostra / 2;
    page.drawRectangle({
      x: orientadoPorY ? amostraCurtoIni : amostraLongoIni,
      y: orientadoPorY ? amostraLongoIni : amostraCurtoIni,
      width: tamanhoAmostra,
      height: tamanhoAmostra,
      color: rgb(item.cor.rgb[0], item.cor.rgb[1], item.cor.rgb[2]),
      opacity: 0.9
    });

    // Texto: começa logo após a amostra, ao longo do eixo comprido
    const textoLongo = pos + dir * (tamanhoAmostra + 3);
    page.drawText(textoCompleto, {
      x: orientadoPorY ? baselineCurto : textoLongo,
      y: orientadoPorY ? textoLongo : baselineCurto,
      size: tamanhoFonte,
      font: fontRegular,
      color: rgb(0.2, 0.2, 0.2),
      rotate: degrees(rotacaoTexto)
    });

    cursor += larguraTotalItem;
  }
}

/**
 * Calcula os indicadores de cobertura e qualidade da análise. Separa o que
 * está fora do escopo do documento (funcionário ausente / data fora do período)
 * das falhas reais, para que a taxa de localização seja significativa em
 * documentos grandes ou incompletos.
 */
function calcularIndicadoresAnalise(
  paginas: PaginaAnalise[],
  itens: EvidenciaItemResultado[],
  estatisticas: EstatisticasProcessamento
): IndicadoresAnalise {
  // Período coberto pelo documento (datas das linhas do espelho)
  let inicio = '';
  let fim = '';
  const reData = /(\d{2})\/(\d{2})\/(\d{4})\s*(?:seg|ter|qua|qui|sex|s[áa]b|dom)/gi;
  for (const pag of paginas) {
    reData.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = reData.exec(pag.textoCompleto)) !== null) {
      const iso = `${m[3]}-${m[2]}-${m[1]}`;
      if (!inicio || iso < inicio) inicio = iso;
      if (!fim || iso > fim) fim = iso;
    }
  }

  const nomesDocumento = paginas
    .map(p => p.cabecalho?.nome?.trim())
    .filter((n): n is string => !!n);
  const nomesDistintos = new Set(nomesDocumento.map(n => normalizarTexto(n)));

  let ausentes = 0;
  let foraPeriodo = 0;
  const funcionariosAusentes = new Set<string>();
  for (const it of itens) {
    if (it.categoria === 'FUNCIONARIO_AUSENTE_NO_DOCUMENTO') {
      ausentes++;
      funcionariosAusentes.add((it.funcionarioNome || '').replace(/\s+/g, ' ').trim());
    } else if (it.categoria === 'DATA_FORA_DO_PERIODO') {
      foraPeriodo++;
    }
  }

  const analisadas = itens.length;
  const foraEscopo = ausentes + foraPeriodo;
  const elegiveis = Math.max(0, analisadas - foraEscopo);
  const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : 0);

  const alertas: string[] = [];
  if (funcionariosAusentes.size > 0) {
    alertas.push(
      `${funcionariosAusentes.size} funcionário(s) da auditoria (${ausentes} ocorrência(s)) não constam no documento enviado. ` +
      `O documento cobre ${nomesDistintos.size} funcionário(s)` +
      (nomesDocumento.length ? `; primeira página: "${nomesDocumento[0]}", última página: "${nomesDocumento[nomesDocumento.length - 1]}". ` : '. ') +
      'Se o espelho deveria incluir todos, gere o relatório completo no Kairos e reenvie.'
    );
  }
  if (foraPeriodo > 0) {
    alertas.push(
      `${foraPeriodo} ocorrência(s) têm data fora do período do documento` +
      (inicio && fim ? ` (${inicio.split('-').reverse().join('/')} a ${fim.split('-').reverse().join('/')})` : '') +
      '. Emita o espelho até a data da auditoria para evidenciá-las.'
    );
  }
  if (estatisticas.necessitamRevisaoManual > 0) {
    alertas.push(`${estatisticas.necessitamRevisaoManual} ocorrência(s) ambíguas (possíveis homônimos) exigem conferência manual.`);
  }

  return {
    ocorrenciasForaDoEscopo: foraEscopo,
    funcionarioAusenteNoDocumento: ausentes,
    dataForaDoPeriodo: foraPeriodo,
    ocorrenciasElegiveis: elegiveis,
    taxaLocalizacaoElegiveisPct: pct(estatisticas.evidenciasLocalizadas, elegiveis),
    taxaLocalizacaoGeralPct: pct(estatisticas.evidenciasLocalizadas, analisadas),
    funcionariosDistintosNoDocumento: nomesDistintos.size,
    funcionariosAusentesDistintos: funcionariosAusentes.size,
    listaFuncionariosAusentes: Array.from(funcionariosAusentes).sort(),
    periodoDocumento: inicio && fim ? { inicio, fim } : undefined,
    primeiroFuncionarioDocumento: nomesDocumento[0],
    ultimoFuncionarioDocumento: nomesDocumento[nomesDocumento.length - 1],
    alertas
  };
}

export interface ProcessamentoOptions {
  jobId: string;
  arquivoOriginalPath: string;
  arquivoOriginalNome: string;
  ocorrencias: Ocorrencia[];
  funcionariosMap?: Map<string, { pis?: string; matricula?: string }>;
  onProgress?: (estatisticas: EstatisticasProcessamento, mensagem: string) => void;
  /** Parâmetro de auditoria vigente (máx. de dias seguidos sem folga). Padrão: 6. */
  maxDiasSemFolga?: number;
}

export class EvidenciasProcessor {
  /**
   * Processa o documento integralmente, garantindo preservação do original,
   * validação estrita de páginas e geração da cópia evidenciada com legenda por linhas.
   */
  public static async processar(options: ProcessamentoOptions): Promise<JobProcessamentoEvidencias> {
    const t0 = performance.now();
    const {
      jobId,
      arquivoOriginalPath,
      arquivoOriginalNome,
      ocorrencias,
      funcionariosMap = new Map(),
      onProgress
    } = options;

    if (!fs.existsSync(arquivoOriginalPath)) {
      throw new Error(`Arquivo original não encontrado no caminho: ${arquivoOriginalPath}`);
    }

    const originalBuffer = fs.readFileSync(arquivoOriginalPath);
    const tamanhoArquivoBytes = originalBuffer.length;

    // Garante que o parser use uma cópia independente de Buffer para nunca afetar o original
    const bufferParaParser = Buffer.from(originalBuffer);
    const parser: any = new PDFParse({ data: bufferParaParser });

    try {
      await parser.load();
    } catch (err: any) {
      throw new Error(`Falha ao ler a estrutura do PDF enviado: ${err?.message || err}`);
    }

    const docParser = parser.doc;
    if (!docParser || typeof docParser.numPages !== 'number') {
      throw new Error('Não foi possível determinar o número de páginas do documento PDF.');
    }

    const totalPaginas = docParser.numPages;
    if (totalPaginas === 0) {
      throw new Error('O arquivo PDF enviado não possui páginas.');
    }

    const estatisticas: EstatisticasProcessamento = {
      totalPaginas,
      paginasProcessadas: 0,
      paginasComErro: 0,
      listaPaginasComErro: [],
      ocorrenciasAnalisadas: ocorrencias.length,
      evidenciasLocalizadas: 0,
      evidenciasNaoLocalizadas: 0,
      necessitamRevisaoManual: 0,
      porcentagemConclusao: 0,
      tempoProcessamentoMs: 0,
      dataProcessamento: new Date().toISOString(),
      arquivoOriginalNome,
      tamanhoArquivoBytes
    };

    onProgress?.(estatisticas, `Iniciando extração e análise estruturada de ${totalPaginas} páginas...`);

    // 1. Extração estruturada de texto página a página
    const paginasAnalise: PaginaAnalise[] = [];
    let totalCaracteresExtraidos = 0;

    for (let p = 1; p <= totalPaginas; p++) {
      try {
        const pageObj = await docParser.getPage(p);
        const textContent = await pageObj.getTextContent();
        
        const itens: TextItemWithCoords[] = [];
        let textoPagina = '';

        if (textContent && Array.isArray(textContent.items)) {
          for (const item of textContent.items as any[]) {
            const str = item.str || '';
            textoPagina += str + ' ';
            totalCaracteresExtraidos += str.trim().length;

            const transform = item.transform || [1, 0, 0, 1, 0, 0];
            itens.push({
              str,
              x: transform[4] || 0,
              y: transform[5] || 0,
              width: item.width || 0,
              height: item.height || 0,
              transform
            });
          }
        }

        const cabecalho = extrairCabecalhoFuncionario(itens);

        paginasAnalise.push({
          numeroPagina: p,
          textoCompleto: textoPagina,
          itens,
          cabecalho
        });

        estatisticas.paginasProcessadas++;
      } catch (pageErr: any) {
        estatisticas.paginasComErro++;
        estatisticas.listaPaginasComErro.push({
          pagina: p,
          erro: pageErr?.message || 'Erro desconhecido ao ler página'
        });
      }

      estatisticas.porcentagemConclusao = Math.floor((p / totalPaginas) * 45); // 0 a 45% na leitura
      if (p % 10 === 0 || p === totalPaginas) {
        onProgress?.(estatisticas, `Lendo páginas: ${p}/${totalPaginas} concluídas.`);
      }
    }

    // Regra Obrigatória: Nenhuma página pode ser ignorada
    if (estatisticas.paginasProcessadas + estatisticas.paginasComErro !== totalPaginas) {
      throw new Error(
        `Inconsistência crítica de cobertura: Total de páginas (${totalPaginas}) difere das processadas (${estatisticas.paginasProcessadas}) + erros (${estatisticas.paginasComErro}). O processamento foi cancelado.`
      );
    }

    // Regra de Validação de Camada de Texto: se o PDF for imagem digitalizada pura
    if (totalCaracteresExtraidos < 20 && totalPaginas > 0) {
      throw new Error(
        'O documento PDF enviado é uma imagem digitalizada sem camada de texto pesquisável (vetorial). O Módulo de Evidências exige o espelho de ponto original gerado pelo DIMEP Kairos.'
      );
    }

    onProgress?.(estatisticas, 'Confrontando ocorrências com as linhas do espelho de ponto...');

    // 2. Confronto determinístico de cada ocorrência
    const resultadosItens: EvidenciaItemResultado[] = [];
    const tiposCoresEmUso = new Set<string>();

    const cachePaginasPorFuncionario = new Map<string, PaginaAnalise[]>();

    let idx = 0;
    for (const oc of ocorrencias) {
      idx++;
      const funcInfo = oc.funcionarioId ? funcionariosMap.get(oc.funcionarioId) : undefined;
      const pisOuMatr = funcInfo?.pis || funcInfo?.matricula;

      const res = confrontarOcorrenciaComPDF(oc, paginasAnalise, pisOuMatr, cachePaginasPorFuncionario);
      resultadosItens.push(res);

      if (res.status === 'LOCALIZADA') {
        estatisticas.evidenciasLocalizadas++;
        if (res.corUtilizada) {
          tiposCoresEmUso.add(res.tipo);
        }
      } else if (res.status === 'NECESSITA_REVISAO') {
        estatisticas.necessitamRevisaoManual++;
      } else {
        estatisticas.evidenciasNaoLocalizadas++;
      }

      estatisticas.porcentagemConclusao = 45 + Math.floor((idx / ocorrencias.length) * 35); // 45 a 80% no confronto
    }

    // 2.1. Indicadores de qualidade da análise (cobertura do documento x auditoria)
    estatisticas.indicadores = calcularIndicadoresAnalise(paginasAnalise, resultadosItens, estatisticas);

    onProgress?.(estatisticas, 'Gerando cópia evidenciada com destaque por linhas...');

    // 3. Aplicação das marcações translúcidas na CÓPIA do PDF via pdf-lib
    // NUNCA modifica o original! Cria cópia a partir do buffer original
    const bufferParaEscrita = Buffer.from(originalBuffer);
    const pdfDocCopia = await PDFDocument.load(bufferParaEscrita);
    const fontHelvetica = await pdfDocCopia.embedFont(StandardFonts.Helvetica);
    const fontHelveticaBold = await pdfDocCopia.embedFont(StandardFonts.HelveticaBold);

    const totalPaginasCopia = pdfDocCopia.getPageCount();

    // Agrupa as evidências localizadas por (página, coordenada da linha)
    // Isso garante que se houver mais de uma ocorrência no mesmo dia, a linha seja
    // subdividida em faixas com as cores de cada ocorrência conforme a legenda.
    interface LinhaDestaquePDF {
      pagina: number;
      box: BoundingBoxEvidencia;
      cores: Array<[number, number, number]>;
    }

    const linhasDestaqueMap = new Map<string, LinhaDestaquePDF>();

    for (const item of resultadosItens) {
      if (
        item.status === 'LOCALIZADA' &&
        Array.isArray(item.boundingBoxes) &&
        item.boundingBoxes.length > 0 &&
        item.corUtilizada
      ) {
        const rgbCor = item.corUtilizada.rgb;
        for (const box of item.boundingBoxes) {
          // Identificador da linha na página
          const chaveLinha = `${box.pagina}_${Math.round(box.x)}_${Math.round(box.y)}`;
          if (!linhasDestaqueMap.has(chaveLinha)) {
            linhasDestaqueMap.set(chaveLinha, {
              pagina: box.pagina,
              box,
              cores: []
            });
          }
          linhasDestaqueMap.get(chaveLinha)!.cores.push(rgbCor);
        }
      }
    }

    // Desenha os retângulos de destaque por linha
    for (const [, linha] of linhasDestaqueMap.entries()) {
      const pageIndex = linha.pagina - 1; // 0-indexado
      if (pageIndex >= 0 && pageIndex < totalPaginasCopia) {
        const page = pdfDocCopia.getPage(pageIndex);
        const box = linha.box;
        const n = Math.max(1, linha.cores.length);

        // Se a altura for significativamente maior que a largura (documento rotacionado 90° landscape),
        // a linha corre ao longo do eixo Y e sua espessura é ao longo do eixo X.
        const isRotacionado = box.altura > box.largura;

        if (isRotacionado) {
          const stripeW = box.largura / n;
          for (let i = 0; i < n; i++) {
            const [r, g, b] = linha.cores[i];
            page.drawRectangle({
              x: Math.max(0, box.x + i * stripeW),
              y: Math.max(0, box.y),
              width: stripeW,
              height: box.altura,
              color: rgb(r, g, b),
              opacity: 0.38
            });
          }
        } else {
          // Retrato normal: a linha corre ao longo de X e sua espessura é em Y
          const stripeH = box.altura / n;
          for (let i = 0; i < n; i++) {
            const [r, g, b] = linha.cores[i];
            page.drawRectangle({
              x: Math.max(0, box.x),
              y: Math.max(0, box.y + i * stripeH),
              width: box.largura,
              height: stripeH,
              color: rgb(r, g, b),
              opacity: 0.38
            });
          }
        }
      }
    }

    onProgress?.(estatisticas, 'Gravando a legenda de cores em cada página do relatório...');

    // 3.5. Grava uma faixa compacta com a legenda de cores na margem livre de
    // TODAS as páginas do relatório (não apenas na página de resumo anexada
    // ao final), para que cada página seja autoexplicativa quanto ao
    // significado das cores, mesmo se impressa ou compartilhada isoladamente.
    for (let p = 0; p < totalPaginasCopia; p++) {
      const page = pdfDocCopia.getPage(p);
      try {
        desenharFaixaLegendaNaPagina(page, fontHelvetica, options.maxDiasSemFolga);
      } catch (legendaErr: any) {
        // Nunca interrompe o processamento por falha ao desenhar a legenda de
        // uma página específica; a marcação principal (destaques) já foi
        // aplicada e o restante do documento deve seguir sendo gerado.
        estatisticas.paginasComErro++;
        estatisticas.listaPaginasComErro.push({
          pagina: p + 1,
          erro: `Falha ao gravar a faixa de legenda: ${legendaErr?.message || legendaErr}`
        });
      }
    }

    onProgress?.(estatisticas, 'Adicionando página de legenda e relatório de rastreabilidade...');

    // 4. Anexar Página Oficial de Legenda ao final do documento evidenciado
    const legendPage = pdfDocCopia.addPage([595.28, 841.89]); // Formato A4 padrão
    const { width: legWidth, height: legHeight } = legendPage.getSize();

    // Cabeçalho da Legenda
    legendPage.drawRectangle({
      x: 30,
      y: legHeight - 75,
      width: legWidth - 60,
      height: 45,
      color: rgb(0.024, 0.306, 0.231), // Brand primary #064e3b
      opacity: 1
    });

    legendPage.drawText('LEGENDA DE EVIDÊNCIAS DA AUDITORIA TRABALHISTA', {
      x: 45,
      y: legHeight - 50,
      size: 13,
      font: fontHelveticaBold,
      color: rgb(1, 1, 1)
    });

    legendPage.drawText('Documento evidenciado gerado automaticamente sobre o espelho de ponto DIMEP Kairos', {
      x: 45,
      y: legHeight - 65,
      size: 8.5,
      font: fontHelvetica,
      color: rgb(0.8, 0.95, 0.88)
    });

    // Bloco de Cores e Significados
    let yPos = legHeight - 110;

    legendPage.drawText('Cores utilizadas para destaque visual das linhas apuradas no espelho de ponto:', {
      x: 40,
      y: yPos,
      size: 10,
      font: fontHelveticaBold,
      color: rgb(0.1, 0.1, 0.1)
    });

    yPos -= 25;

    // Lista de todas as cores configuradas
    const coresParaExibir = Object.values(CORES_EVIDENCIAS).map(c => ajustarCorAoParametro(c, options.maxDiasSemFolga));
    for (const corCfg of coresParaExibir) {
      // Amostra de cor (retângulo preenchido)
      legendPage.drawRectangle({
        x: 40,
        y: yPos - 3,
        width: 22,
        height: 14,
        color: rgb(corCfg.rgb[0], corCfg.rgb[1], corCfg.rgb[2]),
        opacity: 0.85
      });

      legendPage.drawText(`${corCfg.corNome} — ${corCfg.label}`, {
        x: 72,
        y: yPos,
        size: 10,
        font: fontHelvetica,
        color: rgb(0.15, 0.15, 0.15)
      });

      yPos -= 24;
    }

    // Bloco de Auditoria do Processamento (Rastreabilidade)
    yPos -= 20;
    legendPage.drawLine({
      start: { x: 40, y: yPos },
      end: { x: legWidth - 40, y: yPos },
      thickness: 1,
      color: rgb(0.8, 0.8, 0.8)
    });

    yPos -= 25;

    legendPage.drawText('RESUMO DA COBERTURA E RASTREABILIDADE DO PROCESSAMENTO', {
      x: 40,
      y: yPos,
      size: 11,
      font: fontHelveticaBold,
      color: rgb(0.024, 0.306, 0.231)
    });

    yPos -= 22;

    const linhasResumo = [
      `Arquivo original: ${arquivoOriginalNome} (${(tamanhoArquivoBytes / 1024).toFixed(1)} KB)`,
      `Total de páginas do documento: ${estatisticas.totalPaginas}`,
      `Páginas processadas integralmente: ${estatisticas.paginasProcessadas}`,
      `Páginas com erro: ${estatisticas.paginasComErro}`,
      `Ocorrências da auditoria confrontadas: ${estatisticas.ocorrenciasAnalisadas}`,
      `Evidências localizadas e destacadas por linhas: ${estatisticas.evidenciasLocalizadas}`,
      `Evidências não localizadas: ${estatisticas.evidenciasNaoLocalizadas} (funcionário ausente do documento: ${estatisticas.indicadores?.funcionarioAusenteNoDocumento ?? 0}; data fora do período: ${estatisticas.indicadores?.dataForaDoPeriodo ?? 0})`,
      `Ocorrências que necessitam de revisão manual: ${estatisticas.necessitamRevisaoManual}`,
      `Taxa de localização sobre as ocorrências cobertas pelo documento: ${estatisticas.indicadores?.taxaLocalizacaoElegiveisPct ?? 0}% (${estatisticas.evidenciasLocalizadas} de ${estatisticas.indicadores?.ocorrenciasElegiveis ?? 0})`,
      `Data/Hora do processamento: ${new Date().toLocaleString('pt-BR')}`
    ];

    for (const linha of linhasResumo) {
      legendPage.drawText(`• ${linha}`, {
        x: 45,
        y: yPos,
        size: 9.5,
        font: fontHelvetica,
        color: rgb(0.2, 0.2, 0.2)
      });
      yPos -= 18;
    }

    // Pontos de atenção da análise (cobertura do documento x auditoria)
    const alertasAnalise = estatisticas.indicadores?.alertas || [];
    if (alertasAnalise.length > 0) {
      yPos -= 8;
      legendPage.drawText('PONTOS DE ATENÇÃO', {
        x: 45,
        y: yPos,
        size: 9.5,
        font: fontHelveticaBold,
        color: rgb(0.6, 0.25, 0.02)
      });
      yPos -= 15;
      const larguraMax = legWidth - 100;
      for (const alerta of alertasAnalise) {
        // Quebra de linha por largura real do texto
        const palavras = `! ${alerta}`.split(' ');
        let linhaAtual = '';
        const linhasQuebradas: string[] = [];
        for (const palavra of palavras) {
          const tentativa = linhaAtual ? `${linhaAtual} ${palavra}` : palavra;
          if (fontHelvetica.widthOfTextAtSize(tentativa, 8.5) > larguraMax && linhaAtual) {
            linhasQuebradas.push(linhaAtual);
            linhaAtual = palavra;
          } else {
            linhaAtual = tentativa;
          }
        }
        if (linhaAtual) linhasQuebradas.push(linhaAtual);
        for (const l of linhasQuebradas) {
          legendPage.drawText(l, { x: 45, y: yPos, size: 8.5, font: fontHelvetica, color: rgb(0.3, 0.3, 0.3) });
          yPos -= 11.5;
        }
        yPos -= 4;
      }
    }

    // Nota de Preservação e Rastreabilidade
    yPos -= 20;
    legendPage.drawRectangle({
      x: 40,
      y: yPos - 35,
      width: legWidth - 80,
      height: 45,
      color: rgb(0.95, 0.97, 0.98),
      borderWidth: 1,
      borderColor: rgb(0.8, 0.88, 0.95)
    });

    legendPage.drawText('NOTA DE INTEGRIDADE: O arquivo original fornecido pelo usuário foi preservado sem qualquer alteração.', {
      x: 50,
      y: yPos - 12,
      size: 7.5,
      font: fontHelveticaBold,
      color: rgb(0.1, 0.25, 0.4)
    });

    legendPage.drawText('As marcações visuais foram adicionadas por linhas como camada translúcida preservando a tipografia e legibilidade das informações.', {
      x: 50,
      y: yPos - 26,
      size: 7.5,
      font: fontHelvetica,
      color: rgb(0.3, 0.35, 0.4)
    });

    // 5. Salva o novo arquivo evidenciado em diretório isolado
    const outputDir = path.resolve('data/evidencias/output');
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    const arquivoEvidenciadoNome = `evidenciado_${path.basename(arquivoOriginalNome, '.pdf')}_${Date.now()}.pdf`;
    const arquivoEvidenciadoPath = path.join(outputDir, arquivoEvidenciadoNome);

    const pdfEvidenciadoBytes = await pdfDocCopia.save();
    fs.writeFileSync(arquivoEvidenciadoPath, Buffer.from(pdfEvidenciadoBytes));

    const tempoProcessamentoMs = Math.round(performance.now() - t0);
    estatisticas.tempoProcessamentoMs = tempoProcessamentoMs;
    estatisticas.porcentagemConclusao = 100;

    let finalStatus: JobProcessamentoEvidencias['status'] = 'CONCLUIDO';
    if (estatisticas.paginasComErro > 0) {
      finalStatus = 'CONCLUIDO_COM_ERROS';
    } else if (estatisticas.necessitamRevisaoManual > 0) {
      finalStatus = 'CONCLUIDO_COM_REVISOES';
    }

    const jobCompleto: JobProcessamentoEvidencias = {
      id: jobId,
      status: finalStatus,
      mensagemStatus: `Processamento concluído em ${(tempoProcessamentoMs / 1000).toFixed(1)}s com ${estatisticas.evidenciasLocalizadas} evidências destacadas por linhas.`,
      arquivoOriginalPath,
      arquivoEvidenciadoPath,
      estatisticas,
      itens: resultadosItens,
      coresUtilizadas: Array.from(tiposCoresEmUso).map(tipo => {
        const c = ajustarCorAoParametro(mapearTipoOcorrenciaParaCor(tipo), options.maxDiasSemFolga);
        return {
          tipo,
          label: c.label,
          corNome: c.corNome,
          hex: c.hex
        };
      }),
      criadoEm: estatisticas.dataProcessamento,
      atualizadoEm: new Date().toISOString()
    };

    // Salva o relatório de rastreabilidade em JSON para auditoria do processo
    const logsDir = path.resolve('data/evidencias/logs');
    if (!fs.existsSync(logsDir)) {
      fs.mkdirSync(logsDir, { recursive: true });
    }
    fs.writeFileSync(
      path.join(logsDir, `job_${jobId}.json`),
      JSON.stringify(jobCompleto, null, 2),
      'utf-8'
    );

    onProgress?.(estatisticas, jobCompleto.mensagemStatus);

    return jobCompleto;
  }
}
