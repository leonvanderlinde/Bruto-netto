import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseCsv } from "../js/csv.js";
import { calculateLoonheffing, getDefaultAgeGroup, getParameters, getStaffels } from "../js/loonheffing.js";

const parameters = parseCsv(readFileSync(new URL("../data/loonheffing.csv", import.meta.url), "utf8"));
const rows = parseCsv(readFileSync(new URL("../data/loonheffing_staffels.csv", import.meta.url), "utf8"));
const config = getParameters(parameters, 2027);
const staffels = getStaffels(rows, 2027);
const groups = ["JONGER_DAN_AOW", "AOW_1946_EN_LATER", "AOW_1945_EN_EERDER"];
const input = {
  belastingjaar: 2027, loonVoorLoonheffing: 0, leeftijdsgroep: groups[0],
  loonheffingskorting: true, arbeidskortingVanToepassing: true,
};
const calculate = (jaarloon, options = {}) => calculateLoonheffing({
  ...input, loonVoorLoonheffing: jaarloon / 12, ...options,
}, parameters, rows);
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-7, `${actual} != ${expected}`);

test("age group follows reference date and birth year", () => {
  assert.equal(getDefaultAgeGroup("2001-01-01", "2027-01-01"), groups[0]);
  assert.equal(getDefaultAgeGroup("1960-05-01", "2027-04-30"), groups[0]);
  assert.equal(getDefaultAgeGroup("1960-05-01", "2027-05-01"), groups[0]);
  assert.equal(getDefaultAgeGroup("1960-05-01", "2027-05-02"), groups[1]);
  assert.equal(getDefaultAgeGroup("1946-01-01", "2027-01-01"), groups[1]);
  assert.equal(getDefaultAgeGroup("1945-12-31", "2027-01-01"), groups[2]);
  assert.equal(getDefaultAgeGroup("1960-02-29", "2027-03-01"), groups[0]);
  assert.equal(getDefaultAgeGroup("1960-02-29", "2027-03-02"), groups[1]);
  assert.equal(getDefaultAgeGroup("", "2027-01-01"), null);
  assert.equal(getDefaultAgeGroup("1960-02-30", "2027-01-01"), null);
  assert.equal(getDefaultAgeGroup("2027-01-02", "2027-01-01"), null);
});

for (const groep of groups) {
  test(`belastingstaffels at every boundary: ${groep}`, () => {
    const brackets = staffels[`BELASTING/${groep}`];
    const incomes = new Set([0, 1, ...brackets.flatMap(({ tot }) =>
      Number.isFinite(tot) ? [tot - 1, tot, tot + 1] : [])]);
    for (const income of incomes) {
      const result = calculate(income, { leeftijdsgroep: groep, loonheffingskorting: false });
      const expected = brackets.reduce((sum, bracket) =>
        sum + Math.max(0, Math.min(income - bracket.van, bracket.tot - bracket.van)) * bracket.percentage, 0);
      close(result.loonbelastingJaar, expected);
      close(result.loonheffingJaar, expected);
      assert.equal(result.loonheffingMaand, Math.round(expected / 12));
      assert.equal(result.algemeneHeffingskorting, 0);
      assert.equal(result.arbeidskorting, 0);
    }
  });

  test(`heffingskortingen at transition points: ${groep}`, () => {
    const aow = groep !== groups[0];
    const max = aow ? config.ahk_max_aow : config.ahk_max_jonger;
    const pct = aow ? config.ahk_afbouw_pct_aow : config.ahk_afbouw_pct_jonger;
    for (const income of [0, config.ahk_afbouw_start - 1, config.ahk_afbouw_start,
      config.ahk_afbouw_start + 1, config.ahk_afbouw_eind - 1,
      config.ahk_afbouw_eind, config.ahk_afbouw_eind + 1]) {
      const result = calculate(income, { leeftijdsgroep: groep });
      close(result.algemeneHeffingskorting, income >= config.ahk_afbouw_eind ? 0
        : Math.max(0, max - Math.max(0, income - config.ahk_afbouw_start) * pct));
    }
    for (const income of [config.ouderenkorting_afbouw_start - 1, config.ouderenkorting_afbouw_start,
      config.ouderenkorting_afbouw_start + 1, config.ouderenkorting_afbouw_eind - 1,
      config.ouderenkorting_afbouw_eind, config.ouderenkorting_afbouw_eind + 1]) {
      const result = calculate(income, { leeftijdsgroep: groep });
      close(result.ouderenkorting, !aow || income >= config.ouderenkorting_afbouw_eind ? 0
        : Math.max(0, config.ouderenkorting_max
          - Math.max(0, income - config.ouderenkorting_afbouw_start) * config.ouderenkorting_afbouw_pct));
    }
    const brackets = staffels[`ARBEIDSKORTING/${groep}`];
    for (const bracket of brackets) {
      for (const income of [bracket.van, bracket.van + 1, ...(bracket.van ? [bracket.van - 1] : [])]) {
        const applicable = brackets.find((item) => income >= item.van && income < item.tot);
        const result = calculate(income, { leeftijdsgroep: groep });
        close(result.arbeidskorting, Math.max(0, applicable.vasteWaarde
          + (income - applicable.van) * applicable.percentage));
        assert.equal(calculate(income, { leeftijdsgroep: groep, arbeidskortingVanToepassing: false }).arbeidskorting, 0);
      }
    }
  });
}

test("credits, annual result, rounding, and minimum are applied together", () => {
  const result = calculate(60000, { leeftijdsgroep: groups[1], alleenstaandeOudere: true });
  assert.equal(result.alleenstaandeOuderenkorting, config.alleenstaande_ouderenkorting);
  close(result.loonheffingJaar, Math.max(0, result.loonbelastingJaar - result.algemeneHeffingskorting
    - result.arbeidskorting - result.ouderenkorting - result.alleenstaandeOuderenkorting));
  assert.equal(result.loonheffingMaand, Math.round(result.loonheffingJaar / 12));
  assert.equal(calculate(1, { alleenstaandeOudere: true }).loonheffingJaar, 0);
  assert.equal(calculate(60000).alleenstaandeOuderenkorting, 0);
  assert.equal(calculate(60000, { loonheffingskorting: false, alleenstaandeOudere: true }).alleenstaandeOuderenkorting, 0);
});

test("invalid inputs and unavailable years fail explicitly", () => {
  assert.throws(() => calculate(-1), /invoer/);
  assert.throws(() => calculate(1, { belastingjaar: 2028 }), /Ontbrekende waarde/);
  assert.throws(() => calculate(1, { leeftijdsgroep: "onbekend" }), /invoer/);
  assert.throws(() => calculate(1, { loonheffingskorting: "ja" }), /invoer/);
});

test("parameters and staffels are validated", () => {
  const changeParameter = (name, value) => parameters.map((row) =>
    row.parameter === name ? { ...row, 2027: value } : row);
  for (const value of ["", "abc", "-1", "1.1"]) {
    assert.throws(() => getParameters(changeParameter("ahk_afbouw_pct_jonger", value), 2027));
  }
  assert.throws(() => getParameters(parameters.filter((row) => row.parameter !== "ahk_max_aow"), 2027));
  const changeRow = (index, values) => rows.map((row, i) => i === index ? { ...row, ...values } : row);
  assert.throws(() => getStaffels(changeRow(1, { volgorde: "1" }), 2027));
  assert.throws(() => getStaffels(changeRow(1, { van: "1" }), 2027));
  assert.throws(() => getStaffels(changeRow(0, { percentage: "abc" }), 2027));
  assert.throws(() => getStaffels(changeRow(2, { tot: "100000" }), 2027));
  assert.throws(() => getStaffels(changeRow(0, { tot: "" }), 2027));
  assert.throws(() => getStaffels(rows, 2028));
});

test("a new year and extra tax brackets use only table data", () => {
  const nextParams = parameters.map((row) => ({ ...row, 2028: row["2027"] }));
  const nextRows = rows.map((row) => ({ ...row, 2028: row["2027"] }));
  const first = nextRows.find((row) => row.regeling === "BELASTING" && row.groep === groups[0]);
  const second = nextRows.find((row) => row.regeling === "BELASTING" && row.groep === groups[0] && row.volgorde === "2");
  first.tot = "10000";
  nextRows.push({ ...first, volgorde: "1.5", van: "10000", tot: second.van });
  // Use integer ordering without changing the table's other age groups.
  nextRows.filter((row) => row.regeling === "BELASTING" && row.groep === groups[0]).forEach((row) => {
    row.volgorde = row.volgorde === "1.5" ? "2" : String(Number(row.volgorde) >= 2 ? Number(row.volgorde) + 1 : 1);
  });
  const result = calculateLoonheffing({ ...input, belastingjaar: 2028, loonVoorLoonheffing: 5000,
    loonheffingskorting: false }, nextParams, nextRows);
  close(result.loonbelastingJaar, 39337 * 0.3584 + (60000 - 39337) * 0.3802);
});
