export function calculateGrossSalary(fullTimeSalary, workFactor) {
  if (fullTimeSalary === "" || workFactor === "") return null;
  const salary = Number(fullTimeSalary);
  const factor = Number(workFactor);
  if (!Number.isFinite(salary) || salary < 0 || !Number.isFinite(factor) || factor < 0) return null;
  return Math.round((salary * factor + Number.EPSILON) * 100) / 100;
}
