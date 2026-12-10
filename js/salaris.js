export function findSalary(rows, { cao, functiecategorie, schaal, trede, peildatum }) {
  const row = rows.find((item) =>
    item.cao.trim().toLocaleLowerCase("nl") === cao.trim().toLocaleLowerCase("nl")
    && item.functiecategorie.trim().toLocaleLowerCase("nl") === functiecategorie.trim().toLocaleLowerCase("nl")
    && item.schaal.trim() === schaal.trim()
    && item.trede.trim() === trede.trim(),
  );
  if (!row) return null;

  const effectiveDate = Object.keys(row)
    .filter((key) => /^bedrag_\d{4}-\d{2}-\d{2}$/.test(key))
    .map((key) => key.slice("bedrag_".length))
    .filter((date) => date <= peildatum && row[`bedrag_${date}`].trim() !== "")
    .sort()
    .at(-1);
  if (!effectiveDate) return null;

  const value = row[`bedrag_${effectiveDate}`].trim();
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(value)
    && !/^\d+\.\d{1,2}$/.test(value)) return null;
  const normalized = value.includes(",")
    ? value.replace(/\./g, "").replace(",", ".")
    : /^\d{1,3}(?:\.\d{3})+$/.test(value) ? value.replace(/\./g, "") : value;
  const salary = Number(normalized);
  return Number.isFinite(salary) && salary >= 0
    ? { amount: salary, effectiveDate }
    : null;
}
