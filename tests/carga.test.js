// Falha na primeira leitura: toda tela que depende da planilha mostra o erro e o botão de repetir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ApiError } from '../src/http.js';
import { createSheets } from '../src/sheets.js';
import { fakeDom } from './fake-dom.js';

// Há tela que monta um elemento já na importação: o DOM falso precisa existir antes.
const boot = fakeDom();
const { monthView } = await import('../src/ui/month.js');
const { monthsView } = await import('../src/ui/months.js');
const { periodView } = await import('../src/ui/period.js');
const { todayView } = await import('../src/ui/records.js');
const { settingsView } = await import('../src/ui/settings.js');
boot.restore();

const textOf = (node) => (typeof node === 'string' ? node : (node?.children ?? []).map(textOf).join(''));

function render(view, { failure = null, sub = 'calendario', ui = {} } = {}) {
  const dom = fakeDom();
  let retries = 0;
  const ctx = {
    state: { sheet: { id: 'x', url: 'link' } }, route: { sub }, today: () => '2026-12-21',
    records: { state: { loaded: false, failure }, controller: { retry: () => { retries += 1; } } },
    settings: { state: { status: 'idle' }, controller: {} },
    ui: { state: ui, set() {}, quiet() {} },
    app: {}, navigate() {},
  };
  const nodes = dom.all(view(ctx));
  dom.restore();
  return { nodes, text: nodes.filter((n) => n.tag === 'p').map(textOf).join(' '), button: nodes.find((n) => n.attrs.id === 'rec-retry'), retries: () => retries };
}

const screens = [
  ['Hoje', todayView, 'turno'],
  ['Mês', monthView, 'calendario'],
  ['Consulta', monthView, 'consulta'],
  ['Relatórios', monthView, 'relatorios'],
  ['Meses', monthsView, 'meses'],
  ['Período', periodView, 'periodo'],
  ...['atividades', 'turmas', 'parametros', 'conversao'].map((sub) => [`Ajustes ${sub}`, settingsView, sub]),
];

for (const [name, view, sub] of screens) {
  test(`${name}: falha na carga mostra o erro e repete ao tocar`, () => {
    const screen = render(view, { sub, failure: { action: 'load', reauth: false, text: 'Não foi possível carregar.' } });
    assert.match(screen.text, /Não foi possível carregar\./);
    assert.doesNotMatch(screen.text, /Carregando/);
    assert.equal(textOf(screen.button), 'Tentar de novo');
    screen.button.on.click();
    assert.equal(screen.retries(), 1);
  });

  test(`${name}: sem falha continua carregando`, () => {
    const screen = render(view, { sub });
    assert.match(screen.text, /Carregando/);
    assert.equal(screen.button, undefined);
  });
}

test('login vencido: o botão diz que vai reconectar', () => {
  const screen = render(monthView, { failure: { action: 'load', reauth: true, text: 'x' } });
  assert.equal(textOf(screen.button), 'Reconectar e tentar de novo');
});

test('"Começar de novo" sem a planilha lida não inventa a contagem de turnos', () => {
  const { text, nodes } = render(settingsView, { sub: 'planilha', ui: { restartOpen: true, restartPreset: 'generic' } });
  const all = nodes.map(textOf).join(' ');
  assert.match(all, /será arquivada/);
  assert.doesNotMatch(`${text} ${all}`, /turnos\./);
});

const failingLoad = (status, detail) => createSheets({ request: async () => { throw new ApiError(status, detail); } }).load('x');

test('aba apagada ou renomeada: a mensagem diz como resolver', async () => {
  await assert.rejects(failingLoad(400, "Unable to parse range: 'Turmas'!A2:D"), /ela foi renomeada.*Reparar planilha/);
});

test('outro erro 400 e outros status continuam como estavam', async () => {
  await assert.rejects(failingLoad(400, 'Invalid value'), /erro 400/);
  await assert.rejects(failingLoad(500, 'Unable to parse range'), /erro 500/);
});

// Mês sem turnos: a frase aparece uma vez em cada forma de ver os dias.
for (const sub of ['calendario', 'lista', 'grade']) {
  test(`mês vazio em ${sub}: "Nenhum turno neste mês." uma vez só`, () => {
    const dom = fakeDom();
    const ctx = {
      route: { sub }, today: () => '2026-12-21', wide: () => true,
      records: { state: { loaded: true, records: [], params: [], conversion: [], classes: [], activities: [], month: '2026-12', status: 'idle' }, controller: {} },
      ui: { state: {}, set() {}, quiet() {} }, navigate() {},
    };
    const said = dom.all(monthView(ctx)).filter((n) => n.tag === 'p' && textOf(n) === 'Nenhum turno neste mês.');
    dom.restore();
    assert.equal(said.length, 1);
  });
}
