export function calculateGrossSalary(fullTimeSalary, workFactor) {
  if (fullTimeSalary === "" || String(workFactor).trim() === "") return null;
  const salary = Number(fullTimeSalary);
  const factor = Number(String(workFactor).replace(",", "."));
  if (!Number.isFinite(salary) || salary < 0 || !Number.isFinite(factor) || factor < 0) return null;
  return Math.round((salary * factor + Number.EPSILON) * 100) / 100;
}
