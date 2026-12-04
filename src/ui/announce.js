// Anúncios para leitor de tela numa região fixa de index.html, fora da área que é redesenhada.
export function createAnnouncer(find, later = (fn) => setTimeout(fn, 100)) {
  let shown = new Set();
  // Esvaziar antes faz o leitor repetir um texto igual ao anterior.
  const say = (text) => {
    const region = find();
    if (!region) return;
    region.textContent = '';
    later(() => { region.textContent = text; });
  };
  return {
    say,
    // texts: as mensagens que estão na tela agora; só as que acabaram de aparecer são anunciadas.
    update(texts) {
      const fresh = texts.filter((text) => !shown.has(text));
      shown = new Set(texts);
      if (fresh.length > 0) say(fresh.join(' '));
    },
  };
}

export const announcer = createAnnouncer(() => document.getElementById('live'));
