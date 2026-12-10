export function calculateOuderschapsverlof(amount) {
  return readManualAmount(amount);
}

function readManualAmount(value) {
  if (value === "") return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}
