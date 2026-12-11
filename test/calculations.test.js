import test from "node:test";
import assert from "node:assert/strict";

import { parseCsv } from "../js/csv.js";
import { findSalary } from "../js/salaris.js";
import { calculateGrossSalary } from "../js/werktijdfactor.js";
import { calculateSeniorenverlof } from "../js/seniorenverlof.js";
import { calculateLoonheffing, readManualAmount } from "../js/loonheffing.js";
import { readFileSync } from "node:fs";

const taxRows = parseCsv(readFileSync(new URL("../data/loonheffing.csv", import.meta.url), "utf8"));
test("parseCsv handles quoted commas, escaped quotes, and CRLF", () => {
  assert.deepEqual(parseCsv('cao,functiecategorie\r\n"CAO, voorbeeld","Groep ""A"""\r\n'), [
    { cao: "CAO, voorbeeld", functiecategorie: 'Groep "A"' },
  ]);
});

test("parseCsv handles Excel-style UTF-8 BOM and semicolon delimiters", () => {
  assert.deepEqual(parseCsv("\uFEFFcao;bedrag_2026-01-01\nVoorbeeld;3000,50"), [
    { cao: "Voorbeeld", "bedrag_2026-01-01": "3000,50" },
  ]);
});

test("findSalary selects the latest effective amount on or before the reference date", () => {
  const rows = parseCsv([
    "cao,functiecategorie,schaal,trede,bedrag_2026-01-01,bedrag_2026-07-01",
    "Voorbeeld,Onderwijs,5,3,3000,3150",
  ].join("\n"));

  assert.deepEqual(findSalary(rows, {
    cao: "voorbeeld",
    functiecategorie: "onderwijs",
    schaal: "5",
    trede: "3",
    peildatum: "2026-08-01",
  }), { amount: 3150, effectiveDate: "2026-07-01" });
  assert.equal(findSalary(rows, {
    cao: "Voorbeeld",
    functiecategorie: "Onderwijs",
    schaal: "5",
    trede: "3",
    peildatum: "2025-12-31",
  }), null);
});

test("findSalary reads Dutch salary amounts and skips empty future amounts", () => {
  const rows = parseCsv([
    "cao;functiecategorie;schaal;trede;bedrag_2027-01-01;bedrag_2028-01-01",
    "Primair Onderwijs;Adjunct directie;A11;1;3.688,50;",
  ].join("\n"));
  const selection = {
    cao: "Primair Onderwijs", functiecategorie: "Adjunct directie", schaal: "A11", trede: "1",
    peildatum: "2028-01-01",
  };
  assert.deepEqual(findSalary(rows, selection), { amount: 3688.5, effectiveDate: "2027-01-01" });
  rows[0]["bedrag_2027-01-01"] = "3.688";
  assert.equal(findSalary(rows, selection).amount, 3688);
  rows[0]["bedrag_2027-01-01"] = "ongeldig";
  assert.equal(findSalary(rows, selection), null);
});

test("findSalary reads the supplied teacher-in-training salary", () => {
  const rows = parseCsv(readFileSync(new URL("../data/salarissen.csv", import.meta.url), "utf8"));
  assert.deepEqual(findSalary(rows, {
    cao: "Primair Onderwijs", functiecategorie: "Leraar in opleiding", schaal: "LIO", trede: "LIO",
    peildatum: "2027-01-01",
  }), { amount: 1833, effectiveDate: "2027-01-01" });
});

test("gross salary applies the part-time factor and rounds to cents", () => {
  assert.equal(calculateGrossSalary(3123.45, 0.8), 2498.76);
  assert.equal(calculateGrossSalary(3123.45, "0,8000"), 2498.76);
  assert.equal(calculateGrossSalary(-1, 0.8), null);
  assert.equal(calculateGrossSalary("", 0.8), null);
  assert.equal(calculateGrossSalary(5000, ""), null);
  assert.equal(calculateGrossSalary(5000, " "), null);
});

test("manual component amounts allow explicit zero but leave empty values unset", () => {
  assert.equal(calculateSeniorenverlof("0"), 0);
  assert.equal(calculateSeniorenverlof(""), null);
  assert.equal(calculateSeniorenverlof("-5"), null);
});

test("2026 estimated wage tax applies the tax credits and rounds monthly tax", () => {
  assert.equal(calculateLoonheffing(2500, taxRows), 187.16);
  assert.equal(calculateLoonheffing(100000 / 12, taxRows), 3107.43);
  assert.equal(calculateLoonheffing(0, taxRows), 0);
  assert.equal(calculateLoonheffing("", taxRows), null);
  assert.equal(calculateLoonheffing(null, taxRows), null);
});

test("manual wage tax override accepts zero and rejects invalid amounts", () => {
  assert.equal(readManualAmount("0"), 0);
  assert.equal(readManualAmount(""), null);
  assert.equal(readManualAmount("-1"), null);
});

test("wage tax estimate requires complete, continuous tax brackets", () => {
  assert.equal(calculateLoonheffing(2500, []), null);
  assert.equal(calculateLoonheffing(2500, taxRows.slice(0, 2)), null);
});
