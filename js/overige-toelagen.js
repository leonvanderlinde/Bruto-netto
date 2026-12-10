export function calculateOverigeToelagen(amount) {
  return readManualAmount(amount);
}

function readManualAmount(value) {
  if (value === "") return null;
  const parsedAmount = Number(value);
  return Number.isFinite(parsedAmount) && parsedAmount >= 0 ? parsedAmount : null;
}
