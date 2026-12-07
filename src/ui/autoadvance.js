// Campos de horário: quando a pessoa termina de digitar HH:MM, o foco passa para o próximo campo sozinho.
// O navegador já considera o horário válido quando falta só o segundo dígito dos minutos (digitar "1" vira "07:01"
// e espera o "0"), então o foco só muda depois de uma pequena pausa, sem nova digitação.
export const ADVANCE_DELAY_MS = 450;

const COMPLETE = /^\d{2}:\d{2}$/;

// Devolve um tratador de "input": use-o sozinho ou chame-o dentro do seu. nextId é o id do campo seguinte.
export function advanceOnComplete(nextId, delay = ADVANCE_DELAY_MS) {
  let timer = null;
  return (event) => {
    clearTimeout(timer);
    const input = event.target;
    const value = input.value;
    if (!COMPLETE.test(value)) return;
    timer = setTimeout(() => {
      // Só avança se a pessoa ainda está neste campo e não mexeu mais nele.
      if (document.activeElement !== input || input.value !== value) return;
      const next = document.getElementById(nextId);
      if (next && !next.disabled) next.focus();
    }, delay);
  };
}
