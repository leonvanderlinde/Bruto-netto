import test from "node:test";
import assert from "node:assert/strict";
import { calculateLoonheffing, getDefaultAgeGroup } from "../js/loonheffing.js";

const input = {
  belastingjaar: 2026,
  loonVoorLoonheffing: 0,
  leeftijdsgroep: "JONGER_DAN_AOW",
  loonheffingskorting: true,
  arbeidskortingVanToepassing: true,
};
const calculate = (loonVoorLoonheffing, options = {}) =>
  calculateLoonheffing({ ...input, loonVoorLoonheffing, ...options });

test("AOW table applies from the start of the month of the 67th birthday in 2026 and 2027", () => {
  assert.equal(getDefaultAgeGroup("1959-05-25", "2026-04-30"), "JONGER_DAN_AOW");
  assert.equal(getDefaultAgeGroup("1959-05-25", "2026-05-01"), "AOW_1946_EN_LATER");
  assert.equal(getDefaultAgeGroup("1945-12-31", "2026-01-01"), "AOW_1945_EN_EERDER");
  assert.equal(getDefaultAgeGroup("1960-05-25", "2027-05-01"), "AOW_1946_EN_LATER");
  assert.equal(getDefaultAgeGroup("1960-05-25", "2028-05-01"), null);
  assert.equal(getDefaultAgeGroup("1960-02-30", "2026-01-01"), null);
  assert.equal(getDefaultAgeGroup("2027-01-01", "2026-01-01"), null);
});

// https://download.belastingdienst.nl/belastingdienst/dl/rekenhulpen/loonheffing/2026/v01/pdf/wit_mnd_nl_std_20260101.pdf
test("monthly withholding matches published white table values", () => {
  const rows = [
    // wage, younger without credit, younger with credit, applied employment credit
    [1332, 476.17, 29.67, 186.92],
    [1665, 595.17, 45.42, 290.17],
    [1998, 714.25, 61.25, 393.42],
    [2164.5, 773.75, 72.25, 441.92],
    [2326.5, 831.67, 127, 445.08],
    [2493, 891.17, 184.17, 448.33],
    [3150, 1126.08, 448.25, null],
  ];
  for (const [wage, without, withCredit, employmentCredit] of rows) {
    assert.equal(calculate(wage, { loonheffingskorting: false }).loonheffingMaand, without);
    const result = calculate(wage);
    assert.equal(result.loonheffingMaand, withCredit);
    if (employmentCredit !== null) assert.equal(Math.round(result.arbeidskorting / 12 * 100) / 100, employmentCredit);
  }
});

test("AOW credits are capped in the prescribed order", () => {
  const options = { leeftijdsgroep: "AOW_1946_EN_LATER" };
  const result = calculate(1998, options);
  assert.equal(result.loonheffingMaand, 0);
  assert.equal(result.loonbelastingJaar, 4279);
  assert.equal(result.algemeneHeffingskorting, 1556);
  assert.equal(result.ouderenkorting, 2067);
  assert.equal(result.arbeidskorting, 656);
  assert.equal(result.alleenstaandeOuderenkorting, 0);
  const single = calculate(1998, { ...options, alleenstaandeOudere: true });
  assert.equal(single.arbeidskorting, 656);
  assert.equal(single.alleenstaandeOuderenkorting, 0);
  assert.equal(calculate(4000.5, options).loonheffingMaand, 405.33);
  assert.equal(calculate(4000.5, { leeftijdsgroep: "AOW_1945_EN_EERDER" }).loonheffingMaand, 368.58);
  assert.equal(calculate(4000.5, { ...options, alleenstaandeOudere: true }).loonheffingMaand, 360.33);
});

test("employment credit and tax credits apply only when enabled", () => {
  assert.equal(calculate(4000, { loonheffingskorting: false }).arbeidskorting, 0);
  assert.equal(calculate(4000, { arbeidskortingVanToepassing: false }).arbeidskorting, 0);
  assert.equal(calculate(4000, { alleenstaandeOudere: true }).alleenstaandeOuderenkorting, 0);
  assert.ok(calculate(4000, { arbeidskortingVanToepassing: false }).loonheffingMaand > calculate(4000).loonheffingMaand);
});

test("monthly table wage steps and maximum are handled correctly", () => {
  assert.equal(calculate(2164.5).jaarloon, 25974);
  assert.equal(calculate(2168.99).jaarloon, 25974);
  assert.equal(calculate(2169).jaarloon, 26028);
  assert.equal(calculate(2168.99).loonheffingMaand, 72.25);
  assert.equal(calculate(11092.5).loonheffingMaand, 4651.67);
  assert.equal(calculate(11092.51).loonheffingMaand, 4651.67);
  assert.equal(calculate(11192.51).loonheffingMaand, 4701.17);
  assert.equal(calculate(11192.51, { leeftijdsgroep: "AOW_1945_EN_EERDER" }).loonheffingMaand, 4084.42);
  assert.equal(calculate(11192.51, { leeftijdsgroep: "AOW_1945_EN_EERDER", alleenstaandeOudere: true }).loonheffingMaand, 4039.42);
});

test("employment credit has no unexplained jump near the 2026 transitions", () => {
  for (const boundary of [11965, 25845, 45592, 132920]) {
    const before = calculate(Math.floor(boundary / 54) * 4.5);
    const after = calculate(Math.ceil(boundary / 54) * 4.5);
    assert.ok(Math.abs(after.arbeidskorting - before.arbeidskorting) < 20);
  }
});

test("2027 uses the 2026 calculations and reports the calculation year", () => {
  for (const wage of [0, 1332, 3000, 4000.5, 11192.51]) {
    for (const leeftijdsgroep of ["JONGER_DAN_AOW", "AOW_1946_EN_LATER", "AOW_1945_EN_EERDER"]) {
      for (const loonheffingskorting of [false, true]) {
        const options = { leeftijdsgroep, loonheffingskorting };
        const result2026 = calculate(wage, options);
        const result2027 = calculate(wage, { ...options, belastingjaar: 2027 });
        assert.deepEqual(result2027, { ...result2026, belastingjaar: 2027 });
        assert.equal(result2027.rekenjaar, 2026);
      }
    }
  }
});

test("unsupported years and invalid inputs fail explicitly", () => {
  assert.throws(() => calculate(1000, { belastingjaar: 2028 }), /2028.*niet ingebouwd/);
  assert.throws(() => calculate(-1), /invoer/);
  assert.throws(() => calculate(1, { leeftijdsgroep: "onbekend" }), /invoer/);
  assert.throws(() => calculate(1, { loonheffingskorting: "ja" }), /invoer/);
  assert.throws(() => calculate(Number.MAX_VALUE), /te groot/);
});
