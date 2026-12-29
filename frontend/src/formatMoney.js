const amount = new Intl.NumberFormat("en", {
  minimumFractionDigits: 4,
  maximumFractionDigits: 4,
});

export default function formatMoney(units, currency) {
  return amount.format(units / 10000) + "\u00a0" + currency;
}
