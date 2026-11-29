/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Módulo de Evidências - Motor Determinístico de Confronto e Correspondência Linha a Linha
 */

import { Ocorrencia } from '../../src/types';
import { EvidenciaItemResultado, BoundingBoxEvidencia } from './evidenciasTypes';
import { mapearTipoOcorrenciaParaCor } from './evidenciasConfig';

export interface TextItemWithCoords {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  transform?: number[];
}

export interface FuncionarioCabecalhoPagina {
  nome?: string;
  matricula?: string;
  pis?: string;
  cpf?: string;
}

export interface PaginaAnalise {
  numeroPagina: number; // 1-indexado
  textoCompleto: string;
  itens: TextItemWithCoords[];
  cabecalho?: FuncionarioCabecalhoPagina;
}

/**
 * Normaliza strings para comparação robusta (sem acentos, maiúsculas e espaços colapsados)
 */
export function normalizarTexto(txt: string | undefined | null): string {
  if (!txt) return '';
  return txt
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extrai variações de formato de data (ex: '2026-08-15' -> ['15/08/2026', '15/08', '15-08-2026'])
 */
export function obterVariacoesData(dataISO: string): string[] {
  if (!dataISO) return [];
  const variacoes: string[] = [];
  
  if (dataISO.includes('-')) {
    const partes = dataISO.substring(0, 10).split('-');
    if (partes.length === 3) {
      const [ano, mes, dia] = partes;
      variacoes.push(`${dia}/${mes}/${ano}`);
      variacoes.push(`${dia}/${mes}`);
      variacoes.push(`${dia}-${mes}-${ano}`);
      variacoes.push(`${ano}-${mes}-${dia}`);
    }
  } else if (dataISO.includes('/')) {
    const partes = dataISO.substring(0, 10).split('/');
    if (partes.length === 3) {
      const [dia, mes, ano] = partes;
      variacoes.push(`${dia}/${mes}/${ano}`);
      variacoes.push(`${dia}/${mes}`);
    }
  }

  return Array.from(new Set(variacoes));
}

/**
 * Extrai os dados do cabeçalho do funcionário da página (Nome, Matrícula, PIS, CPF)
 */
export function extrairCabecalhoFuncionario(items: TextItemWithCoords[]): FuncionarioCabecalhoPagina {
  let nome = '';
  let matricula = '';
  let pis = '';
  let cpf = '';

  for (let i = 0; i < items.length; i++) {
    const s = items[i].str || '';

    // Extração do Nome
    if (s.includes('Nome:')) {
      const parts: string[] = [];
      for (let j = i + 1; j < Math.min(i + 8, items.length); j++) {
        const nextStr = (items[j].str || '').trim();
        if (
          nextStr.includes('Matrícula:') ||
          nextStr.includes('Cargo:') ||
          nextStr.includes('PIS:') ||
          nextStr.includes('Endereço:') ||
          nextStr.includes('Data') ||
          nextStr.includes('CPF:')
        ) {
          break;
        }
        if (nextStr) parts.push(nextStr);
      }
      nome = parts.join(' ').trim();
    }

    // Extração da Matrícula
    if (s.includes('Matrícula:')) {
      for (let j = i + 1; j < Math.min(i + 5, items.length); j++) {
        const nextStr = (items[j].str || '').trim();
        if (nextStr && !nextStr.includes('Cargo:') && !nextStr.includes('PIS:')) {
          matricula = nextStr;
          break;
        }
      }
    }

    // Extração do PIS
    if (s.includes('PIS:')) {
      for (let j = i + 1; j < Math.min(i + 5, items.length); j++) {
        const nextStr = (items[j].str || '').trim();
        if (nextStr) {
          pis = nextStr.replace(/\D/g, '');
          break;
        }
      }
    }

    // Extração do CPF
    if (s.includes('CPF:') && !s.includes('CNPJ')) {
      for (let j = i + 1; j < Math.min(i + 5, items.length); j++) {
        const nextStr = (items[j].str || '').trim();
        if (nextStr) {
          cpf = nextStr.replace(/\D/g, '');
          break;
        }
      }
    }
  }

  return { nome, matricula, pis, cpf };
}

/**
 * Extrai palavras significativas do nome (ignorando preposições comuns)
 */
function extrairPalavrasNome(nome: string): string[] {
  const ignorar = new Set(['DE', 'DA', 'DO', 'DOS', 'DAS', 'E']);
  return normalizarTexto(nome)
    .split(' ')
    .filter(w => w.length > 1 && !ignorar.has(w));
}

/**
 * Valida se um funcionário de ocorrência pertence a uma determinada página
 */
function paginaPertenceAoFuncionario(
  pagina: PaginaAnalise,
  nomeFuncionario: string,
  pisOuMatricula?: string
): boolean {
  const nomeFuncNorm = normalizarTexto(nomeFuncionario);
  const pisMatrDigitos = (pisOuMatricula || '').replace(/\D/g, '');

  const cab = pagina.cabecalho || extrairCabecalhoFuncionario(pagina.itens);

  // 1. Verificação por PIS (se disponível)
  // IMPORTANTE: o PIS/PASEP tem 11 dígitos. Exigimos um comprimento mínimo real de
  // PIS (>=8) em AMBOS os lados antes de comparar — caso contrário, uma matrícula
  // curta (ex.: "3", "18", "45") usada aqui por engano seria comparada por
  // substring contra qualquer PIS de 11 dígitos que contenha aquele dígito em
  // qualquer posição, gerando falsos positivos em praticamente todas as páginas
  // do documento (ambiguidade e atribuição de evidências ao funcionário errado).
  if (pisMatrDigitos && pisMatrDigitos.length >= 8 && cab.pis && cab.pis.length >= 8) {
    const pisA = pisMatrDigitos.replace(/^0+/, '');
    const pisB = cab.pis.replace(/^0+/, '');
    if (pisA === pisB) {
      return true;
    }
  }

  // 2. Verificação por Matrícula
  if (pisOuMatricula && cab.matricula) {
    const matrNorm = normalizarTexto(pisOuMatricula);
    const cabMatrNorm = normalizarTexto(cab.matricula);
    if (matrNorm === cabMatrNorm) {
      return true;
    }
  }

  // 3. Verificação por Nome no cabeçalho estruturado da página
  if (cab.nome) {
    const cabNomeNorm = normalizarTexto(cab.nome);
    let nomeCoincide = cabNomeNorm === nomeFuncNorm;

    if (!nomeCoincide) {
      const wordsFunc = extrairPalavrasNome(nomeFuncionario);
      const wordsCab = extrairPalavrasNome(cab.nome);

      if (wordsFunc.length > 0 && wordsCab.length > 0) {
        const todosEmCab = wordsFunc.every(w => wordsCab.includes(w));
        const todosEmFunc = wordsCab.every(w => wordsFunc.includes(w));
        nomeCoincide = todosEmCab || todosEmFunc;
      }
    }

    if (!nomeCoincide) {
      // Se o cabeçalho possui nome estruturado e não coincidiu, não pertence a esta página
      return false;
    }

    // Desempate de homônimos: quando o nome coincide, mas a matrícula informada
    // pela auditoria (identificador curto, não PIS) é diferente da matrícula
    // impressa na página, trata-se de OUTRA pessoa com o mesmo nome.
    if (pisMatrDigitos && pisMatrDigitos.length < 8 && cab.matricula) {
      const matrPagina = normalizarTexto(cab.matricula).replace(/[^A-Z0-9]/g, '').replace(/^0+/, '');
      const matrOcorrencia = normalizarTexto(pisOuMatricula).replace(/[^A-Z0-9]/g, '').replace(/^0+/, '');
      if (matrPagina && matrOcorrencia && matrPagina !== matrOcorrencia) {
        return false;
      }
    }

    return true;
  }

  // 4. Fallback no texto geral da página APENAS se não houver cabeçalho 'Nome:' detectado
  if (nomeFuncNorm) {
    const textoPagNorm = normalizarTexto(pagina.textoCompleto);
    // Verifica se o nome completo exato aparece no texto
    if (textoPagNorm.includes(nomeFuncNorm)) {
      return true;
    }

    const words = extrairPalavrasNome(nomeFuncionario);
    if (words.length >= 2) {
      const todasPalavrasPresentes = words.every(w => {
        const regex = new RegExp(`\\b${w}\\b`, 'i');
        return regex.test(textoPagNorm);
      });
      if (todasPalavrasPresentes) {
        return true;
      }
    }
  }

  return false;
}

export interface LinhaDataDetectada {
  itemData: TextItemWithCoords;
  itensLinha: TextItemWithCoords[];
  boundingBox: BoundingBoxEvidencia;
  resumoLinhaTexto: string;
}

/**
 * Localiza a linha correspondente à data da ocorrência na página do funcionário
 * e calcula a caixa delimitadora completa da linha ("por linhas").
 */
export function localizarLinhaDataNaPagina(
  pagina: PaginaAnalise,
  dataISO: string
): LinhaDataDetectada | null {
  const variacoes = obterVariacoesData(dataISO);
  if (variacoes.length === 0) return null;

  // Busca item de texto que represente a data dentro da tabela
  // Evita datas de cabeçalho de geração (ex: '25/09/2026 - 13:19' ou 'Período: 25/08/2026')
  let dateItem = pagina.itens.find(it => {
    if (!it.str) return false;
    const itemNorm = normalizarTexto(it.str);
    const temData = variacoes.some(v => itemNorm.includes(normalizarTexto(v)));
    if (!temData) return false;

    // Ignora linhas que são claramente cabeçalho ou rodapé administrativo
    if (/periodo|emissao|admissao|demissao|gerado|pagina|nascimento/i.test(itemNorm)) {
      return false;
    }

    const t = it.transform || [1, 0, 0, 1, it.x || 0, it.y || 0];
    const a = t[0], b = t[1], e = t[4], f = t[5];
    const isVertical = Math.abs(b) > Math.abs(a);

    if (isVertical) {
      // Documento rotacionado 90° (Landscape Kairos):
      if (e >= 60 && f <= 160) {
        return true;
      }
    } else {
      // Documento retrato padrão (0°):
      if (e <= 200 && f >= 30 && f <= 780) {
        return true;
      }
    }

    // Se houver dia da semana junto à data (ex: '25/08/2026 TER'), confirma que é linha de tabela
    if (/ter|qua|qui|sex|sab|dom|seg/i.test(it.str)) {
      return true;
    }

    // Se for mock simples de teste onde e e f são válidos
    if (!it.transform && it.x !== undefined && it.y !== undefined) {
      return true;
    }

    return false;
  });

  // Fallback permissivo: qualquer item que contenha a data e não seja cabeçalho/metadado
  if (!dateItem) {
    dateItem = pagina.itens.find(it => {
      if (!it.str) return false;
      const itemNorm = normalizarTexto(it.str);
      const temData = variacoes.some(v => itemNorm.includes(normalizarTexto(v)));
      if (!temData) return false;
      if (/periodo|emissao|admissao|demissao|gerado|pagina|nascimento/i.test(itemNorm)) {
        return false;
      }
      return true;
    });
  }

  if (!dateItem) {
    return null;
  }

  const t = dateItem.transform || [1, 0, 0, 1, dateItem.x || 0, dateItem.y || 0];
  const a = t[0], b = t[1], e = t[4], f = t[5];
  const isVertical = Math.abs(b) > Math.abs(a);

  if (isVertical) {
    // 1. Orientação Vertical / Rotacionada (Landscape em coordenadas PDF)
    // Coordenada da linha é indexada ao longo do eixo X (e = transform[4])
    const itensLinha = pagina.itens.filter(it => {
      if (!it.str || !it.str.trim()) return false;
      const itTransform = it.transform || [1, 0, 0, 1, it.x || 0, it.y || 0];
      return Math.abs(itTransform[4] - e) < 3.5;
    });

    let minY = Infinity;
    let maxY = -Infinity;
    for (const it of itensLinha) {
      const itTransform = it.transform || [1, 0, 0, 1, it.x || 0, it.y || 0];
      const y0 = itTransform[5];
      const y1 = itTransform[5] + (it.width || 0);
      if (y0 < minY) minY = y0;
      if (y1 > maxY) maxY = y1;
    }

    // Delimitação da linha completa da tabela
    const rowX = e - 8.5; // Cobre da base até a altura da fonte
    const rowW = 10.5;    // Altura da linha no espelho de ponto (~11 pt)
    const rowY = Math.max(8, minY === Infinity ? 10 : minY - 4);
    const rowH = Math.max(220, maxY === -Infinity ? 500 : (maxY - minY) + 8); // Cobre toda a largura das colunas

    const resumoLinhaTexto = itensLinha.map(i => i.str).join(' ');

    return {
      itemData: dateItem,
      itensLinha,
      boundingBox: {
        pagina: pagina.numeroPagina,
        x: rowX,
        y: rowY,
        largura: rowW,
        altura: rowH,
        textoEncontrado: resumoLinhaTexto
      },
      resumoLinhaTexto
    };
  } else {
    // 2. Orientação Horizontal Padrão (Retrato em coordenadas PDF)
    // Coordenada da linha é indexada ao longo do eixo Y (f = transform[5])
    const itensLinha = pagina.itens.filter(it => {
      if (!it.str || !it.str.trim()) return false;
      const itTransform = it.transform || [1, 0, 0, 1, it.x || 0, it.y || 0];
      return Math.abs(itTransform[5] - f) < 3.5;
    });

    let minX = Infinity;
    let maxX = -Infinity;
    for (const it of itensLinha) {
      const itTransform = it.transform || [1, 0, 0, 1, it.x || 0, it.y || 0];
      const x0 = itTransform[4];
      const x1 = itTransform[4] + (it.width || 0);
      if (x0 < minX) minX = x0;
      if (x1 > maxX) maxX = x1;
    }

    const rowY = f - 2.5;
    const rowH = 11.0;
    const rowX = Math.max(8, minX === Infinity ? 10 : minX - 4);
    const rowW = Math.max(220, maxX === -Infinity ? 500 : (maxX - minX) + 8);

    const resumoLinhaTexto = itensLinha.map(i => i.str).join(' ');

    return {
      itemData: dateItem,
      itensLinha,
      boundingBox: {
        pagina: pagina.numeroPagina,
        x: rowX,
        y: rowY,
        largura: rowW,
        altura: rowH,
        textoEncontrado: resumoLinhaTexto
      },
      resumoLinhaTexto
    };
  }
}

/**
 * Motor de confronto determinístico linha a linha:
 * Cruza a ocorrência da auditoria com as páginas estruturadas do PDF de ponto.
 * Assegura que o espelho seja marcado POR LINHAS conforme a legenda oficial.
 */
export function confrontarOcorrenciaComPDF(
  ocorrencia: Ocorrencia,
  paginas: PaginaAnalise[],
  pisOuMatricula?: string,
  cachePaginasPorFuncionario?: Map<string, PaginaAnalise[]>
): EvidenciaItemResultado {
  const cor = mapearTipoOcorrenciaParaCor(ocorrencia.tipo);
  const variacoesData = obterVariacoesData(ocorrencia.data);
  const dataFormatada = variacoesData[0] || ocorrencia.data;

  // 1. Identifica a página do funcionário
  // Em documentos grandes o mesmo funcionário costuma ter várias ocorrências:
  // o resultado da busca por páginas é reaproveitado (cache por nome + identificador).
  const chaveCache = `${normalizarTexto(ocorrencia.funcionarioNome)}|${pisOuMatricula || ''}`;
  let paginasFuncionario = cachePaginasPorFuncionario?.get(chaveCache);
  if (!paginasFuncionario) {
    paginasFuncionario = paginas.filter(p =>
      paginaPertenceAoFuncionario(p, ocorrencia.funcionarioNome, pisOuMatricula)
    );
    cachePaginasPorFuncionario?.set(chaveCache, paginasFuncionario);
  }

  if (paginasFuncionario.length === 0) {
    return {
      ocorrenciaId: ocorrencia.id,
      funcionarioId: ocorrencia.funcionarioId,
      funcionarioNome: ocorrencia.funcionarioNome || 'Funcionário',
      pisOuMatricula,
      data: ocorrencia.data,
      tipo: ocorrencia.tipo,
      descricaoOriginal: ocorrencia.descricao || '',
      status: 'NAO_LOCALIZADA',
      categoria: 'FUNCIONARIO_AUSENTE_NO_DOCUMENTO',
      motivo: `O funcionário ${ocorrencia.funcionarioNome || 'desconhecido'} não foi localizado nas páginas do relatório fornecido.`
    };
  }

  // 2. Busca a linha da data nas páginas do funcionário
  const candidatos: Array<{ pagina: PaginaAnalise; linha: LinhaDataDetectada }> = [];
  for (const pag of paginasFuncionario) {
    const linhaData = localizarLinhaDataNaPagina(pag, ocorrencia.data);
    if (linhaData) {
      candidatos.push({ pagina: pag, linha: linhaData });
    }
  }

  // 3. Verificação de Ambiguidade: Se a mesma data/ocorrência aparecer com múltiplos candidatos conflitantes
  if (candidatos.length > 1) {
    return {
      ocorrenciaId: ocorrencia.id,
      funcionarioId: ocorrencia.funcionarioId,
      funcionarioNome: ocorrencia.funcionarioNome || 'Funcionário',
      pisOuMatricula,
      data: ocorrencia.data,
      tipo: ocorrencia.tipo,
      descricaoOriginal: ocorrencia.descricao || '',
      status: 'NECESSITA_REVISAO',
      categoria: 'AMBIGUIDADE',
      motivo: `Ambiguidade detectada: Foram encontradas ${candidatos.length} páginas com correspondência idêntica para esta data e funcionário (Páginas: ${candidatos.map(c => c.pagina.numeroPagina).join(', ')}). Exige verificação manual.`
    };
  }

  if (candidatos.length === 1) {
    const { pagina: pag, linha: linhaData } = candidatos[0];
    return {
      ocorrenciaId: ocorrencia.id,
      funcionarioId: ocorrencia.funcionarioId,
      funcionarioNome: ocorrencia.funcionarioNome || 'Funcionário',
      pisOuMatricula,
      data: ocorrencia.data,
      tipo: ocorrencia.tipo,
      descricaoOriginal: ocorrencia.descricao || '',
      status: 'LOCALIZADA',
      categoria: 'LOCALIZADA',
      paginaDetectada: pag.numeroPagina,
      textoDetectado: `Data ${dataFormatada} destacada na linha do espelho de ponto`,
      boundingBoxes: [linhaData.boundingBox],
      corUtilizada: {
        nome: cor.corNome,
        hex: cor.hex,
        rgb: cor.rgb
      }
    };
  }

  // Se o funcionário foi localizado no espelho, mas a data não consta no período do documento
  const paginaNum = paginasFuncionario[0].numeroPagina;
  return {
    ocorrenciaId: ocorrencia.id,
    funcionarioId: ocorrencia.funcionarioId,
    funcionarioNome: ocorrencia.funcionarioNome || 'Funcionário',
    pisOuMatricula,
    data: ocorrencia.data,
    tipo: ocorrencia.tipo,
    descricaoOriginal: ocorrencia.descricao || '',
    status: 'NAO_LOCALIZADA',
    categoria: 'DATA_FORA_DO_PERIODO',
    paginaDetectada: paginaNum,
    motivo: `A data ${dataFormatada} para ${ocorrencia.funcionarioNome} não consta no período do espelho de ponto (Pág. ${paginaNum}).`
  };
}
