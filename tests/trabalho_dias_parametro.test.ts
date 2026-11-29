/**
 * SUÍTE DE TESTES: PARÂMETRO "ESCALA DE FOLGA" (`maxDiasSemFolga`: 6x1 ou 5x2)
 *
 * Valida a parametrização do evento `SEM_FOLGA_7_DIAS` sem alterar o comportamento padrão:
 *  1. Sem parâmetro (ou parâmetro 6 = escala 6x1) o motor se comporta exatamente como antes (gatilho no 7º dia).
 *  2. Parâmetro 5 (escala 5x2) -> evento a partir do 6º dia seguido; 5 dias seguidos NÃO geram evento.
 *  3. Somente 6x1 e 5x2 são selecionáveis: qualquer outro valor (4, 7, 8, 13...) cai no padrão 6x1.
 *  4. O corte por bloco é preservado (sequência de 2×gatilho dias -> 2 eventos de `gatilho` dias).
 *  5. Valores inválidos (0, 2, 99, NaN, texto, decimal) caem no padrão (nunca quebram o motor).
 *  6. O texto "Permitido" da ocorrência acompanha a escala.
 *  7. O parâmetro não interfere nas demais regras (marcação ímpar, domingos etc.).
 *  8. Nome do evento: 6 -> "Escala de Folga 6x1"; 5 -> "Escala de Folga 5x2" (único nome em toda a aplicação).
 *  9. Apresentação dos valores "Constatado/Permitido" do evento (compacta, sem minúsculas nem texto longo).
 */

import { processarAuditoria } from '../server/engine';
import { formatToHHMM } from '../src/utils/hours';
import {
  Funcionario,
  Marcacao,
  ESCALAS_FOLGA,
  isEscalaFolgaValida,
  normalizarMaxDiasSemFolga,
  diasGatilhoSemFolga,
  nomeEventoSemFolga,
  rotuloSemFolgaCurto,
  rotuloSemFolgaLongo,
  rotuloSemFolgaBadge,
} from '../src/types';

export function runTrabalhoDiasParametroTests(): boolean {
  console.log('====================================================');
  console.log('   SUÍTE DE TESTES: PARÂMETRO MÁX. DIAS SEM FOLGA');
  console.log('====================================================\n');

  let passed = 0;
  let total = 0;

  function assert(description: string, condition: boolean) {
    total++;
    if (condition) {
      console.log(`[PASS] ${description}`);
      passed++;
    } else {
      console.error(`[FAIL] ${description}`);
      process.exitCode = 1;
    }
  }

  const func: Funcionario = {
    id: 'f1',
    nome: 'COLABORADOR TESTE PARAMETRO',
    cpf: '000.000.000-01',
    pis: '000.00000.00-1',
    cargo: 'Operador',
    departamento: 'Operações',
    centroCusto: 'CC01',
    gestor: 'Gestor Teste',
    empresaId: 'emp1',
    grauRisco: 'BAIXO',
    scoreRisco: 0,
    matricula: '1001',
    sexo: 'MASCULINO',
  };

  const baseDate = new Date('2026-07-01T12:00:00Z');

  /** Gera `dias` dias consecutivos com batida (entrada 08:00 / saída 17:00), a partir de `offset`. */
  function diasSeguidos(dias: number, offset = 0, prefixo = 'm'): Marcacao[] {
    const marcs: Marcacao[] = [];
    for (let i = 0; i < dias; i++) {
      const d = new Date(baseDate);
      d.setDate(d.getDate() + offset + i);
      const dateStr = d.toISOString().split('T')[0];
      marcs.push(
        { id: `${prefixo}_${offset + i}_1`, funcionarioId: 'f1', data: dateStr, hora: '08:00:00', tipo: 'ENTRADA', origem: 'Relógio' },
        { id: `${prefixo}_${offset + i}_2`, funcionarioId: 'f1', data: dateStr, hora: '17:00:00', tipo: 'SAIDA', origem: 'Relógio' }
      );
    }
    return marcs;
  }

  const semFolga = (marcs: Marcacao[], max?: number) =>
    processarAuditoria([func], marcs, undefined, undefined, max === undefined ? undefined : { maxDiasSemFolga: max })
      .ocorrencias.filter(o => o.tipo === 'SEM_FOLGA_7_DIAS');

  // 1. Padrão preservado
  assert('Padrão (sem parâmetro): 6 dias seguidos -> NÃO gera', semFolga(diasSeguidos(6)).length === 0);
  assert('Padrão (sem parâmetro): 7 dias seguidos -> gera 1 evento de 7 dias', (() => { const e = semFolga(diasSeguidos(7)); return e.length === 1 && e[0].valorConstatado === '7 dias'; })());
  assert('Parâmetro 6 explícito equivale ao padrão (7 dias -> 1 evento)', semFolga(diasSeguidos(7), 6).length === 1);
  assert('Padrão: 16 dias seguidos -> 2 eventos de 7 dias (corte por bloco preservado)', (() => { const e = semFolga(diasSeguidos(16)); return e.length === 2 && e.every(o => o.valorConstatado === '7 dias'); })());

  // 2. Parâmetro 5 (mais de 5 dias)
  assert('Parâmetro 5: 5 dias seguidos -> NÃO gera', semFolga(diasSeguidos(5), 5).length === 0);
  assert('Parâmetro 5: 6 dias seguidos -> gera 1 evento de 6 dias', (() => { const e = semFolga(diasSeguidos(6), 5); return e.length === 1 && e[0].valorConstatado === '6 dias'; })());
  assert('Parâmetro 5: 12 dias seguidos -> 2 eventos de 6 dias', (() => { const e = semFolga(diasSeguidos(12), 5); return e.length === 2 && e.every(o => o.valorConstatado === '6 dias'); })());
  assert('Parâmetro 5: 3 dias + folga + 5 dias -> NÃO gera (folga zera a contagem)', semFolga([...diasSeguidos(3), ...diasSeguidos(5, 4, 'n')], 5).length === 0);
  assert('Parâmetro 5: 6 dias + folga + 6 dias -> 2 eventos (um por sequência)', semFolga([...diasSeguidos(6), ...diasSeguidos(6, 7, 'n')], 5).length === 2);

  // 3. Somente 6x1 e 5x2 são selecionáveis: 4, 7, 8, 13 viram o padrão 6x1
  assert('Valores fora das escalas (4, 7, 8, 13) se comportam como o padrão 6x1', [4, 7, 8, 13].every(v => semFolga(diasSeguidos(7), v).length === 1 && semFolga(diasSeguidos(6), v).length === 0));
  assert('Escalas selecionáveis: exatamente 2 (6x1 e 5x2)', ESCALAS_FOLGA.length === 2 && ESCALAS_FOLGA.map(e => e.sigla).join(',') === '6x1,5x2');
  assert('isEscalaFolgaValida aceita só 5 e 6', isEscalaFolgaValida(5) && isEscalaFolgaValida(6) && [4, 7, 8, 13, 0, '6', null, undefined, NaN].every(v => !isEscalaFolgaValida(v)));

  // 5. Valores inválidos -> padrão 6
  const invalidos: any[] = [0, 1, 2, 3, 99, -5, NaN, 'abc', 5.5, null];
  assert('Valores inválidos caem no padrão 6 (7 dias gera, 6 dias não)', invalidos.every(v => semFolga(diasSeguidos(7), v).length === 1 && semFolga(diasSeguidos(6), v).length === 0));
  assert('normalizarMaxDiasSemFolga aceita string numérica das escalas ("5" -> 5) e rejeita as demais', normalizarMaxDiasSemFolga('5') === 5 && normalizarMaxDiasSemFolga('6') === 6 && normalizarMaxDiasSemFolga('7') === 6 && normalizarMaxDiasSemFolga(4) === 6 && normalizarMaxDiasSemFolga('') === 6);

  // 6. Texto "Permitido"
  assert('Texto permitido padrão preservado: "Até 6 dias consecutivos"', semFolga(diasSeguidos(7))[0]?.valorPermitido === 'Até 6 dias consecutivos');
  assert('Texto permitido acompanha o parâmetro: "Até 5 dias consecutivos"', semFolga(diasSeguidos(6), 5)[0]?.valorPermitido === 'Até 5 dias consecutivos');

  // 7. Isolamento: mesmas demais ocorrências com parâmetros diferentes
  {
    const marcs = diasSeguidos(9);
    marcs.push({ id: 'imp_1', funcionarioId: 'f1', data: '2026-07-20', hora: '08:00:00', tipo: 'ENTRADA', origem: 'Relógio' });
    const outras = (max?: number) =>
      JSON.stringify(
        processarAuditoria([func], marcs, undefined, undefined, max === undefined ? undefined : { maxDiasSemFolga: max })
          .ocorrencias.filter(o => o.tipo !== 'SEM_FOLGA_7_DIAS')
      );
    assert('Parâmetro NÃO altera as demais regras (ocorrências != SEM_FOLGA idênticas com 5, 6 e 8)', outras(5) === outras(6) && outras(6) === outras(8) && outras(6) === outras());
  }

  // 8. Nome do evento espelha a escala selecionada
  assert('Escala 6x1 (padrão): "Escala de Folga 6x1"', nomeEventoSemFolga(6) === 'Escala de Folga 6x1' && rotuloSemFolgaCurto() === 'Escala de Folga 6x1');
  assert('Escala 5x2: "Escala de Folga 5x2"', nomeEventoSemFolga(5) === 'Escala de Folga 5x2' && rotuloSemFolgaCurto(5) === 'Escala de Folga 5x2');
  assert('Nome curto, longo e selo (badge) são sempre idênticos (um único nome em toda a aplicação)', [5, 6].every(n => rotuloSemFolgaCurto(n) === rotuloSemFolgaLongo(n) && rotuloSemFolgaLongo(n) === rotuloSemFolgaBadge(n)));
  assert('Valor inválido nos nomes cai no padrão (nunca exibe "7x1", "4x1" ou número inválido)', [99, NaN, 2, 4, 7, 13].every(n => rotuloSemFolgaCurto(n as any) === 'Escala de Folga 6x1'));
  assert('Gatilho do motor segue sendo parâmetro + 1 (evento no 6º dia na escala 5x2)', diasGatilhoSemFolga(5) === 6 && diasGatilhoSemFolga() === 7);

  // 9. Apresentação dos valores do evento
  assert('Permitido/Constatado compactos: "Até 6 dias consecutivos" -> "6 dias"; "Até 5 dias consecutivos" -> "5 dias"; "7 dias" -> "7 dias"', formatToHHMM('Até 6 dias consecutivos') === '6 dias' && formatToHHMM('Até 5 dias consecutivos') === '5 dias' && formatToHHMM('7 dias') === '7 dias');
  assert('Formatador de horas segue inalterado para horários ("01:30", "10.5h", "90 min")', formatToHHMM('01:30') === '01:30' && formatToHHMM('10.5h') === '10:30' && formatToHHMM('90 min') === '01:30');

  console.log(`\nRESULTADO DA SUÍTE: ${passed}/${total} CASOS APROVADOS.`);
  return passed === total;
}

if (process.argv[1] && process.argv[1].endsWith('trabalho_dias_parametro.test.ts')) {
  runTrabalhoDiasParametroTests();
}
