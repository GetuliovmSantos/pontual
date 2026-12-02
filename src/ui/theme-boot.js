// Aplica o tema salvo antes de a página aparecer, para não piscar. Script comum (não módulo) no <head>.
try {
  const saved = localStorage.getItem('pontual.theme');
  if (saved === 'light' || saved === 'dark') document.documentElement.dataset.theme = saved;
} catch {
  // Sem acesso ao armazenamento: vale o tema do aparelho.
}
