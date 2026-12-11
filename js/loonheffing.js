const AGE_GROUPS = ["JONGER_DAN_AOW", "AOW_1946_EN_LATER", "AOW_1945_EN_EERDER"];

// Rekenvoorschriften loonadministratie 2026, versie 2, tabellen 1a en 2 t/m 6.
const TAX_2026 = {
  maxTableWage: 133110,
  wageStep: 54,
  tax: {
    JONGER_DAN_AOW: [[0, 0.3575, 0], [38883, 0.3756, 13900], [78426, 0.495, 28752]],
    AOW_1946_EN_LATER: [[0, 0.1785, 0], [38883, 0.3756, 6940], [78426, 0.495, 21792]],
    AOW_1945_EN_EERDER: [[0, 0.1785, 0], [41123, 0.3756, 7340], [78426, 0.495, 21351]],
  },
  credits: {
    JONGER_DAN_AOW: { ahk: 3115, ahkRate: 0.06398, rates: [0.08324, 0.31009, 0.01950, 0.06510], caps: [996, 5300, 5685] },
    AOW_1946_EN_LATER: { ahk: 1556, ahkRate: 0.03195, rates: [0.04156, 0.15483, 0.00974, 0.03250], caps: [498, 2647, 2840] },
    AOW_1945_EN_EERDER: { ahk: 1556, ahkRate: 0.03195, rates: [0.04156, 0.15483, 0.00974, 0.03250], caps: [498, 2647, 2840] },
  },
};

const round = (value, decimals) => {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON * Math.abs(value)) * factor) / factor;
};
const floor = (value, decimals = 0) => {
  const factor = 10 ** decimals;
  return Math.floor((value + Number.EPSILON * Math.abs(value)) * factor) / factor;
};

export function getDefaultAgeGroup(birthDate, referenceDate) {
  const parseDate = (value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const date = new Date(`${value}T00:00:00Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
  };
  const birth = parseDate(birthDate);
  const reference = parseDate(referenceDate);
  if (!birth || !reference || birth > reference) return null;
  const referenceYear = reference.getUTCFullYear();
  if (referenceYear !== 2026 && referenceYear !== 2027) return null;
  const aowMonth = (birth.getUTCFullYear() + 67) * 12 + birth.getUTCMonth();
  if (referenceYear * 12 + reference.getUTCMonth() < aowMonth) return "JONGER_DAN_AOW";
  return birth.getUTCFullYear() <= 1945 ? "AOW_1945_EN_EERDER" : "AOW_1946_EN_LATER";
}

function calculateTax(yearWage, brackets) {
  const [start, rate, cumulative] = brackets.findLast(([from]) => yearWage > from) ?? brackets[0];
  return floor((yearWage - start) * rate + cumulative);
}

function calculateCredits(yearWage, group, applyEmploymentCredit, singleElderly) {
  const config = TAX_2026.credits[group];
  const ahk = yearWage >= 78426 ? 0
    : Math.ceil(round(Math.max(0, config.ahk - Math.max(0, yearWage - 29736) * config.ahkRate), 5));
  const elderly = group !== "JONGER_DAN_AOW";
  const ouk = !elderly || yearWage >= 59782 ? 0
    : Math.ceil(round(Math.max(0, 2067 - Math.max(0, yearWage - 46002) * 0.15), 5));
  let ark = 0;
  if (applyEmploymentCredit && yearWage < 132920) {
    const [r1, r2, r3, reduction] = config.rates;
    const [max1, max2, max3] = config.caps;
    const first = Math.min(max1, round(r1 * yearWage, 5));
    const second = Math.min(max2, first + round(r2 * Math.max(0, yearWage - 11965), 5));
    const third = Math.min(max3, second + round(r3 * Math.max(0, yearWage - 25845), 5));
    ark = Math.ceil(round(Math.max(0, third - round(reduction * Math.max(0, yearWage - 45592), 5)), 5));
  }
  return [ahk, ouk, ark, elderly && singleElderly ? 540 : 0];
}

export function calculateLoonheffing(input) {
  const { belastingjaar, loonVoorLoonheffing, leeftijdsgroep, loonheffingskorting,
    arbeidskortingVanToepassing, alleenstaandeOudere = false } = input;
  if (!Number.isInteger(belastingjaar) || !Number.isFinite(loonVoorLoonheffing) || loonVoorLoonheffing < 0
      || !AGE_GROUPS.includes(leeftijdsgroep) || typeof loonheffingskorting !== "boolean"
      || typeof arbeidskortingVanToepassing !== "boolean" || typeof alleenstaandeOudere !== "boolean") {
    throw new Error("Ongeldige invoer voor loonheffing.");
  }
  if (belastingjaar !== 2026 && belastingjaar !== 2027) {
    throw new Error(`De officiële rekenvoorschriften voor ${belastingjaar} zijn nog niet ingebouwd.`);
  }

  const monthWage = round(loonVoorLoonheffing, 2);
  const unroundedYearWage = round(monthWage * 12, 5);
  if (!Number.isSafeInteger(Math.round(monthWage * 100)) || !Number.isFinite(unroundedYearWage)) {
    throw new Error("Loon voor loonheffing is te groot.");
  }
  const { maxTableWage, wageStep, tax } = TAX_2026;
  const yearWage = unroundedYearWage <= maxTableWage
    ? Math.floor(unroundedYearWage / wageStep) * wageStep : unroundedYearWage;
  const tableYearWage = Math.min(yearWage, maxTableWage);
  const tableTax = calculateTax(tableYearWage, tax[leeftijdsgroep]);
  const theoreticalCredits = loonheffingskorting
    ? calculateCredits(tableYearWage, leeftijdsgroep, arbeidskortingVanToepassing, alleenstaandeOudere)
    : [0, 0, 0, 0];
  let remaining = tableTax;
  const [algemeneHeffingskorting, ouderenkorting, arbeidskorting, alleenstaandeOuderenkorting] =
    theoreticalCredits.map((credit) => {
      const applied = Math.min(remaining, credit);
      remaining -= applied;
      return applied;
    });

  let loonheffingMaand = round(remaining / 12, 2);
  let loonbelastingJaar = tableTax;
  if (yearWage > maxTableWage) {
    const excess = floor(round((yearWage - maxTableWage) / 12, 5) * 0.495, 2);
    loonheffingMaand = round(loonheffingMaand + excess, 2);
    loonbelastingJaar = round((round(tableTax / 12, 2) + excess) * 12, 5);
  }
  return {
    belastingjaar, rekenjaar: 2026, loonVoorLoonheffing: monthWage, jaarloon: yearWage, loonbelastingJaar,
    algemeneHeffingskorting, arbeidskorting, ouderenkorting, alleenstaandeOuderenkorting,
    loonheffingJaar: yearWage <= maxTableWage ? remaining : round(loonheffingMaand * 12, 5),
    loonheffingMaand,
  };
}

export function readManualAmount(value) {
  if (value === "") return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}
