// Rotas por endereço (#/hoje, #/mes/grade, #/ajustes/planilha): voltar e favoritos funcionam.
export const TABS = Object.freeze({
  mes: { label: 'Mês', subs: ['calendario', 'lista', 'grade', 'conferencias', 'consulta', 'meses', 'relatorios'] },
  hoje: { label: 'Hoje', subs: ['turno', 'periodo'] },
  ajustes: { label: 'Ajustes', subs: ['planilha', 'atividades', 'turmas', 'parametros', 'conversao', 'aparencia', 'conta'] },
});

// O calendário é a visão padrão do mês; a grade só é oferecida em tela larga, mas a rota dela sempre vale.
export function parseRoute(hash) {
  const [name, sub] = String(hash ?? '').replace(/^#\/?/, '').split('/');
  const tab = Object.hasOwn(TABS, name) ? name : 'mes';
  const { subs } = TABS[tab];
  if (subs.length === 0) return { tab, sub: null };
  return { tab, sub: subs.includes(sub) ? sub : subs[0] };
}

export const hrefFor = (tab, sub) => `#/${tab}${sub ? `/${sub}` : ''}`;
