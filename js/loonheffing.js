const TAX_YEAR = "2026";
const GENERAL_CREDIT = {
  maximum: 3115,
  phaseOutFrom: 29736,
  phaseOutRate: 0.06398,
};
const EMPLOYMENT_CREDIT = {
  firstLimit: 11965,
  secondLimit: 25845,
  thirdLimit: 45592,
  phaseOutLimit: 132920,
};

export function calculateLoonheffing(monthlyGross, taxRows) {
  const gross = Number(monthlyGross);
  if (monthlyGross === "" || monthlyGross === null || !Number.isFinite(gross) || gross < 0) return null;

  const annualIncome = gross * 12;
  if (!Number.isFinite(annualIncome)) return null;
  const brackets = getTaxBrackets(taxRows);
  if (!brackets) return null;

  const taxBeforeCredits = brackets.reduce((total, bracket) => {
    const taxableInBracket = Math.max(0, Math.min(annualIncome, bracket.to) - bracket.from);
    return total + taxableInBracket * bracket.rate;
  }, 0);
  const generalCredit = Math.max(
    0,
    GENERAL_CREDIT.maximum - Math.max(0, annualIncome - GENERAL_CREDIT.phaseOutFrom) * GENERAL_CREDIT.phaseOutRate,
  );
  const employmentCredit = calculateEmploymentCredit(annualIncome);
  const annualTax = Math.max(0, taxBeforeCredits - generalCredit - employmentCredit);

  return Math.round((annualTax / 12 + Number.EPSILON) * 100) / 100;
}

export function readManualAmount(value) {
  if (value === "") return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}

function getTaxBrackets(rows) {
  if (!Array.isArray(rows)) return null;

  const brackets = rows
    .filter((row) => row.belastingjaar === TAX_YEAR)
    .map((row) => ({
      from: Number(row.schijf_vanaf),
      to: row.schijf_tot === "" ? Infinity : Number(row.schijf_tot),
      rate: Number(row.tarief),
    }))
    .sort((left, right) => left.from - right.from);

  if (brackets.length === 0) return null;

  let nextLowerBound = 0;
  for (const [index, bracket] of brackets.entries()) {
    if (
      !Number.isFinite(bracket.from)
      || bracket.from !== nextLowerBound
      || !(Number.isFinite(bracket.to) || bracket.to === Infinity)
      || bracket.to <= bracket.from
      || !Number.isFinite(bracket.rate)
      || bracket.rate < 0
      || bracket.rate > 1
      || (index === brackets.length - 1) !== (bracket.to === Infinity)
    ) {
      return null;
    }
    nextLowerBound = bracket.to;
  }

  return brackets;
}

function calculateEmploymentCredit(income) {
  const { firstLimit, secondLimit, thirdLimit, phaseOutLimit } = EMPLOYMENT_CREDIT;
  if (income <= firstLimit) return income * 0.08324;
  if (income <= secondLimit) return 996 + (income - firstLimit) * 0.31009;
  if (income <= thirdLimit) return 5300 + (income - secondLimit) * 0.0195;
  if (income <= phaseOutLimit) return Math.max(0, 5685 - (income - thirdLimit) * 0.0651);
  return 0;
}
