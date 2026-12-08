// Perfis iniciais. Depois de criada a planilha, cada usuário ajusta os próprios parâmetros.
// Valores em dinheiro são pessoais e começam zerados.

// 01/01/2000 como número de série de data da planilha.
export const INITIAL_EFFECTIVE_DATE = 36526;

const generic = {
  label: 'Anotar horas de trabalho',
  short: 'anotar horas',
  description: 'Para registrar as horas que você trabalhou. Se informar o valor da hora, o app também estima o bruto.',
  params: {
    valorHora: 0,
    planejamentoPercentual: 0,
    dsrFator: 0,
    valeValorDia: 0,
    valeMinimoMinutos: 0, // 0 = sem vale
    noiteMinutosHoraAula: 0, // 0 = sem regra de hora-aula noturna
    noiteArredonda: 0,
  },
  activities: [['Trabalho', 'Extra', 'Sim']],
  conversion: [],
};

const senai = {
  label: 'Docente',
  short: 'docente',
  description: 'Para quem recebe por hora-aula: conta o planejamento de 10%, o DSR e o vale a partir de 6 h no dia.',
  params: {
    ...generic.params,
    planejamentoPercentual: 0.1,
    dsrFator: 1 / 6,
    valeMinimoMinutos: 360,
    noiteMinutosHoraAula: 45,
    noiteArredonda: 1,
  },
  activities: [['Aula', 'Sala', 'Sim'], ['Reunião ou evento', 'Extra', 'Sim']],
  conversion: [[145, 150], [150, 180], [170, 180], [220, 240], [285, 300], [320, 360]],
};

export const PRESETS = Object.freeze({ generic, senai });

export function presetRows(presetId) {
  if (!Object.hasOwn(PRESETS, presetId)) throw new Error(`Perfil desconhecido: ${presetId}`);
  const preset = PRESETS[presetId];
  const since = INITIAL_EFFECTIVE_DATE;
  return {
    records: [],
    report: [],
    timesheet: [],
    classes: [],
    activities: preset.activities,
    params: Object.entries(preset.params).map(([key, value]) => [since, key, value]),
    conversion: preset.conversion.map(([real, paid]) => [since, real, paid]),
  };
}
