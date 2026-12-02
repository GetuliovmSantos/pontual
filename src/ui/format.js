// Formatos brasileiros para exibição.
const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export const formatHours = (minutes) => `${number.format(minutes / 60)} h`;
export const formatMoney = (value) => money.format(value);
