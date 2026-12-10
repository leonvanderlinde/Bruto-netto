export function findSalary(rows, { cao, functiecategorie, schaal, trede, peildatum }) {
  const salaryDateColumns = rows.length > 0
    ? Object.keys(rows[0]).filter((key) => /^bedrag_\d{4}-\d{2}-\d{2}$/.test(key))
    : [];
  const applicableDates = salaryDateColumns
    .map((key) => key.slice("bedrag_".length))
    .filter((date) => date <= peildatum)
    .sort();
  const effectiveDate = applicableDates.at(-1);
  if (!effectiveDate) return null;

  const row = rows.find((item) =>
    item.cao.trim().toLocaleLowerCase("nl") === cao.trim().toLocaleLowerCase("nl")
    && item.functiecategorie.trim().toLocaleLowerCase("nl") === functiecategorie.trim().toLocaleLowerCase("nl")
    && item.schaal.trim() === schaal.trim()
    && item.trede.trim() === trede.trim(),
  );
  if (!row) return null;

  const salary = Number(row[`bedrag_${effectiveDate}`].replace(",", "."));
  return Number.isFinite(salary) && salary >= 0
    ? { amount: salary, effectiveDate }
    : null;
}
