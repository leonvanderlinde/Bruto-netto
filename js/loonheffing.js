const AGE_GROUPS = ["JONGER_DAN_AOW", "AOW_1946_EN_LATER", "AOW_1945_EN_EERDER"];

const TAX_GROUPS = { JONGER_DAN_AOW: "jonger", AOW_1946_EN_LATER: "aow_later", AOW_1945_EN_EERDER: "aow_eerder" };
const PARAMETERS = [
  "aow_leeftijd", "aow_geboortejaar_grens", "tabelloon_max", "tabelloon_stap", "tarief_boven_tabelloon",
  ...Object.values(TAX_GROUPS).flatMap((group) =>
    [1, 2, 3].flatMap((n) => ["grens", "tarief", "vast"].map((kind) => `belasting_${group}_${kind}_${n}`))),
  "ahk_afbouw_start", "ahk_afbouw_eind", "ahk_max_jonger", "ahk_tarief_jonger", "ahk_max_aow", "ahk_tarief_aow",
  "ouderenkorting_max", "ouderenkorting_afbouw_start", "ouderenkorting_afbouw_eind",
  "ouderenkorting_afbouw_tarief", "alleenstaande_ouderenkorting",
  "arbeidskorting_grens_2", "arbeidskorting_grens_3", "arbeidskorting_afbouw_start", "arbeidskorting_afbouw_eind",
  ...["jonger", "aow"].flatMap((group) => [
    ...[1, 2, 3].map((n) => `arbeidskorting_${group}_tarief_${n}`),
    `arbeidskorting_${group}_afbouw_tarief`,
    ...[1, 2, 3].map((n) => `arbeidskorting_${group}_max_${n}`),
  ]),
];

export function getLoonheffingParameters(rows, year) {
  if (year !== 2026 && year !== 2027) {
    throw new Error(`De officiële rekenvoorschriften voor ${year} zijn nog niet ingebouwd.`);
  }
  if (!Array.isArray(rows) || !rows.length || rows.some((row) => !(String(year) in row))) {
    throw new Error("De loonheffingstabel of jaarkolom ontbreekt.");
  }
  const byName = new Map();
  for (const row of rows) {
    if (byName.has(row.parameter)) throw new Error(`Dubbele parameter in loonheffing.csv: ${row.parameter}.`);
    byName.set(row.parameter, row);
  }
  const rekenjaar = year === 2027 && rows.every((row) => row["2027"] === "") ? 2026 : year;
  const values = {};
  for (const name of PARAMETERS) {
    const raw = byName.get(name)?.[rekenjaar];
    if (typeof raw !== "string" || !/^\d+(?:\.\d+)?$/.test(raw) || !Number.isFinite(Number(raw))) {
      throw new Error(`Ongeldige of ontbrekende parameter ${name} voor ${rekenjaar} in loonheffing.csv.`);
    }
    values[name] = Number(raw);
  }
  if (!Number.isInteger(values.aow_leeftijd) || values.aow_leeftijd <= 0
      || !Number.isInteger(values.aow_geboortejaar_grens) || values.tabelloon_stap <= 0
      || values.tabelloon_max <= 0) {
    throw new Error(`Ongeldige grenzen voor ${rekenjaar} in loonheffing.csv.`);
  }
  for (const group of Object.values(TAX_GROUPS)) {
    if (values[`belasting_${group}_grens_1`] !== 0
        || values[`belasting_${group}_grens_2`] <= values[`belasting_${group}_grens_1`]
        || values[`belasting_${group}_grens_3`] <= values[`belasting_${group}_grens_2`]) {
      throw new Error(`Ongeldige belastingschijven voor ${rekenjaar} in loonheffing.csv.`);
    }
  }
  if (values.ahk_afbouw_eind <= values.ahk_afbouw_start
      || values.ouderenkorting_afbouw_eind <= values.ouderenkorting_afbouw_start
      || values.arbeidskorting_grens_3 <= values.arbeidskorting_grens_2
      || values.arbeidskorting_afbouw_start <= values.arbeidskorting_grens_3
      || values.arbeidskorting_afbouw_eind <= values.arbeidskorting_afbouw_start) {
    throw new Error(`Ongeldige kortingsgrenzen voor ${rekenjaar} in loonheffing.csv.`);
  }
  return { values, rekenjaar };
}

const round = (value, decimals) => {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON * Math.abs(value)) * factor) / factor;
};
const floor = (value, decimals = 0) => {
  const factor = 10 ** decimals;
  return Math.floor((value + Number.EPSILON * Math.abs(value)) * factor) / factor;
};

export function getDefaultAgeGroup(birthDate, referenceDate, rows) {
  const parseDate = (value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const date = new Date(`${value}T00:00:00Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
  };
  const birth = parseDate(birthDate);
  const reference = parseDate(referenceDate);
  if (!birth || !reference || birth > reference) return null;
  const referenceYear = reference.getUTCFullYear();
  let values;
  try {
    ({ values } = getLoonheffingParameters(rows, referenceYear));
  } catch {
    return null;
  }
  const aowMonth = (birth.getUTCFullYear() + values.aow_leeftijd) * 12 + birth.getUTCMonth();
  if (referenceYear * 12 + reference.getUTCMonth() < aowMonth) return "JONGER_DAN_AOW";
  return birth.getUTCFullYear() <= values.aow_geboortejaar_grens ? "AOW_1945_EN_EERDER" : "AOW_1946_EN_LATER";
}

function calculateTax(yearWage, brackets) {
  const [start, rate, cumulative] = brackets.findLast(([from]) => yearWage > from) ?? brackets[0];
  return floor((yearWage - start) * rate + cumulative);
}

function calculateCredits(yearWage, group, applyEmploymentCredit, singleElderly, values) {
  const elderly = group !== "JONGER_DAN_AOW";
  const category = elderly ? "aow" : "jonger";
  const ahk = yearWage >= values.ahk_afbouw_eind ? 0
    : Math.ceil(round(Math.max(0, values[`ahk_max_${category}`]
      - Math.max(0, yearWage - values.ahk_afbouw_start) * values[`ahk_tarief_${category}`]), 5));
  const ouk = !elderly || yearWage >= values.ouderenkorting_afbouw_eind ? 0
    : Math.ceil(round(Math.max(0, values.ouderenkorting_max
      - Math.max(0, yearWage - values.ouderenkorting_afbouw_start) * values.ouderenkorting_afbouw_tarief), 5));
  let ark = 0;
  if (applyEmploymentCredit && yearWage < values.arbeidskorting_afbouw_eind) {
    const [r1, r2, r3] = [1, 2, 3].map((n) => values[`arbeidskorting_${category}_tarief_${n}`]);
    const [max1, max2, max3] = [1, 2, 3].map((n) => values[`arbeidskorting_${category}_max_${n}`]);
    const reduction = values[`arbeidskorting_${category}_afbouw_tarief`];
    const first = Math.min(max1, round(r1 * yearWage, 5));
    const second = Math.min(max2, first + round(r2 * Math.max(0, yearWage - values.arbeidskorting_grens_2), 5));
    const third = Math.min(max3, second + round(r3 * Math.max(0, yearWage - values.arbeidskorting_grens_3), 5));
    ark = Math.ceil(round(Math.max(0, third - round(reduction * Math.max(0, yearWage - values.arbeidskorting_afbouw_start), 5)), 5));
  }
  return [ahk, ouk, ark, elderly && singleElderly ? values.alleenstaande_ouderenkorting : 0];
}

export function calculateLoonheffing(input) {
  const { belastingjaar, loonVoorLoonheffing, leeftijdsgroep, loonheffingskorting,
    arbeidskortingVanToepassing, alleenstaandeOudere = false, rows } = input;
  if (!Number.isInteger(belastingjaar) || !Number.isFinite(loonVoorLoonheffing) || loonVoorLoonheffing < 0
      || !AGE_GROUPS.includes(leeftijdsgroep) || typeof loonheffingskorting !== "boolean"
      || typeof arbeidskortingVanToepassing !== "boolean" || typeof alleenstaandeOudere !== "boolean") {
    throw new Error("Ongeldige invoer voor loonheffing.");
  }
  const { values, rekenjaar } = getLoonheffingParameters(rows, belastingjaar);

  const monthWage = round(loonVoorLoonheffing, 2);
  const unroundedYearWage = round(monthWage * 12, 5);
  if (!Number.isSafeInteger(Math.round(monthWage * 100)) || !Number.isFinite(unroundedYearWage)) {
    throw new Error("Loon voor loonheffing is te groot.");
  }
  const maxTableWage = values.tabelloon_max;
  const wageStep = values.tabelloon_stap;
  const yearWage = unroundedYearWage <= maxTableWage
    ? Math.floor(unroundedYearWage / wageStep) * wageStep : unroundedYearWage;
  const tableYearWage = Math.min(yearWage, maxTableWage);
  const group = TAX_GROUPS[leeftijdsgroep];
  const brackets = [1, 2, 3].map((n) =>
    ["grens", "tarief", "vast"].map((kind) => values[`belasting_${group}_${kind}_${n}`]));
  const tableTax = calculateTax(tableYearWage, brackets);
  const theoreticalCredits = loonheffingskorting
    ? calculateCredits(tableYearWage, leeftijdsgroep, arbeidskortingVanToepassing, alleenstaandeOudere, values)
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
    const excess = floor(round((yearWage - maxTableWage) / 12, 5) * values.tarief_boven_tabelloon, 2);
    loonheffingMaand = round(loonheffingMaand + excess, 2);
    loonbelastingJaar = round((round(tableTax / 12, 2) + excess) * 12, 5);
  }
  return {
    belastingjaar, rekenjaar, loonVoorLoonheffing: monthWage, jaarloon: yearWage, loonbelastingJaar,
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
