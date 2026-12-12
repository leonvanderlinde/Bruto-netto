import test from "node:test";
import assert from "node:assert/strict";

import { parseCsv } from "../js/csv.js";
import { findSalary } from "../js/salaris.js";
import { calculateGrossSalary, parseMonthFactor } from "../js/werktijdfactor.js";
import { calculateSeniorenverlof } from "../js/seniorenverlof.js";
import {
  calculatePensioenpremie,
  formatPensionCalculation,
  getDefaultPensionFund,
  getOctoberPaymentType,
} from "../js/pensioenpremie.js";
import { readManualAmount } from "../js/loonheffing.js";
import { getDefaultReferenceDate } from "../js/reference-date.js";
import { readFileSync } from "node:fs";

const premiumRows = parseCsv(readFileSync(new URL("../data/CAO en premietabel.csv", import.meta.url), "utf8"));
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

test("published salary table contains unique selections and the new CAO salaries", () => {
  const rows = parseCsv(readFileSync(new URL("../data/salarissen.csv", import.meta.url), "utf8"));
  const keys = rows.map(({ cao, functiecategorie, schaal, trede }) =>
    JSON.stringify([cao, functiecategorie, schaal, trede]));
  assert.equal(new Set(keys).size, rows.length);

  for (const [cao, functiecategorie, schaal, trede, amount] of [
    ["Middelbaar Beroepsonderwijs", "Jeugdigen", "1", "J15", 1358],
    ["Middelbaar Beroepsonderwijs", "Ondersteunend en beheerspersoneel", "18", "13", 12941],
    ["Middelbaar Beroepsonderwijs", "Onderwijzend Personeel", "LB", "1", 3977],
    ["Middelbaar Beroepsonderwijs", "Participatiebaan", "P", "2", 2478.12],
    ["Hoger Beroepsonderwijs", "alle", "5", "Aanlooptrede", 2697.03],
    ["Hoger Beroepsonderwijs", "alle", "1", "0", 2558.32],
    ["Hoger Beroepsonderwijs", "alle", "3", "8", 3377.16],
    ["Hoger Beroepsonderwijs", "alle", "4", "10", 3616.48],
    ["Hoger Beroepsonderwijs", "alle", "18", "10", 12605.84],
    ["Kinderopvang", "alle", "15", "66", 9834],
    ["Voortgezet Onderwijs", "Directie & OOP", "4", "11", 3309],
    ["Voortgezet Onderwijs", "Directie & OOP", "5", "11", 3453],
  ]) {
    assert.deepEqual(findSalary(rows, {
      cao, functiecategorie, schaal, trede, peildatum: "2027-01-01",
    }), { amount, effectiveDate: "2027-01-01" });
  }
});

test("gross salary applies the part-time factor and rounds to cents", () => {
  assert.equal(calculateGrossSalary(3123.45, 0.8), 2498.76);
  assert.equal(calculateGrossSalary(3123.45, "0,8000"), 2498.76);
  assert.equal(calculateGrossSalary(3100, 1, "21/31"), 2100);
  assert.equal(calculateGrossSalary(3100, 0.8, "21/31"), 1680);
  assert.equal(calculateGrossSalary(-1, 0.8), null);
  assert.equal(calculateGrossSalary("", 0.8), null);
  assert.equal(calculateGrossSalary(5000, ""), null);
  assert.equal(calculateGrossSalary(5000, " "), null);
  assert.equal(parseMonthFactor("21/31"), 21 / 31);
  assert.equal(parseMonthFactor("0,5"), 0.5);
  assert.equal(parseMonthFactor("1/0"), null);
  assert.equal(parseMonthFactor("31/21"), null);
  assert.equal(parseMonthFactor("ongeldig"), null);
});

test("default reference date is the first available date before 2027", () => {
  assert.equal(getDefaultReferenceDate("2026-12-11"), "2027-01-01");
  assert.equal(getDefaultReferenceDate("2027-01-01"), "2027-01-01");
  assert.equal(getDefaultReferenceDate("2028-04-15"), "2028-04-15");
});

test("manual component amounts allow explicit zero but leave empty values unset", () => {
  assert.equal(calculateSeniorenverlof("0"), 0);
  assert.equal(calculateSeniorenverlof(""), null);
  assert.equal(calculateSeniorenverlof("-5"), null);
});

test("pension calculation prorates salary, allowance minimum, and franchises once", () => {
  const pension = calculatePensioenpremie({
    rows: premiumRows,
    cao: "Primair Onderwijs",
    functiecategorie: "Leraren",
    schaal: "5",
    trede: "1",
    salaryRows: [{ cao: "Primair Onderwijs", functiecategorie: "Leraren", schaal: "5", trede: "1" }],
    grossSalary: 1000,
    workFactor: 0.5,
    pensionFund: "ABP",
  });

  assert.equal(pension.vacationAllowance, 102.38);
  assert.equal(pension.yearEndBonus, 83.3);
  assert.equal(pension.octoberType, "Hoog");
  assert.equal(pension.octoberPayment, 68.34);
  assert.equal(pension.pensionableIncome, 1254.02);
  assert.equal(pension.employee[0].franchise, 827.09);
  assert.equal(pension.employee[0].amount, 31.25);
  assert.equal(pension.employee[3].amount, 0);
  assert.equal(pension.employeeTotal, 36.01);
});

test("pension calculation applies the partial-month factor to allowances and franchises", () => {
  const pension = calculatePensioenpremie({
    rows: premiumRows,
    cao: "Primair Onderwijs",
    functiecategorie: "Leraren",
    schaal: "5",
    trede: "1",
    salaryRows: [{ cao: "Primair Onderwijs", functiecategorie: "Leraren", schaal: "5", trede: "1" }],
    grossSalary: 500,
    workFactor: 0.5,
    monthFactor: 0.5,
    pensionFund: "ABP",
  });

  assert.equal(pension.vacationAllowance, 51.19);
  assert.equal(pension.yearEndBonus, 41.65);
  assert.equal(pension.octoberPayment, 34.17);
  assert.equal(pension.pensionableIncome, 627.01);
  assert.equal(pension.employee[0].franchise, 413.54);
});

test("manual pensionable income determines both premiums without changing the salary allowances", () => {
  const input = {
    rows: premiumRows,
    cao: "Primair Onderwijs",
    functiecategorie: "Leraren",
    schaal: "5",
    trede: "1",
    salaryRows: [],
    grossSalary: 1000,
    workFactor: 0.5,
    monthFactor: 0.5,
    pensionFund: "ABP",
  };
  const automatic = calculatePensioenpremie(input);
  const manual = calculatePensioenpremie({ ...input, manualPensionableIncome: 3000 });
  assert.equal(manual.pensionableIncome, 3000);
  assert.equal(manual.calculatedPensionableIncome, automatic.pensionableIncome);
  assert.equal(manual.octoberPayment, automatic.octoberPayment);
  assert.equal(manual.employee[0].franchise, 413.54);
  assert.equal(manual.employee[0].base, 2586.46);
  assert.equal(manual.employer[0].base, 2586.46);
  assert.notEqual(manual.employeeTotal, automatic.employeeTotal);
  assert.notEqual(manual.employerTotal, automatic.employerTotal);
  assert.equal(calculatePensioenpremie({ ...input, manualPensionableIncome: 20000 }).pensionableIncome, 20000);
  assert.equal(calculatePensioenpremie({ ...input, pensionFund: "geen", manualPensionableIncome: 3000 }).employeeTotal, 0);

  const withoutSalary = calculatePensioenpremie({ ...input, grossSalary: null, manualPensionableIncome: 3000 });
  assert.equal(withoutSalary.pensionableIncome, 3000);
  assert.equal(withoutSalary.employeeTotal, manual.employeeTotal);
  assert.equal(withoutSalary.vacationAllowance, undefined);
  assert.equal(calculatePensioenpremie({ ...input, manualPensionableIncome: 3000, monthFactor: null }), null);
  assert.throws(() => calculatePensioenpremie({ ...input, manualPensionableIncome: -1 }), /Ongeldig afwijkend/);
  assert.throws(() => calculatePensioenpremie({ ...input, manualPensionableIncome: NaN }), /Ongeldig afwijkend/);
});

test("premium calculation displays the zero minimum only when it applies", () => {
  const input = {
    rows: premiumRows,
    cao: "Primair Onderwijs",
    functiecategorie: "Leraren",
    schaal: "5",
    trede: "1",
    salaryRows: [],
    grossSalary: 1000,
    workFactor: 0.5,
    pensionFund: "ABP",
  };
  const zero = calculatePensioenpremie({ ...input, manualPensionableIncome: 0 });
  assert.equal(zero.employeeTotal, 0);
  assert.match(formatPensionCalculation(zero.employee[0]), /minimum; inkomen lager dan franchise/);
  const positive = calculatePensioenpremie({ ...input, manualPensionableIncome: 3000 });
  assert.doesNotMatch(formatPensionCalculation(positive.employee[0]), /max\(|minimum/);
});

test("education CAOs calculate the year-end bonus at 8.33 percent", () => {
  for (const cao of [
    "Middelbaar Beroepsonderwijs",
    "Hoger Beroepsonderwijs",
    "Primair Onderwijs",
    "Voortgezet Onderwijs",
  ]) {
    const pension = calculatePensioenpremie({
      rows: premiumRows,
      cao,
      functiecategorie: "alle",
      schaal: "5",
      trede: "1",
      salaryRows: [],
      grossSalary: 1000,
      workFactor: 1,
      pensionFund: "geen",
    });

    assert.equal(pension.yearEndRate, 0.0833, cao);
    assert.equal(pension.yearEndBonus, 83.3, cao);
  }
  assert.equal(
    premiumRows.find((row) => row.cao === "Kinderopvang"
      && row.Onderdeel === "Eindejaarsuitkering")["1-1-2027"],
    "8%",
  );
});

test("pension calculation caps pensionable income and makes all premiums zero without insurance", () => {
  const input = {
    rows: premiumRows,
    cao: "Middelbaar Beroepsonderwijs",
    functiecategorie: "alle",
    schaal: "1",
    trede: "2",
    salaryRows: [],
    grossSalary: 20000,
    workFactor: 1,
    pensionFund: "ABP",
  };
  const insured = calculatePensioenpremie(input);
  assert.equal(insured.pensionableIncome, 11483.33);
  assert.equal(insured.capped, true);

  const uninsured = calculatePensioenpremie({ ...input, pensionFund: "geen" });
  assert.equal(uninsured.pensionableIncome, insured.pensionableIncome);
  assert.equal(uninsured.employeeTotal, 0);
  assert.equal(uninsured.employerTotal, 0);
  assert.ok(uninsured.employee.every(({ amount }) => amount === 0));
  const uninsuredWithoutSalary = calculatePensioenpremie({
    ...input,
    grossSalary: null,
    pensionFund: "geen",
  });
  assert.equal(uninsuredWithoutSalary.pensionableIncome, null);
  assert.equal(uninsuredWithoutSalary.employeeTotal, 0);
  const uninsuredWithoutTable = calculatePensioenpremie({
    ...input,
    rows: [],
    pensionFund: "geen",
  });
  assert.equal(uninsuredWithoutTable.employeeTotal, 0);
  assert.equal(uninsuredWithoutTable.employerTotal, 0);
});

test("all four published CAOs have calculable employee and employer premiums", () => {
  for (const cao of [
    "Middelbaar Beroepsonderwijs",
    "Hoger Beroepsonderwijs",
    "Primair Onderwijs",
    "Voortgezet Onderwijs",
  ]) {
    const pension = calculatePensioenpremie({
      rows: premiumRows,
      cao,
      functiecategorie: "alle",
      schaal: "5",
      trede: "1",
      salaryRows: [],
      grossSalary: 4000,
      workFactor: 0.8,
      pensionFund: "ABP",
    });
    assert.equal(pension.premiumsAvailable, true, cao);
    assert.ok(pension.employeeTotal > 0, cao);
    assert.ok(pension.employerTotal > 0, cao);
  }
});

const pfzwInput = {
  rows: premiumRows,
  cao: "Kinderopvang",
  functiecategorie: "alle",
  schaal: "1",
  trede: "1",
  salaryRows: [],
  grossSalary: 2250,
  fullTimeSalary: 3000,
  workFactor: 0.75,
  pensionFund: "PFZW",
};

test("PFZW uses the provided example and includes allowances for automatic income", () => {
  const example = calculatePensioenpremie({ ...pfzwInput, manualPensionableIncome: 2250 });
  assert.equal(example.employeeTotal, 150.91);
  assert.equal(example.employerTotal, 152.08);
  assert.equal(example.employer[1].amount, 0);

  const automatic = calculatePensioenpremie(pfzwInput);
  assert.equal(automatic.vacationAllowance, 180);
  assert.equal(automatic.yearEndBonus, 180);
  assert.equal(automatic.pensionableIncome, 2610);
  assert.equal(automatic.employee[0].base, 1529.81);
  assert.equal(automatic.employeeTotal, 197.35);
});

test("PFZW caps OP/NP before applying part-time and leaves WIA income uncapped", () => {
  const result = calculatePensioenpremie({
    ...pfzwInput, grossSalary: 20000, fullTimeSalary: 40000, workFactor: 0.5,
  });
  assert.equal(result.pensionableIncome, 5741.67);
  assert.equal(result.capped, true);
  assert.equal(result.employee[0].base, 5021.54);
  assert.equal(result.employer[1].pensionableIncome, 23200);
  assert.equal(result.employer[1].base, 19891.29);
  assert.equal(result.employer[1].amount, 630.55);
  assert.equal(result.employee[1].amount, 0);

  const partial = calculatePensioenpremie({
    ...pfzwInput, grossSalary: 10000, workFactor: 0.5, monthFactor: 0.5,
  });
  assert.equal(partial.pensionableIncome, 2870.83);
  assert.equal(partial.employer[1].pensionableIncome, 11600);
  assert.equal(partial.employer[1].franchise, 1654.35);
});

test("PFZW respects zero bases, manual income, fund selection and rounded work factor", () => {
  const low = calculatePensioenpremie({ ...pfzwInput, manualPensionableIncome: 100 });
  assert.equal(low.employeeTotal, 0);
  assert.equal(low.employerTotal, 0);
  const manual = calculatePensioenpremie({ ...pfzwInput, manualPensionableIncome: 20000 });
  assert.equal(manual.pensionableIncome, 20000);
  assert.equal(manual.employee[0].pensionableIncome, 20000);
  assert.equal(manual.employer[1].pensionableIncome, 20000);
  assert.equal(calculatePensioenpremie({ ...pfzwInput, pensionFund: "geen" }).employeeTotal, 0);
  assert.equal(calculatePensioenpremie({ ...pfzwInput, pensionFund: "ABP" }).premiumsAvailable, false);
  assert.deepEqual(
    calculatePensioenpremie({ ...pfzwInput, workFactor: 0.75001 }),
    calculatePensioenpremie(pfzwInput),
  );
  const withoutSalary = calculatePensioenpremie({ ...pfzwInput, grossSalary: null, manualPensionableIncome: 2250 });
  assert.equal(withoutSalary.employeeTotal, 150.91);
});

test("pension table prefers a function-group rate and falls back to the CAO-wide rate", () => {
  const rows = [
    ...premiumRows,
    {
      cao: "Primair Onderwijs",
      functiecategorie: "Leraren",
      Onderdeel: "Pensioenpremie",
      subonderdeel: "Spaarpremie werknemersdeel",
      "1-1-2027": "10%",
    },
  ];
  const input = {
    rows,
    cao: "Primair Onderwijs",
    schaal: "LB",
    trede: "1",
    salaryRows: [],
    grossSalary: 3000,
    workFactor: 1,
    pensionFund: "ABP",
  };
  const groupSpecific = calculatePensioenpremie({ ...input, functiecategorie: "Leraren" });
  const caoWide = calculatePensioenpremie({ ...input, functiecategorie: "Directie" });
  assert.equal(groupSpecific.employee[0].rate, 0.1);
  assert.equal(caoWide.employee[0].rate, 0.0732);
});

test("October payment uses scale and final-step rules", () => {
  const rows = [
    { cao: "PO", functiecategorie: "alle", schaal: "12", trede: "1" },
    { cao: "PO", functiecategorie: "alle", schaal: "12", trede: "2" },
    { cao: "PO", functiecategorie: "alle", schaal: "A11", trede: "1" },
    { cao: "PO", functiecategorie: "alle", schaal: "A11", trede: "2" },
  ];
  assert.equal(getOctoberPaymentType(rows, { cao: "PO", functiecategorie: "alle", schaal: "5", trede: "1" }), "Hoog");
  assert.equal(getOctoberPaymentType(rows, { cao: "PO", functiecategorie: "alle", schaal: "12", trede: "1" }), "Basis");
  assert.equal(getOctoberPaymentType(rows, { cao: "PO", functiecategorie: "alle", schaal: "12", trede: "2" }), "Hoog");
  assert.equal(getOctoberPaymentType(rows, { cao: "PO", functiecategorie: "alle", schaal: "A11", trede: "2" }), "Hoog");
});

test("default pension fund changes at the stated age thresholds", () => {
  assert.equal(getDefaultPensionFund("1960-05-01", "2027-04-30"), "ABP");
  assert.equal(getDefaultPensionFund("1960-05-01", "2027-05-01"), "geen");
  assert.equal(getDefaultPensionFund("1960-05-01", "2027-04-30", "Kinderopvang"), "PFZW");
  assert.equal(getDefaultPensionFund("1960-05-01", "2027-05-01", "Kinderopvang"), "geen");
  assert.equal(getDefaultPensionFund("1961-01-01", "2028-03-31"), "ABP");
  assert.equal(getDefaultPensionFund("1961-01-01", "2028-04-01"), "geen");
});

test("manual wage tax override accepts zero and rejects invalid amounts", () => {
  assert.equal(readManualAmount("0"), 0);
  assert.equal(readManualAmount(""), null);
  assert.equal(readManualAmount("-1"), null);
});
