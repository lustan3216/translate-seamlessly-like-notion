export function creemPrice(offer: { amount: number; currency: string }, locale = "en") {
  const formatter = new Intl.NumberFormat(locale, {
    style: "currency", currency: offer.currency, currencyDisplay: "code",
  });
  const value = offer.amount / 10 ** formatter.resolvedOptions().maximumFractionDigits;
  return { formatter, value };
}
