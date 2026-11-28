const formatters = new Map<string, Intl.NumberFormat>();

/** Formatea centavos como moneda local: 24990000 → "$ 249.900". */
export const formatMoney = (amountInCents: number, currency = 'COP'): string => {
  let formatter = formatters.get(currency);
  if (!formatter) {
    formatter = new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    });
    formatters.set(currency, formatter);
  }
  return formatter.format(amountInCents / 100);
};
