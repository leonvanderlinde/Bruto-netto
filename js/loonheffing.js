const AGE_GROUPS = ["JONGER_DAN_AOW", "AOW_1946_EN_LATER", "AOW_1945_EN_EERDER"];
const REQUIRED_PARAMETERS = [
  "ahk_max_jonger", "ahk_max_aow", "ahk_afbouw_start", "ahk_afbouw_pct_jonger",
  "ahk_afbouw_pct_aow", "ahk_afbouw_eind", "ouderenkorting_max",
  "ouderenkorting_afbouw_start", "ouderenkorting_afbouw_pct", "ouderenkorting_afbouw_eind",
  "alleenstaande_ouderenkorting",
];

export function getDefaultAgeGroup(birthDate, referenceDate) {
  const parseDate = (value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const date = new Date(`${value}T00:00:00Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
  };
  const birth = parseDate(birthDate);
  const reference = parseDate(referenceDate);
  if (!birth || !reference || birth > reference) return null;
  const cutoff = new Date(birth);
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() + 67);
  if (reference <= cutoff) return "JONGER_DAN_AOW";
  return birth.getUTCFullYear() <= 1945 ? "AOW_1945_EN_EERDER" : "AOW_1946_EN_LATER";
}

function numberValue(value, label) {
  if (value === undefined || value === null || String(value).trim() === "") {
    throw new Error(`Ontbrekende waarde: ${label}.`);
  }
  const number = Number(value);
  if (!Number.isFinite(number)) throw new Error(`Ongeldige waarde: ${label}.`);
  return number;
}

export function getParameters(rows, belastingjaar) {
  const parameters = {};
  for (const row of rows) {
    if (!REQUIRED_PARAMETERS.includes(row.parameter) && !row[belastingjaar]) continue;
    if (Object.hasOwn(parameters, row.parameter)) throw new Error(`Dubbele parameter: ${row.parameter}.`);
    const value = numberValue(row[belastingjaar], `${row.parameter} (${belastingjaar})`);
    if (value < 0 || (row.parameter.includes("_pct") && value > 1)) {
      throw new Error(`Ongeldige parameter: ${row.parameter}.`);
    }
    parameters[row.parameter] = value;
  }
  for (const key of REQUIRED_PARAMETERS) {
    if (!Object.hasOwn(parameters, key)) throw new Error(`Ontbrekende parameter: ${key} (${belastingjaar}).`);
  }
  if (parameters.ahk_afbouw_eind < parameters.ahk_afbouw_start
      || parameters.ouderenkorting_afbouw_eind < parameters.ouderenkorting_afbouw_start) {
    throw new Error("Ongeldige afbouwgrenzen.");
  }
  return parameters;
}

export function getStaffels(rows, belastingjaar) {
  const year = String(belastingjaar);
  if (!rows.some((row) => Object.hasOwn(row, year))) {
    throw new Error(`Geen loonheffingsstaffels voor ${year}.`);
  }
  const activeRows = rows.filter((row) => row[year] === "1");
  if (rows.some((row) => row[year] !== "" && row[year] !== undefined && row[year] !== "0" && row[year] !== "1")) {
    throw new Error(`Ongeldige jaaraanduiding in loonheffingsstaffels voor ${year}.`);
  }
  const groups = {};
  for (const row of activeRows) {
    if (!["BELASTING", "ARBEIDSKORTING"].includes(row.regeling) || !AGE_GROUPS.includes(row.groep)) {
      throw new Error(`Onbekende regeling of leeftijdsgroep: ${row.regeling}/${row.groep}.`);
    }
    const volgorde = numberValue(row.volgorde, "volgorde");
    const van = numberValue(row.van, "staffelgrens van");
    const tot = row.tot === "" ? Infinity : numberValue(row.tot, "staffelgrens tot");
    const percentage = numberValue(row.percentage, "staffelpercentage");
    const vasteWaarde = numberValue(row.vaste_waarde, "vaste waarde");
    const validType = row.regeling === "BELASTING"
      ? row.berekeningstype === "SCHIJF" && percentage >= 0
      : (row.berekeningstype === "OPBOUW" && percentage >= 0)
        || (row.berekeningstype === "AFBOUW" && percentage <= 0);
    if (!Number.isInteger(volgorde) || volgorde < 1 || van < 0 || tot <= van
        || Math.abs(percentage) > 1 || vasteWaarde < 0 || !validType) {
      throw new Error(`Ongeldige staffel: ${row.regeling}/${row.groep}/${row.volgorde}.`);
    }
    const key = `${row.regeling}/${row.groep}`;
    (groups[key] ??= []).push({ volgorde, van, tot, percentage, vasteWaarde, type: row.berekeningstype });
  }
  for (const regeling of ["BELASTING", "ARBEIDSKORTING"]) {
    for (const groep of AGE_GROUPS) {
      const key = `${regeling}/${groep}`;
      const staffels = groups[key];
      if (!staffels?.length) throw new Error(`Ontbrekende staffels: ${key} (${year}).`);
      staffels.sort((a, b) => a.volgorde - b.volgorde);
      let next = 0;
      const orders = new Set();
      for (const [index, staffel] of staffels.entries()) {
        if (orders.has(staffel.volgorde) || staffel.van !== next
            || (staffel.tot === Infinity) !== (index === staffels.length - 1)) {
          throw new Error(`Ongeldige volgorde of grenzen: ${key}.`);
        }
        orders.add(staffel.volgorde);
        next = staffel.tot;
      }
    }
  }
  return groups;
}

export function calculateAlgemeneHeffingskorting(jaarloon, parameters, leeftijdsgroep) {
  const jonger = leeftijdsgroep === "JONGER_DAN_AOW";
  if (jaarloon >= parameters.ahk_afbouw_eind) return 0;
  const maximum = jonger ? parameters.ahk_max_jonger : parameters.ahk_max_aow;
  const percentage = jonger ? parameters.ahk_afbouw_pct_jonger : parameters.ahk_afbouw_pct_aow;
  return Math.max(0, maximum - Math.max(0, jaarloon - parameters.ahk_afbouw_start) * percentage);
}

export function calculateOuderenkorting(jaarloon, parameters, leeftijdsgroep) {
  if (leeftijdsgroep === "JONGER_DAN_AOW" || jaarloon >= parameters.ouderenkorting_afbouw_eind) return 0;
  return Math.max(0, parameters.ouderenkorting_max
    - Math.max(0, jaarloon - parameters.ouderenkorting_afbouw_start) * parameters.ouderenkorting_afbouw_pct);
}

export function calculateLoonheffing(input, parameterRows, staffelRows) {
  const { belastingjaar, loonVoorLoonheffing, leeftijdsgroep, loonheffingskorting,
    arbeidskortingVanToepassing, alleenstaandeOudere = false } = input;
  if (!Number.isInteger(belastingjaar) || !Number.isFinite(loonVoorLoonheffing) || loonVoorLoonheffing < 0
      || !AGE_GROUPS.includes(leeftijdsgroep) || typeof loonheffingskorting !== "boolean"
      || typeof arbeidskortingVanToepassing !== "boolean" || typeof alleenstaandeOudere !== "boolean") {
    throw new Error("Ongeldige invoer voor loonheffing.");
  }
  const jaarloon = loonVoorLoonheffing * 12;
  if (!Number.isFinite(jaarloon)) throw new Error("Jaarloon is te groot.");
  const parameters = getParameters(parameterRows, belastingjaar);
  const staffels = getStaffels(staffelRows, belastingjaar);
  const loonbelastingJaar = staffels[`BELASTING/${leeftijdsgroep}`].reduce(
    (sum, schijf) => sum + Math.max(0, Math.min(jaarloon, schijf.tot) - schijf.van) * schijf.percentage, 0,
  );
  const algemeneHeffingskorting = loonheffingskorting
    ? calculateAlgemeneHeffingskorting(jaarloon, parameters, leeftijdsgroep) : 0;
  const arbeidsstaffel = staffels[`ARBEIDSKORTING/${leeftijdsgroep}`]
    .find((staffel) => jaarloon >= staffel.van && jaarloon < staffel.tot);
  const arbeidskorting = loonheffingskorting && arbeidskortingVanToepassing
    ? Math.max(0, arbeidsstaffel.vasteWaarde + (jaarloon - arbeidsstaffel.van) * arbeidsstaffel.percentage) : 0;
  const ouderenkorting = loonheffingskorting ? calculateOuderenkorting(jaarloon, parameters, leeftijdsgroep) : 0;
  const alleenstaandeOuderenkorting = loonheffingskorting && alleenstaandeOudere
    ? parameters.alleenstaande_ouderenkorting : 0;
  const loonheffingJaar = Math.max(0, loonbelastingJaar - algemeneHeffingskorting - arbeidskorting
    - ouderenkorting - alleenstaandeOuderenkorting);
  return { belastingjaar, loonVoorLoonheffing, jaarloon, loonbelastingJaar, algemeneHeffingskorting,
    arbeidskorting, ouderenkorting, alleenstaandeOuderenkorting, loonheffingJaar,
    loonheffingMaand: Math.round(loonheffingJaar / 12) };
}

export function readManualAmount(value) {
  if (value === "") return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}
