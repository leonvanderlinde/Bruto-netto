export function parseMonthFactor(value) {
  const input = String(value).trim();
  if (input === "") return null;

  const fraction = input.match(/^(\d+(?:[.,]\d+)?)\s*\/\s*(\d+(?:[.,]\d+)?)$/);
  const factor = fraction
    ? Number(fraction[1].replace(",", ".")) / Number(fraction[2].replace(",", "."))
    : Number(input.replace(",", "."));
  return Number.isFinite(factor) && factor >= 0 && factor <= 1 ? factor : null;
}

export function roundWorkFactor(value) {
  const factor = Number(String(value).replace(",", "."));
  return String(value).trim() !== "" && Number.isFinite(factor) && factor >= 0
    ? Math.round((factor + Number.EPSILON) * 10000) / 10000 : NaN;
}

export function calculateGrossSalary(fullTimeSalary, workFactor, monthFactor = 1) {
  if (fullTimeSalary === "" || String(workFactor).trim() === "") return null;
  const salary = Number(fullTimeSalary);
  const factor = Number(String(workFactor).replace(",", "."));
  const monthlyFactor = typeof monthFactor === "number" ? monthFactor : parseMonthFactor(monthFactor);
  if (!Number.isFinite(salary) || salary < 0 || !Number.isFinite(factor) || factor < 0
    || monthlyFactor === null || !Number.isFinite(monthlyFactor) || monthlyFactor < 0 || monthlyFactor > 1) {
    return null;
  }
  return Math.round((salary * factor * monthlyFactor + Number.EPSILON) * 100) / 100;
}
