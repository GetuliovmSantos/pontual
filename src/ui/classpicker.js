// Campo "Turma" das aulas em sala: lista das cadastradas e cadastro na hora. Usado em "Um dia" e "Vários dias".
import { el } from './dom.js';
import { classLabels } from './format.js';

const same = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();

const RECENT_DAYS = 60;
const RECENT_MAX = 5;

// Recentes: aula nos últimos 60 dias ou futura (a mais nova primeiro) e as que ainda não têm turno. O resto, em ordem alfabética.
export function classGroups(classes, records, today) {
  const since = new Date(Date.parse(`${today}T00:00:00Z`) - RECENT_DAYS * 86400000).toISOString().slice(0, 10);
  const items = classes.map((cls) => ({
    cls,
    last: records.filter((r) => r.type === 'Sala' && same(r.note, cls.name)).reduce((max, r) => (r.date > max ? r.date : max), ''),
  }));
  const recent = items.filter(({ last }) => !last || last >= since)
    .sort((a, b) => b.last.localeCompare(a.last))
    .slice(0, RECENT_MAX).map(({ cls }) => cls);
  // A unidade vem primeiro: é o que distingue uma turma da outra quando o celular corta a linha.
  const entry = (cls) => {
    const { unit, course } = classLabels(cls, classes);
    return { cls, name: cls.name, label: `${unit} · ${course}` };
  };
  return {
    recent: recent.map(entry),
    others: classes.filter((cls) => !recent.includes(cls)).map(entry).sort((a, b) => a.label.localeCompare(b.label, 'pt-BR')),
  };
}

export function classPicker({ prefix, target, nameKey, classes, records, today, hidden, invalid = {}, set }) {
  const current = String(target[nameKey] ?? '').trim();
  const known = classes.some((c) => same(c.name, current));
  const { recent, others } = classGroups(classes, records, today);
  const option = (value, text) => el('option', { value, selected: value === current }, text);
  // O turno aberto pode ter o nome com outra caixa: o valor da opção é o dele.
  const group = (title, entries) => (entries.length
    ? el('optgroup', { label: title }, ...entries.map((e) => option(same(e.name, current) ? current : e.name, e.label)))
    : null);
  // Turno antigo com nome fora do cadastro: continua na lista, para não se perder ao editar.
  const loose = current && !known ? option(current, /^Período \d/.test(current) ? current : `${current} (sem cadastro)`) : null;

  const input = (key, label, name) => el('div', { class: 'field' },
    el('label', { for: `${prefix}-${key}` }, label),
    el('input', {
      id: `${prefix}-${key}`, type: 'text', value: target[name] ?? '', maxlength: 80, autocomplete: 'off', onInput: (e) => set(name, e.target.value),
      ...invalid[`${prefix}-${key}`],
    }));

  const select = el('select', { id: `${prefix}-turma`, onChange: (e) => set(nameKey, e.target.value), ...invalid[`${prefix}-turma`] },
    option('', 'Escolha a turma'), group('Recentes', recent), group('Outras turmas', others), loose);
  const show = (adding) => {
    list.hidden = adding;
    fields.hidden = !adding;
    document.getElementById(adding ? `${prefix}-course` : `${prefix}-turma`).focus();
  };

  const list = el('div', { class: 'field', hidden: Boolean(target.adding) },
    el('label', { for: `${prefix}-turma` }, 'Turma'),
    select,
    el('button', {
      type: 'button', id: `${prefix}-class-open`, class: 'link-btn',
      onClick: () => {
        set('adding', { previous: target[nameKey] ?? '' });
        show(true);
      },
    }, 'Cadastrar turma'));

  const fields = el('fieldset', { id: `${prefix}-class`, hidden: !target.adding },
    el('legend', {}, 'Nova turma'),
    input('course', 'Curso', 'course'),
    input('unit', 'Unidade curricular', 'unit'),
    input('code', 'ID da turma (opcional)', 'code'),
    el('p', { class: 'hint' }, 'A turma é cadastrada junto com o lançamento. É o que o relatório de horas em sala usa.'),
    el('button', {
      type: 'button', id: `${prefix}-class-cancel`,
      onClick: () => {
        ['course', 'unit', 'code'].forEach((key) => {
          set(key, '');
          document.getElementById(`${prefix}-${key}`).value = '';
        });
        set('adding', null);
        show(false);
      },
    }, 'Não cadastrar'));

  return el('div', { id: `${prefix}-class-box`, hidden }, list, fields);
}
