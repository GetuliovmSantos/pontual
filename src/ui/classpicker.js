// Campo "Turma" das aulas em sala: lista das cadastradas e cadastro na hora. Usado em "Um dia" e "Vários dias".
import { el } from './dom.js';
import { classLabels } from './format.js';

const same = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();

// target é o rascunho; nameKey é onde ele guarda a turma. set(chave, valor) grava nele sem redesenhar a tela.
export function classPicker({ prefix, target, nameKey, classes, hidden, set }) {
  const current = String(target[nameKey] ?? '').trim();
  const known = classes.some((c) => same(c.name, current));
  const label = (cls) => { const { unit, course } = classLabels(cls, classes); return `${course} · ${unit}`; };
  const options = [['', 'Sem turma'], ...classes.map((c) => [same(c.name, current) ? current : c.name, label(c)])];
  // Turno antigo com nome fora do cadastro: continua na lista, para não se perder ao editar.
  if (current && !known) options.push([current, /^Período \d/.test(current) ? current : `${current} (sem cadastro)`]);

  const input = (key, label, name) => el('div', { class: 'field' },
    el('label', { for: `${prefix}-${key}` }, label),
    el('input', {
      id: `${prefix}-${key}`, type: 'text', value: target[name] ?? '', maxlength: 80, autocomplete: 'off', onInput: (e) => set(name, e.target.value),
    }));

  const select = el('select', { id: `${prefix}-turma`, onChange: (e) => set(nameKey, e.target.value) },
    ...options.map(([value, text]) => el('option', { value, selected: value === current }, text)));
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
