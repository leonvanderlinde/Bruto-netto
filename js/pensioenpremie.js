import { roundWorkFactor } from "./werktijdfactor.js";

const PENSION_COMPONENTS = [
  {
    key: "savings",
    label: "Spaarpremie",
    employeeRate: "Spaarpremie werknemersdeel",
    employerRate: "Spaarpremie werkgeversdeel",
    franchise: "Franchise per maand",
  },
  {
    key: "death",
    label: "Risicopremie overlijdensuitkering",
    employeeRate: "Risicopremie overlijdensuitkering werknemersdeel",
    employerRate: "Risicopremie overlijdensuitkering werkgeversdeel",
    franchise: "Franchise per maand",
  },
  {
    key: "survivor",
    label: "Risicopremie nabestaandenpensioen",
    employeeRate: "Risicopremie nabestaandenpensioen werknemersdeel",
    employerRate: "Risicopremie nabestaandenpensioen werkgeversdeel",
  },
  {
    key: "disability",
    label: "Risicopremie arbeidsongeschiktheidspensioen",
    employeeRate: "Risicopremie arbeidsongeschiktheidspensioen werknemersdeel",
    employerRate: "Risicopremie arbeidsongeschiktheidspensioen werkgeversdeel",
    franchise: "Franchise arbeidsongeschiktheidsverzekering per maand",
  },
];

const PFZW_COMPONENTS = [
  {
    key: "opnp",
    label: "Ouderdoms- en nabestaandenpensioen",
    employeeRate: "OP/NP werknemersdeel",
    employerRate: "OP/NP werkgeversdeel",
    franchise: "Franchise OP/NP per jaar",
  },
  {
    key: "wia",
    label: "WIA-excedent",
    employeeRate: "WIA-excedent werknemersdeel",
    employerRate: "WIA-excedent werkgeversdeel",
    franchise: "Franchise WIA-excedent per jaar",
  },
];

const PREMIUM_CAOS = new Set([
  "Middelbaar Beroepsonderwijs",
  "Hoger Beroepsonderwijs",
  "Primair Onderwijs",
  "Voortgezet Onderwijs",
]);

function readTableAmount(value, { percentage = false } = {}) {
  const normalized = value.trim().replace(/[€%\s]/g, "").replace(/\./g, "").replace(",", ".");
  const amount = Number(normalized);
  if (!Number.isFinite(amount) || amount < 0 || (percentage && amount > 100)) {
    throw new Error(`Ongeldige waarde in de premietabel: ${value}`);
  }
  return percentage ? amount / 100 : amount;
}

function getTableValue(rows, cao, component, subcomponent, functiecategorie = "alle") {
  const matchingRows = rows.filter((entry) =>
    entry.cao === cao
    && entry.Onderdeel === component
    && entry.subonderdeel === subcomponent,
  );
  const row = matchingRows.find((entry) => entry.functiecategorie === functiecategorie)
    ?? matchingRows.find((entry) => entry.functiecategorie === "alle");
  const value = row?.["1-1-2027"];
  if (!value) {
    throw new Error(`Geen waarde gevonden voor ${cao}: ${component} (${subcomponent}).`);
  }
  return value;
}

function getPercentage(rows, cao, subcomponent, functiecategorie) {
  return readTableAmount(
    getTableValue(rows, cao, "Pensioenpremie", subcomponent, functiecategorie),
    { percentage: true },
  );
}

function roundCurrency(amount) {
  return Math.round((amount + Number.EPSILON * Math.abs(amount)) * 100) / 100;
}

function formatCurrency(amount) {
  return new Intl.NumberFormat("nl-NL", {
    style: "currency",
    currency: "EUR",
  }).format(amount);
}

function formatPercentage(rate) {
  return new Intl.NumberFormat("nl-NL", {
    style: "percent",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(rate);
}

function isLastScaleStep(salaryRows, { cao, functiecategorie, schaal, trede }) {
  const numericStep = Number(trede);
  if (!Number.isFinite(numericStep)) return false;
  const steps = salaryRows
    .filter((row) => row.cao === cao
      && row.functiecategorie === functiecategorie
      && row.schaal === schaal)
    .map((row) => Number(row.trede))
    .filter(Number.isFinite);
  return steps.length > 0 && numericStep === Math.max(...steps);
}

export function getOctoberPaymentType(salaryRows, selection) {
  const scale = selection.schaal.trim().toUpperCase();
  const numericScale = Number(scale);
  if (Number.isFinite(numericScale) && numericScale >= 1 && numericScale <= 8) return "Hoog";
  if (isLastScaleStep(salaryRows, selection)
    && ((Number.isFinite(numericScale) && numericScale >= 9 && numericScale <= 18)
      || /^[LAD]/.test(scale))) {
    return "Hoog";
  }
  return "Basis";
}

export function getDefaultPensionFund(birthDate, referenceDate, cao) {
  if (!birthDate || !referenceDate) return "geen";
  const birth = new Date(`${birthDate}T00:00:00`);
  const reference = new Date(`${referenceDate}T00:00:00`);
  if (!Number.isFinite(birth.getTime()) || !Number.isFinite(reference.getTime()) || birth > reference) {
    return "geen";
  }
  const before2028 = Number(referenceDate.slice(0, 4)) < 2028;
  const cutoff = new Date(birth);
  cutoff.setFullYear(cutoff.getFullYear() + 67);
  if (!before2028) cutoff.setMonth(cutoff.getMonth() + 3);
  return reference < cutoff ? (cao === "Kinderopvang" ? "PFZW" : "ABP") : "geen";
}

function createPremiumLines(rows, cao, functiecategorie, pensionableIncome, franchise, disabilityFranchise) {
  const employee = [];
  const employer = [];
  for (const component of PENSION_COMPONENTS) {
    const applicableFranchise = component.key === "disability"
      ? disabilityFranchise
      : component.franchise ? franchise : 0;
    const base = component.franchise
      ? roundCurrency(Math.max(0, pensionableIncome - applicableFranchise))
      : pensionableIncome;
    const employeeRate = getPercentage(rows, cao, component.employeeRate, functiecategorie);
    const employerRate = getPercentage(rows, cao, component.employerRate, functiecategorie);
    employee.push({
      key: component.key,
      label: component.label,
      rate: employeeRate,
      base,
      pensionableIncome,
      franchise: applicableFranchise,
      amount: roundCurrency(base * employeeRate),
    });
    employer.push({
      key: component.key,
      label: component.label,
      rate: employerRate,
      base,
      pensionableIncome,
      franchise: applicableFranchise,
      amount: roundCurrency(base * employerRate),
    });
  }
  return { employee, employer };
}

function createPfzwPremiumLines(rows, cao, functiecategorie, pensionableIncome, uncappedIncome, factor) {
  const employee = [];
  const employer = [];
  for (const component of PFZW_COMPONENTS) {
    const income = component.key === "wia" ? uncappedIncome : pensionableIncome;
    const franchise = roundCurrency(readTableAmount(
      getTableValue(rows, cao, "Pensioenpremie", component.franchise, functiecategorie),
    ) / 12 * factor);
    const base = roundCurrency(Math.max(0, income - franchise));
    for (const [lines, rateName] of [[employee, component.employeeRate], [employer, component.employerRate]]) {
      const rate = getPercentage(rows, cao, rateName, functiecategorie);
      lines.push({ key: component.key, label: component.label, rate, base,
        pensionableIncome: income, franchise, amount: roundCurrency(base * rate) });
    }
  }
  return { employee, employer };
}

function getZeroPremiums(cao) {
  return (cao === "Kinderopvang" ? PFZW_COMPONENTS : PENSION_COMPONENTS).map((component) => ({
    key: component.key,
    label: component.label,
    rate: 0,
    base: 0,
    pensionableIncome: 0,
    franchise: 0,
    amount: 0,
  }));
}

export function calculatePensioenpremie({
  rows,
  cao,
  functiecategorie,
  schaal,
  trede,
  salaryRows,
  grossSalary,
  fullTimeSalary,
  workFactor,
  monthFactor = 1,
  pensionFund,
  manualPensionableIncome = null,
}) {
  if (cao === "Kinderopvang") workFactor = roundWorkFactor(workFactor);
  if (manualPensionableIncome !== null
      && (!Number.isFinite(manualPensionableIncome) || manualPensionableIncome < 0)) {
    throw new RangeError("Ongeldig afwijkend pensioengevend maandinkomen.");
  }
  if (pensionFund === "geen" && !rows?.length) {
    const zeroPremiums = getZeroPremiums(cao);
    return {
      pensionableIncome: null,
      employee: zeroPremiums,
      employer: zeroPremiums,
      employeeTotal: 0,
      employerTotal: 0,
      noInsurance: true,
      premiumsAvailable: true,
    };
  }

  const validFactors = Number.isFinite(workFactor) && workFactor >= 0
    && Number.isFinite(monthFactor) && monthFactor >= 0 && monthFactor <= 1;
  const hasSalary = grossSalary !== null && Number.isFinite(grossSalary) && validFactors;
  const validIncome = validFactors && (hasSalary || manualPensionableIncome !== null);
  if (!validIncome && pensionFund === "geen") {
    const zeroPremiums = getZeroPremiums(cao);
    return {
      pensionableIncome: null,
      employee: zeroPremiums,
      employer: zeroPremiums,
      employeeTotal: 0,
      employerTotal: 0,
      noInsurance: true,
      premiumsAvailable: true,
    };
  }
  if (!validIncome) return null;

  const isKinderopvang = cao === "Kinderopvang";
  const maximum = isKinderopvang
    ? readTableAmount(getTableValue(rows, cao, "Pensioenpremie", "Aftoppingsgrens OP/NP per jaar", functiecategorie))
      / 12 * workFactor * monthFactor
    : readTableAmount(getTableValue(rows, cao, "Pensioenpremie", "Aftoppinsgrens per maand", functiecategorie));
  let incomeDetails = {};
  if (hasSalary) {
    const allowancePercent = readTableAmount(
      getTableValue(rows, cao, "Vakantieuitkering", "Percentage", functiecategorie),
      { percentage: true },
    );
    const allowanceMinimum = readTableAmount(
      getTableValue(rows, cao, "Vakantieuitkering", "Minimumbedrag", functiecategorie),
    ) * workFactor * monthFactor;
    const roundedAllowanceMinimum = roundCurrency(allowanceMinimum);
    const vacationAllowance = roundCurrency(Math.max(grossSalary * allowancePercent, roundedAllowanceMinimum));
    const yearEndBonus = roundCurrency(grossSalary * readTableAmount(
      getTableValue(rows, cao, "Eindejaarsuitkering", "Percentage", functiecategorie),
      { percentage: true },
    ));

    let octoberPayment = 0;
    let octoberBase = 0;
    let octoberType = null;
    if (cao === "Primair Onderwijs" || cao === "Voortgezet Onderwijs") {
      octoberType = getOctoberPaymentType(salaryRows, { cao, functiecategorie, schaal, trede });
      octoberBase = readTableAmount(
        getTableValue(rows, cao, "Oktoberuikering", octoberType, functiecategorie),
      );
      octoberPayment = roundCurrency(octoberBase * workFactor * monthFactor);
    }

    const uncappedIncome = grossSalary + vacationAllowance + yearEndBonus + octoberPayment;
    incomeDetails = {
      calculatedPensionableIncome: roundCurrency(Math.min(uncappedIncome, maximum)),
      uncappedIncome: roundCurrency(uncappedIncome),
      capped: uncappedIncome > maximum,
      maximum: roundCurrency(maximum),
      fullTimeSalary: Number.isFinite(fullTimeSalary) ? fullTimeSalary : grossSalary,
      grossSalary: roundCurrency(grossSalary),
      vacationAllowance: roundCurrency(vacationAllowance),
      vacationRate: allowancePercent,
      vacationMinimum: roundedAllowanceMinimum,
      yearEndBonus: roundCurrency(yearEndBonus),
      yearEndRate: readTableAmount(
        getTableValue(rows, cao, "Eindejaarsuitkering", "Percentage", functiecategorie),
        { percentage: true },
      ),
      octoberPayment: roundCurrency(octoberPayment),
      octoberBase,
      octoberType,
      workFactor,
      monthFactor,
    };
  }
  const pensionableIncome = manualPensionableIncome === null
    ? incomeDetails.calculatedPensionableIncome
    : roundCurrency(manualPensionableIncome);
  incomeDetails = {
    ...incomeDetails,
    pensionableIncome,
    manualIncomeUsed: manualPensionableIncome !== null,
  };

  if (pensionFund === "geen") {
    const zeroPremiums = getZeroPremiums(cao);
    return {
      ...incomeDetails,
      employee: zeroPremiums,
      employer: zeroPremiums,
      employeeTotal: 0,
      employerTotal: 0,
      noInsurance: true,
      premiumsAvailable: true,
    };
  }

  if ((isKinderopvang && pensionFund !== "PFZW")
      || (!isKinderopvang && (pensionFund !== "ABP" || !PREMIUM_CAOS.has(cao)))) {
    return {
      ...incomeDetails,
      employee: [],
      employer: [],
      employeeTotal: null,
      employerTotal: null,
      noInsurance: false,
      premiumsAvailable: false,
    };
  }

  if (isKinderopvang) {
    const uncappedIncome = manualPensionableIncome === null ? incomeDetails.uncappedIncome : pensionableIncome;
    const { employee, employer } = createPfzwPremiumLines(
      rows, cao, functiecategorie, pensionableIncome, uncappedIncome, workFactor * monthFactor,
    );
    return {
      ...incomeDetails,
      employee,
      employer,
      employeeTotal: roundCurrency(employee.reduce((sum, item) => sum + item.amount, 0)),
      employerTotal: roundCurrency(employer.reduce((sum, item) => sum + item.amount, 0)),
      noInsurance: false,
      premiumsAvailable: true,
    };
  }

  const franchise = readTableAmount(
    getTableValue(rows, cao, "Pensioenpremie", "Franchise per maand", functiecategorie),
  );
  const disabilityFranchise = readTableAmount(
    getTableValue(rows, cao, "Pensioenpremie", "Franchise arbeidsongeschiktheidsverzekering per maand", functiecategorie),
  );
  const { employee, employer } = createPremiumLines(
    rows,
    cao,
    functiecategorie,
    pensionableIncome,
    roundCurrency(franchise * workFactor * monthFactor),
    roundCurrency(disabilityFranchise * workFactor * monthFactor),
  );

  return {
    ...incomeDetails,
    employee,
    employer,
    employeeTotal: roundCurrency(employee.reduce((sum, item) => sum + item.amount, 0)),
    employerTotal: roundCurrency(employer.reduce((sum, item) => sum + item.amount, 0)),
    noInsurance: false,
    premiumsAvailable: true,
  };
}

export function formatPensionCalculation(item) {
  const baseDescription = item.franchise > 0
    ? item.pensionableIncome < item.franchise
      ? `${formatCurrency(item.base)} (minimum; inkomen lager dan franchise)`
      : `(${formatCurrency(item.pensionableIncome)} − ${formatCurrency(item.franchise)})`
    : formatCurrency(item.base);
  return `${baseDescription} × ${formatPercentage(item.rate)} = ${formatCurrency(item.amount)}`;
}
