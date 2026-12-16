// Mês > Relatórios: folha de frequência do mês, para conferir, ajustar os horários e imprimir ou salvar em PDF.
import { addDays } from '../calc.js';
import { formatDate, formatTime } from '../validate.js';
import {
  MAX_SHEET_DAYS, MODES, MODE_HELP, buildTimesheet, dayKey, extraRuleText, hoursDecimal, longDay, resolvePeriod,
} from '../timesheet.js';
import { buildClassReport, classHoursText, classReportFileName } from '../classreport.js';
import { classReportXlsx } from '../classreportxlsx.js';
import { advanceOnComplete } from './autoadvance.js';
import { el } from './dom.js';
import { monthLabel } from './format.js';
import { checkLogoFile, readLogo } from './logo.js';
import { announcer } from './announce.js';
import { notice, validationNotice } from './notice.js';
import { rangeError, rangePresets } from './range.js';
import { requestFocus } from './tabs.js';
import { timesheetFileName, timesheetXlsx } from '../timesheetxlsx.js';

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const WEEKDAYS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const button = (label, onClick, props = {}) => el('button', { type: 'button', onClick, ...props }, label);
const field = (id, label, control, help) => {
  if (help) control.setAttribute('aria-describedby', `${id}-help`);
  return el('div', { class: 'field' }, el('label', { for: id }, label), control, help ? el('span', { class: 'hint', id: `${id}-help` }, help) : null);
};

// Mensagens das gravações (as mesmas dos Ajustes: o estado é um só).
function feedback(ctx) {
  const { state, controller } = ctx.settings;
  return [
    state.errors?.length > 0 && validationNotice('Corrija antes de salvar:', state.errors),
    state.failure && notice('error', state.failure.text, el('div', { class: 'row' },
      button(state.failure.reauth ? 'Reconectar e tentar de novo' : 'Tentar de novo', () => controller.retry(), { id: 'rep-retry' }))),
    state.message && notice('success', state.message),
    state.status === 'saving' && el('p', { 'data-announce': true, class: 'soft' }, 'Salvando…'),
  ];
}

// Recolhidos como os parâmetros: o que está aberto continua aberto ao redesenhar.
function section(ctx, id, title, ...content) {
  const { ui } = ctx;
  return el('details', {
    class: 'param', open: ui.state.openReport?.[id] === true,
    onToggle: (event) => ui.quiet({ openReport: { ...ui.state.openReport, [id]: event.target.open } }),
  }, el('summary', { id: `rep-sum-${id}` }, title), el('div', { class: 'param-body' }, ...content));
}

// ---------- Dados do cabeçalho ----------

function headerSection(ctx, config) {
  const { ui, settings } = ctx;
  const draft = ui.state.reportDraft ?? ui.quiet({
    reportDraft: {
      empresa: config.empresa, cnpj: config.cnpj, nome: config.nome, matricula: config.matricula, orientacao: config.orientacao,
    },
  }).reportDraft;
  const text = (id, key, label, help, extra = {}) => field(`rep-${id}`, label, el('input', {
    id: `rep-${id}`, type: 'text', value: draft[key], maxlength: 200, autocomplete: 'off', ...extra, onInput: (e) => { draft[key] = e.target.value; },
  }), help);
  const busy = settings.state.status === 'saving';
  return section(ctx, 'header', 'Dados do cabeçalho',
    el('form', {
      novalidate: true,
      onSubmit: (event) => {
        event.preventDefault();
        requestFocus('rep-save');
        settings.controller.saveReport({ ...draft }).then(() => {
          if (!settings.state.failure && !settings.state.errors?.length) ui.quiet({ reportDraft: null });
        });
      },
    },
    text('empresa', 'empresa', 'Empresa ou unidade'),
    text('cnpj', 'cnpj', 'CNPJ', undefined, { inputmode: 'numeric' }),
    text('nome', 'nome', 'Nome do funcionário'),
    text('matricula', 'matricula', 'Matrícula', undefined, { inputmode: 'numeric' }),
    text('orientacao', 'orientacao', 'Orientação recebida (opcional)', 'Uma anotação para você lembrar como a gestão pediu que a folha seja preenchida. Não aparece no PDF.'),
    el('button', { type: 'submit', id: 'rep-save', disabled: busy }, 'Salvar')),
    el('p', { class: 'hint' }, 'Estes dados ficam na aba Relatórios da sua planilha.'));
}

// ---------- Como preencher os horários ----------

function modeSection(ctx, config) {
  const { settings } = ctx;
  const busy = settings.state.status === 'saving';
  return section(ctx, 'mode', `Como preencher os horários: ${MODES.find(([id]) => id === config.modo)[1]}`,
    el('fieldset', { class: 'modes', disabled: busy },
      el('legend', {}, 'Horários na folha'),
      ...MODES.map(([id, label]) => el('div', { class: 'check' },
        el('input', {
          type: 'radio', name: 'rep-mode', id: `rep-mode-${id}`, value: id, checked: config.modo === id,
          onChange: () => { requestFocus(`rep-mode-${id}`); settings.controller.saveReport({ modo: id }); },
        }),
        el('label', { for: `rep-mode-${id}` }, label)))),
    el('p', { class: 'soft', id: 'rep-mode-help' }, MODE_HELP[config.modo]),
    config.modo === 'orientado'
      ? el('p', { class: 'hint' }, 'Cada dia pode ser ajustado na folha abaixo. Ao ajustar, dá para usar o mesmo horário em todos os dias que repetem os mesmos turnos.')
      : el('p', { class: 'hint' }, 'Para a folha seguir a duração das horas pagas, escolha "Como fui orientado".'),
    el('p', { class: 'hint' }, extraRuleText(config)));
}

// ---------- Logo ----------

function logoSection(ctx) {
  const { ui, logo } = ctx;
  const current = logo.get();
  return section(ctx, 'logo', 'Logo da folha',
    el('p', { class: 'soft' }, 'O código do Pontual é público e o logo pertence à instituição. Por isso o logo não vem junto com o app: '
      + 'você escolhe a imagem uma vez, e ela fica só neste navegador, sem ir para a planilha nem para o repositório. '
      + 'Em outro aparelho, é preciso escolher de novo.'),
    current ? el('p', {}, el('img', { class: 'logo-preview', src: current, alt: 'Logo escolhido' })) : el('p', { class: 'soft' }, 'Nenhum logo escolhido.'),
    ui.state.logoError ? notice('error', ui.state.logoError) : null,
    field('rep-logo-file', current ? 'Trocar o logo' : 'Escolher o logo', el('input', {
      id: 'rep-logo-file', type: 'file', accept: 'image/png,image/jpeg',
      onChange: async (event) => {
        const [file] = event.target.files;
        const problem = checkLogoFile(file);
        requestFocus('rep-logo-file');
        if (problem) return ui.set({ logoError: problem });
        try {
          const saved = logo.set(await readLogo(file));
          ui.set({ logoError: saved ? null : 'O navegador não deixou guardar a imagem. Veja se ele bloqueia o armazenamento do site.' });
        } catch (error) {
          ui.set({ logoError: error.message });
        }
      },
    }), 'PNG ou JPG, de até 400 KB.'),
    current ? button('Remover o logo', () => {
      requestFocus('rep-logo-file');
      logo.forget();
      ui.set({ logoError: null });
    }, { id: 'rep-logo-remove' }) : null);
}

// ---------- Folha ----------

const timeText = (slot, edge) => (slot && slot[edge] !== null ? formatTime(slot[edge]) : '');
// "07:10-12:30+18:00-21:00" -> "07:10 a 12:30 e 18:00 a 21:00".
const patternText = (key) => key.split('+').map((part) => part.replace('-', ' a ')).join(' e ');
const dayName = (day) => `${WEEKDAYS[day.weekday]}, ${formatDate(day.date)}`;
const shortDate = (date) => formatDate(date).slice(0, 5);
const dayCell = (day) => [
  el('span', { class: 'day-long' }, longDay(day)),
  el('span', { class: 'day-short', 'aria-hidden': 'true' }, `${WEEKDAYS[day.weekday].slice(0, 3)}, ${shortDate(day.date)}`),
];

// Leva um elemento à vista (o formulário de ajuste abre fora da tela quando a pessoa toca num dia lá embaixo).
function bringIntoView(id) {
  const node = document.getElementById(id);
  if (!node?.scrollIntoView) return;
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  node.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
}

function editor(ctx, day) {
  const { ui, settings } = ctx;
  const edit = ui.state.sheetEdit;
  // Entrada 1, Saída 1, Entrada 2, Saída 2: ao completar um horário, o foco segue para o próximo.
  const order = ['start1', 'end1', 'start2', 'end2'];
  const input = (id, key, label) => {
    const next = order[order.indexOf(key) + 1];
    const advance = next ? advanceOnComplete(`sh-${next}`) : () => {};
    return field(`sh-${id}`, label, el('input', {
      id: `sh-${id}`, type: 'time', value: edit[key], onInput: (e) => { edit[key] = e.target.value; advance(e); },
    }));
  };
  const back = () => window.requestAnimationFrame(() => bringIntoView(`sh-edit-${day.date}`));
  const close = () => {
    requestFocus(`sh-edit-${day.date}`);
    ui.set({ sheetEdit: null });
    back();
  };
  const done = (promise) => promise.then(() => {
    if (!settings.state.failure && !settings.state.errors?.length) {
      ui.set({ sheetEdit: null });
      back();
    }
  });
  const model = day.key ? `dias com os mesmos horários lançados (${patternText(day.key)})` : null;
  const busy = settings.state.status === 'saving';

  return el('form', {
    id: 'sh-editor',
    class: 'sheet-editor no-print',
    novalidate: true,
    'aria-label': `Horários de ${dayName(day)}`,
    onSubmit: (event) => {
      event.preventDefault();
      requestFocus(`sh-edit-${day.date}`);
      const forModel = edit.model && day.key;
      done(settings.controller.saveTimesheetRow({
        key: forModel ? day.key : dayKey(day),
        clear: forModel ? day.date : undefined,
        input: { start1: edit.start1, end1: edit.end1, start2: edit.start2, end2: edit.end2 },
        label: forModel ? `para os ${model}` : `para ${shortDate(day.date)}`,
      }));
    },
  },
  el('h4', {}, `Horários de ${dayName(day)}`),
    el('div', { class: 'cols two' }, input('start1', 'start1', 'Entrada 1'), input('end1', 'end1', 'Saída 1')),
    el('div', { class: 'cols two' }, input('start2', 'start2', 'Entrada 2'), input('end2', 'end2', 'Saída 2')),
    model ? el('div', { class: 'check' },
      el('input', { type: 'checkbox', id: 'sh-model', checked: edit.model, onChange: (e) => { edit.model = e.target.checked; } }),
      el('label', { for: 'sh-model' }, `Usar também nos ${model}`)) : null,
    el('div', { class: 'row' },
      el('button', { type: 'submit', id: 'sh-save', disabled: busy }, 'Salvar horários'),
      button('Cancelar', close, { id: 'sh-cancel', disabled: busy }),
      ['dia', 'modelo', 'sobra', 'desatualizado'].includes(day.source)
        ? button('Voltar ao sugerido', () => {
          requestFocus(`sh-edit-${day.date}`);
          done(settings.controller.removeTimesheetRow({
            key: day.source === 'modelo' ? day.key : day.date,
            label: day.source === 'modelo' ? `nos dias com ${patternText(day.key)}` : `em ${shortDate(day.date)}`,
          }));
        }, { id: 'sh-reset', disabled: busy })
        : null));
}

function dayRows(ctx, day, { pairs, adjustable, jornada }) {
  const { ui } = ctx;
  const editing = ui.state.sheetEdit?.date === day.date;
  const source = { dia: 'ajustado', modelo: 'modelo', sobra: 'ajuste sem turno' }[day.source];
  const row = el('tr', { class: ['sheet-day', day.weekday === 0 && 'sunday', day.future && 'future', day.warnings.length > 0 && 'warn'].filter(Boolean).join(' ') },
    el('th', { scope: 'row' }, ...dayCell(day)),
    ...Array.from({ length: pairs }, (unused, i) => [el('td', {}, timeText(day.slots[i], 'start')), el('td', {}, timeText(day.slots[i], 'end'))]).flat(),
    // Verde como no modelo: jornada cumprida e hora extra.
    el('td', { class: ['num', 'worked', day.minutes >= jornada * 60 && 'ok'].filter(Boolean).join(' ') }, hoursDecimal(day.minutes)),
    el('td', { class: ['num', day.extraMinutes > 0 && 'ok'].filter(Boolean).join(' ') }, hoursDecimal(day.extraMinutes)),
    !adjustable ? null : el('td', { class: 'no-print sheet-actions' },
      day.shifts > 0 || day.source ? button('Editar', () => {
        const slot = (i, edge) => timeText(day.slots[i], edge);
        requestFocus('sh-start1');
        ui.set({ sheetEdit: { date: day.date, start1: slot(0, 'start'), end1: slot(0, 'end'), start2: slot(1, 'start'), end2: slot(1, 'end'), model: day.source === 'modelo' } });
        bringIntoView('sh-editor');
      }, { id: `sh-edit-${day.date}`, 'aria-label': `Editar os horários de ${dayName(day)}`, 'aria-expanded': String(editing) }) : null,
      source ? el('span', { class: 'soft' }, ` ${source}`) : null));
  return [row];
}

// Período escolhido em "De / Até"; sem as duas datas ou com erro, a folha mostra o mês visto.
function chosenRange(ui) {
  const { sheetFrom: from, sheetTo: to } = ui.state;
  if (!from || !to) return { error: null };
  const error = rangeError(from, to) ?? (to > addDays(from, MAX_SHEET_DAYS - 1) ? `Escolha no máximo ${MAX_SHEET_DAYS} dias.` : null);
  return error ? { error } : { from, to };
}

// "02/12, 03/12 e mais 4": os primeiros dias, para a pessoa achar os turnos.
const dayList = (dates) => `${dates.slice(0, 6).map((date) => formatDate(date).slice(0, 5)).join(', ')}${dates.length > 6 ? ` e mais ${dates.length - 6}` : ''}`;

const periodTitle = (period) => (period.wholeMonth ? monthLabel(period.from.slice(0, 7)) : `${formatDate(period.from)} a ${formatDate(period.to)}`);

function periodBox(ctx, period, error) {
  const { ui, records, today } = ctx;
  const shown = error ? { sheetFrom: ui.state.sheetFrom ?? '', sheetTo: ui.state.sheetTo ?? '' } : { sheetFrom: period.from, sheetTo: period.to };
  const pick = (patch, id) => { requestFocus(id); ui.set(patch); };
  const date = (id, label, key, other) => field(id, label, el('input', {
    id, type: 'date', value: shown[key],
    onChange: (e) => pick({ [key]: e.target.value || null, [other]: ui.state[other] ?? shown[other] }, id),
  }));
  const halves = rangePresets(today(), records.state.month).filter((p) => p.id === 'first' || p.id === 'second');
  return el('div', {},
    el('div', { class: 'row' }, date('rep-from', 'De', 'sheetFrom', 'sheetTo'), date('rep-to', 'Até', 'sheetTo', 'sheetFrom')),
    el('div', { class: 'row' },
      button('Mês inteiro', () => pick({ sheetFrom: null, sheetTo: null }, 'rep-p-month'), { id: 'rep-p-month' }),
      ...halves.map((p) => button(p.label, () => pick({ sheetFrom: p.from, sheetTo: p.to }, `rep-p-${p.id}`), { id: `rep-p-${p.id}` }))),
    el('p', { class: 'hint' }, `Escolha qualquer período, de até ${MAX_SHEET_DAYS} dias, mesmo que atravesse dois meses.`),
    error ? notice('warning', `${error} A folha abaixo mostra o mês inteiro.`) : null);
}

function sheetArticle(ctx, result) {
  const { config } = result;
  const { state } = ctx.records;
  const logo = ctx.logo.get();
  // Ajuste de horário só existe em "Como fui orientado".
  const adjustable = config.modo === 'orientado';
  const columns = { pairs: result.pairs, adjustable, jornada: config.jornada };
  const editingDay = adjustable ? result.days.find((day) => day.date === ctx.ui.state.sheetEdit?.date) : null;
  const line = (label, value) => (value ? el('p', {}, el('strong', {}, `${label}: `), value) : null);
  return el('article', { class: 'sheet sheet-freq', 'aria-label': `Folha de frequência de ${periodTitle(result.period)}` },
    el('header', { class: 'sheet-head freq-head' },
      el('div', { class: 'freq-title' },
        logo ? el('img', { class: 'sheet-logo', src: logo, alt: '' }) : null,
        el('h3', {}, 'REGISTRO DE FREQ. MANUAL')),
      el('div', { class: 'freq-info' }, el('div', {},
        line('Empresa', config.empresa),
        line('CNPJ', config.cnpj),
        result.period.wholeMonth ? line('Mês/Ano de Referência', monthLabel(result.period.from.slice(0, 7)).replace(' de ', '/')) : line('Período', periodTitle(result.period)),
        line('Nome Funcionário', config.nome),
        line('Matrícula', config.matricula)),
      el('div', { class: 'freq-total' },
        el('span', {}, result.period.wholeMonth ? 'Horas no Mês' : 'Horas no Período'),
        el('strong', {}, hoursDecimal(result.totalMinutes))))),
    editingDay ? editor(ctx, editingDay) : null,
    el('div', { class: 'scroll' }, el('table', { class: 'sheet-table' },
      el('thead', {}, el('tr', {},
        ...['Dia', ...Array.from({ length: result.pairs }, (unused, i) => [`Entrada 0${i + 1}`, `Saída 0${i + 1}`]).flat(), 'Horas trabalhadas', 'Hora extra']
          .map((name) => el('th', { scope: 'col' }, name)),
        adjustable ? el('th', { scope: 'col', class: 'no-print' }, el('span', { class: 'sr-only' }, 'Ações')) : null)),
      el('tbody', {}, ...result.days.flatMap((day) => dayRows(ctx, day, columns))))),
    el('div', { class: 'sheet-sign' },
      el('div', {}, el('span', { class: 'sign-line' }), 'Assinatura Gestor Imediato'),
      el('div', {}, el('span', { class: 'sign-line' }), config.nome || 'Assinatura do funcionário')));
}

// ---------- Relatório de horas em sala ----------

// O modelo em papel tem linhas em branco até completar o quadro.
const CLASS_ROWS = 12;

function classArticle(ctx, result, config, period) {
  const who = (label, value) => el('tr', { class: 'class-who' }, el('th', { scope: 'row' }, `${label}: `), el('td', { colspan: 2 }, value));
  const rows = result.rows.length > 0 ? result.rows.map((row) => el('tr', { class: row.unassigned ? 'warn' : '' },
    el('td', {}, row.course), el('td', {}, row.unit), el('td', { class: 'num' }, classHoursText(row.minutes))))
    : [el('tr', {}, el('td', { colspan: 3 }, 'Nenhuma aula em sala neste período.'))];
  const blanks = Array.from({ length: Math.max(0, CLASS_ROWS - rows.length) }, () => el('tr', { class: 'blank', 'aria-hidden': 'true' },
    el('td', {}), el('td', {}), el('td', {})));
  return el('article', { class: 'sheet class-report', 'aria-label': 'Relatório de horas em sala' },
    el('div', { class: 'scroll' }, el('table', { class: 'sheet-table' },
      el('thead', {},
        el('tr', {}, el('th', { colspan: 3 }, el('h3', {}, period.wholeMonth ? 'RELATÓRIO DE HORAS MENSAL' : 'RELATÓRIO DE HORAS'))),
        who('Instrutor', config.nome || '—'),
        period.wholeMonth ? who('Mês/Ano de Referência', monthLabel(period.from.slice(0, 7)).replace(' de ', '/')) : who('Período', periodTitle(period)),
        el('tr', { class: 'class-cols' }, ...['Curso', 'Unidade curricular', 'Carga horária'].map((name) => el('th', { scope: 'col' }, name)))),
      el('tbody', {}, ...rows, ...blanks),
      el('tfoot', {}, el('tr', {}, el('td', { class: 'blank' }), el('th', { scope: 'row' }, 'TOTAL DE HORAS:'), el('td', { class: 'num' }, classHoursText(result.totalMinutes)))))));
}

function classView(ctx) {
  const { state } = ctx.records;
  const range = chosenRange(ctx.ui);
  const period = resolvePeriod({ month: state.month, from: range.from, to: range.to });
  const result = buildClassReport({
    records: state.records, params: state.params, conversion: state.conversion, classes: state.classes, from: period.from, to: period.to,
  });
  const { config } = buildTimesheet({ records: [], params: [], conversion: [], month: state.month, report: state.report });
  const instructor = config.nome || '';
  return [
    el('div', { class: 'no-print' },
      periodBox(ctx, period, range.error),
      el('p', { class: 'soft' }, 'Horas pagas das aulas em sala (tipo "Sala"), por curso e unidade curricular, de acordo com o cadastro em Ajustes > Turmas.'),
      !instructor ? notice('warning', 'O nome que sai como "Instrutor" está vazio. Preencha "Nome do funcionário" em "Folha de frequência" > Dados do cabeçalho.') : null,
      result.unassigned
        ? notice('warning', `${result.unassigned.shifts} turno${result.unassigned.shifts === 1 ? '' : 's'} de sala (${classHoursText(result.unassigned.minutes)} h) sem curso cadastrado: ${result.unassigned.names.map((name) => (name === '(sem turma)' ? `(sem turma, em ${dayList(result.unassigned.blankDates)})` : name)).join(', ')}. Cadastre em Ajustes > Turmas; até lá, essas horas aparecem na linha "${'Sem curso cadastrado'}".`)
        : null,
      el('div', { class: 'row' },
        button('Imprimir ou salvar em PDF', () => ctx.print(), { id: 'rep-print', class: 'btn-primary' }),
        button('Baixar Excel (.xlsx)', () => {
          const bytes = classReportXlsx({ result, instructor: instructor || '—', whole: period.wholeMonth, monthName: monthLabel(period.from.slice(0, 7)) });
          ctx.download(classReportFileName(period.from, period.to), bytes, XLSX_TYPE);
          announcer.say('Arquivo do Excel gerado.');
        }, { id: 'rep-xlsx' }))),
    classArticle(ctx, result, config, period),
  ];
}

// Escolha entre a folha de frequência e o relatório de horas em sala.
function kindToggle(ctx) {
  const { ui } = ctx;
  const kind = ui.state.reportKind ?? 'folha';
  const pick = (value, id) => button(value === 'folha' ? 'Folha de frequência' : 'Horas em sala', () => { requestFocus(id); ui.set({ reportKind: value }); },
    { id, 'aria-pressed': String(kind === value), class: kind === value ? 'btn-primary' : '' });
  return el('div', { class: 'no-print row' }, pick('folha', 'rep-kind-folha'), pick('sala', 'rep-kind-sala'));
}

export function reportsView(ctx) {
  return [kindToggle(ctx), ...(ctx.ui.state.reportKind === 'sala' ? classView(ctx) : sheetView(ctx))];
}

function sheetView(ctx) {
  const state = ctx.records.state;
  const range = chosenRange(ctx.ui);
  const result = buildTimesheet({
    records: state.records, params: state.params, conversion: state.conversion, month: state.month, from: range.from, to: range.to,
    report: state.report, rows: state.timesheet, today: ctx.today(),
  });
  const { config } = result;
  const grouped = result.warnings.slice(0, 8);

  return [
    el('div', { class: 'no-print' },
      periodBox(ctx, result.period, range.error),
      el('p', { class: 'soft' }, `Folha de frequência de ${periodTitle(result.period)}, montada com os turnos lançados. Confira, ajuste os horários se precisar e imprima ou salve em PDF.`),
      ...feedback(ctx),
      headerSection(ctx, config),
      modeSection(ctx, config),
      logoSection(ctx),
      result.futureDays > 0 ? notice('warning', result.futureDays === 1
        ? '1 dia tem turno ainda no futuro: ele entra na folha, como está lançado.'
        : `${result.futureDays} dias têm turnos ainda no futuro: eles entram na folha, como estão lançados.`) : null,
      grouped.length > 0
        ? notice('warning', 'Confira estes dias:', el('ul', {}, ...grouped.map((w) => el('li', {}, `${shortDate(w.date)}: ${w.text}.`)),
          result.warnings.length > grouped.length ? el('li', {}, `e mais ${result.warnings.length - grouped.length}.`) : null))
        : null,
      el('div', { class: 'row' },
        button('Imprimir ou salvar em PDF', () => ctx.print(), { id: 'rep-print', class: 'btn-primary' }),
        button('Baixar Excel (.xlsx)', () => {
          const bytes = timesheetXlsx({ result, monthName: monthLabel(result.period.from.slice(0, 7)), logoDataUrl: ctx.logo.get() });
          ctx.download(timesheetFileName(state.month, result.period), bytes, XLSX_TYPE);
          announcer.say('Arquivo do Excel gerado.');
        }, { id: 'rep-xlsx' })),
      el('p', { class: 'hint' }, 'Na janela de impressão, escolha "Salvar como PDF" para gerar o arquivo. O Excel é gerado aqui no aparelho e não passa por nenhum servidor.')),
    sheetArticle(ctx, result),
  ];
}
