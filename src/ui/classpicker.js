// Campo "Turma" das aulas em sala: lista das cadastradas e cadastro na hora. Usado em "Um dia" e "Vários dias".
import { el } from './dom.js';

const same = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();

// target é o rascunho; nameKey é onde ele guarda a turma. set(chave, valor) grava nele sem redesenhar a tela.
export function classPicker({ prefix, target, nameKey, classes, hidden, set }) {
  const current = String(target[nameKey] ?? '').trim();
  const known = classes.some((c) => same(c.name, current));
  const options = [['', 'Sem turma'], ...classes.map((c) => [same(c.name, current) ? current : c.name, c.name])];
  // Turno antigo com nome fora do cadastro: continua na lista, para não se perder ao editar.
  if (current && !known && !target.adding) options.push([current, /^Período \d/.test(current) ? current : `${current} (sem cadastro)`]);

  const input = (key, label, name) => el('div', { class: 'field' },
    el('label', { for: `${prefix}-${key}` }, label),
    el('input', {
      id: `${prefix}-${key}`, type: 'text', value: target[name] ?? '', maxlength: 80, autocomplete: 'off', onInput: (e) => set(name, e.target.value),
    }));

  const select = el('select', { id: `${prefix}-turma`, onChange: (e) => set(nameKey, e.target.value) },
    ...options.map(([value, label]) => el('option', { value, selected: value === current }, label)));
  const show = (adding) => {
    list.hidden = adding;
    fields.hidden = !adding;
    document.getElementById(adding ? `${prefix}-class-name` : `${prefix}-turma`).focus();
  };

  const list = el('div', { class: 'field', hidden: Boolean(target.adding) },
    el('label', { for: `${prefix}-turma` }, 'Turma'),
    select,
    el('button', {
      type: 'button', id: `${prefix}-class-open`,
      onClick: () => {
        // Nome sem cadastro já escolhido vai pronto para o formulário.
        const name = String(target[nameKey] ?? '').trim();
        const start = classes.some((c) => same(c.name, name)) || /^Período \d/.test(name) ? '' : name;
        set('adding', { previous: target[nameKey] ?? '' });
        set(nameKey, start);
        document.getElementById(`${prefix}-class-name`).value = start;
        show(true);
      },
    }, 'Cadastrar turma'));

  const fields = el('fieldset', { id: `${prefix}-class`, hidden: !target.adding },
    el('legend', {}, 'Nova turma'),
    input('class-name', 'Nome da turma', nameKey),
    input('course', 'Curso', 'course'),
    input('unit', 'Unidade curricular', 'unit'),
    input('code', 'ID da turma (opcional)', 'code'),
    el('p', { class: 'hint' }, 'A turma é cadastrada junto com o lançamento. É o que o relatório de horas em sala usa.'),
    el('button', {
      type: 'button', id: `${prefix}-class-cancel`,
      onClick: () => {
        set(nameKey, target.adding?.previous ?? '');
        select.value = target[nameKey];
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
