import { parseCsv } from "./csv.js";
import { findSalary } from "./salaris.js";
import { calculateGrossSalary } from "./werktijdfactor.js";
import { calculateSeniorenverlof } from "./seniorenverlof.js";
import { calculateOuderschapsverlof } from "./ouderschapsverlof.js";
import { calculateOnbetaaldVerlof } from "./onbetaald-verlof.js";
import {
  calculatePensioenpremie,
  formatPensionCalculation,
  getDefaultPensionFund,
} from "./pensioenpremie.js";
import { calculateLoonheffing, getDefaultAgeGroup, getParameters, getStaffels, readManualAmount } from "./loonheffing.js";
import { calculateReiskosten } from "./reiskosten.js";
import { calculateOverigeToelagen } from "./overige-toelagen.js";

const $ = (id) => document.getElementById(id);
const amountInputs = {
  seniorenverlof: calculateSeniorenverlof,
  ouderschapsverlof: calculateOuderschapsverlof,
  "onbetaald-verlof": calculateOnbetaaldVerlof,
  reiskosten: calculateReiskosten,
  "overige-toelagen": calculateOverigeToelagen,
};
const functionGroups = {
  Kinderopvang: ["alle"],
  "Primair Onderwijs": ["Leraren", "Ondersteunend Personeel", "Directie", "Adjunct directie", "Leraar in opleiding"],
  "Voortgezet Onderwijs": ["Docenten", "Directie & OOP", "Leraar in opleiding", "ID-Baan"],
  "Middelbaar Beroepsonderwijs": ["alle"],
  "Hoger Beroepsonderwijs": ["alle"],
};
let salaryRows = [];
let salaryLoaded = false;
let salaryLoadError = false;
let taxRows = [];
let taxStaffelRows = [];
let taxLoaded = false;
let taxLoadError = false;
let premiumRows = [];
let premiumLoaded = false;
let premiumLoadError = false;

function formatEuro(amount) {
  return new Intl.NumberFormat("nl-NL", {
    style: "currency",
    currency: "EUR",
  }).format(amount);
}

function formatFactor(factor) {
  return new Intl.NumberFormat("nl-NL", {
    minimumFractionDigits: 4,
    maximumFractionDigits: 4,
    useGrouping: false,
  }).format(factor);
}

function displayResult(id, amount) {
  $(id).textContent = amount === null ? "—" : formatEuro(amount);
}

function addPensionRow(container, label, amount) {
  const row = document.createElement("div");
  row.className = "pension-row";
  const name = document.createElement("span");
  name.textContent = label;
  const value = document.createElement("strong");
  value.textContent = amount;
  row.append(name, value);
  container.append(row);
}

function renderPension(pension) {
  const status = $("pension-status");
  const pensionSelect = $("pensioenfonds");
  const cao = $("cao").value;
  const isKinderopvang = cao === "Kinderopvang";
  pensionSelect.disabled = isKinderopvang;

  if (pension?.noInsurance) {
    status.textContent = "Geen pensioenverzekering geselecteerd; alle pensioenpremies zijn € 0,00.";
  } else if (premiumLoadError) {
    status.textContent = "De cao- en premietabel kon niet worden geladen. Controleer data/CAO en premietabel.csv.";
  } else if (!premiumLoaded) {
    status.textContent = "Premietabel wordt geladen…";
  } else {
    const messages = [];
    if (isKinderopvang) {
      messages.push("De premieberekening voor Kinderopvang is voor 2027 nog niet bekend.");
    } else if (pension && !pension.premiumsAvailable) {
      messages.push("De pensioenpremies voor deze cao zijn niet beschikbaar.");
    } else if (pension) {
      messages.push("Premies berekend met de cao- en premietabel voor 2027.");
    } else {
      messages.push("Vul je cao, schaal en trede in om de pensioenpremie te berekenen.");
    }
    if (pension?.capped) {
      messages.push(`Het pensioengevend maandinkomen is gemaximeerd op ${formatEuro(pension.maximum)}.`);
    }
    status.textContent = messages.join(" ");
  }

  const income = $("pensionable-income-breakdown");
  income.replaceChildren();
  const employeeContainer = $("employee-premium-breakdown");
  employeeContainer.replaceChildren();
  const employerContainer = $("employer-premium-breakdown");
  employerContainer.replaceChildren();
  if (!pension) {
    $("pensionable-income-total").textContent = "—";
    $("employee-premium-total").textContent = "—";
    $("employer-premium-total").textContent = "—";
    return;
  }

  if (pension.pensionableIncome === null) {
    $("pensionable-income-total").textContent = "—";
  } else {
    addPensionRow(
      income,
      `Brutosalaris (voltijd ${formatEuro(pension.fullTimeSalary)} × deeltijdfactor ${formatFactor(pension.workFactor)})`,
      formatEuro(pension.grossSalary),
    );
    const holidayLabel = `Vakantie-uitkering (max. ${formatEuro(pension.grossSalary)} × ${new Intl.NumberFormat("nl-NL", { style: "percent" }).format(pension.vacationRate)}; minimum naar rato ${formatEuro(pension.vacationMinimum)})`;
    addPensionRow(income, holidayLabel, formatEuro(pension.vacationAllowance));
    addPensionRow(
      income,
      `Eindejaarsuitkering (${formatEuro(pension.grossSalary)} × ${new Intl.NumberFormat("nl-NL", { style: "percent" }).format(pension.yearEndRate)})`,
      formatEuro(pension.yearEndBonus),
    );
    if (pension.octoberType) {
      addPensionRow(
        income,
        `Oktoberuitkering (${formatEuro(pension.octoberBase)} ${pension.octoberType} × ${formatFactor(pension.workFactor)})`,
        formatEuro(pension.octoberPayment),
      );
    }
    if (pension.capped) {
      addPensionRow(income, `Totaal vóór maximering (${formatEuro(pension.maximum)} maximum)`, formatEuro(pension.uncappedIncome));
    }
    $("pensionable-income-total").textContent = formatEuro(pension.pensionableIncome);
  }

  for (const [container, items] of [
    [employeeContainer, pension.employee],
    [employerContainer, pension.employer],
  ]) {
    for (const item of items) {
      const calculation = pension.noInsurance
        ? `Geen pensioenverzekering = ${formatEuro(0)}`
        : formatPensionCalculation(item);
      addPensionRow(container, item.label, calculation);
    }
  }
  $("employee-premium-total").textContent = formatEuro(pension.employeeTotal);
  $("employer-premium-total").textContent = formatEuro(pension.employerTotal);
}

function setOptions(id, placeholder, options) {
  const select = $(id);
  const previous = select.value;
  select.replaceChildren(new Option(placeholder, ""));
  for (const { value, label } of options) {
    select.add(new Option(label, value));
  }
  select.value = options.some((option) => option.value === previous) ? previous : "";
  select.disabled = options.length === 0;
}

function updateSalaryOptions() {
  const cao = $("cao").value;
  const groups = functionGroups[cao] ?? [];
  setOptions("functiecategorie", cao ? "Kies een groep" : "Kies eerst een cao",
    groups.map((group) => ({ value: group, label: group === "alle" ? "Alle" : group })));

  const functiecategorie = $("functiecategorie").value;
  const matchingRows = salaryRows.filter((row) =>
    row.cao === cao && row.functiecategorie === functiecategorie,
  );
  const sortValues = (a, b) => a.localeCompare(b, "nl", { numeric: true });
  const scales = [...new Set(matchingRows.map((row) => row.schaal).filter(Boolean))].sort(sortValues);
  setOptions("schaal", functiecategorie ? "Kies een schaal" : "Kies eerst een groep",
    scales.map((scale) => ({ value: scale, label: scale })));

  const schaal = $("schaal").value;
  const steps = [...new Set(matchingRows.filter((row) => row.schaal === schaal)
    .map((row) => row.trede).filter(Boolean))].sort(sortValues);
  setOptions("trede", schaal ? "Kies een trede" : "Kies eerst een schaal",
    steps.map((trede) => {
      const salary = findSalary(matchingRows, { cao, functiecategorie, schaal, trede, peildatum: $("peildatum").value });
      return { value: trede, label: salary ? `${trede} — ${formatEuro(salary.amount)}` : `${trede} — geen bedrag op peildatum` };
    }));
}

function getSalaryData() {
  const selectedSalary = findSalary(salaryRows, {
    cao: $("cao").value,
    functiecategorie: $("functiecategorie").value,
    schaal: $("schaal").value,
    trede: $("trede").value,
    peildatum: $("peildatum").value,
  });
  const salaryInput = $("voltijdssalaris");

  if (!salaryInput.dataset.edited && selectedSalary) {
    salaryInput.value = selectedSalary.amount;
    salaryInput.dataset.effectiveDate = selectedSalary.effectiveDate;
  } else if (!salaryInput.dataset.edited) {
    salaryInput.value = "";
    delete salaryInput.dataset.effectiveDate;
  }

  const amount = salaryInput.value === "" ? null : calculateGrossSalary(salaryInput.value, $("deeltijdfactor").value);
  return { amount, selectedSalary };
}

function update() {
  const { amount: grossSalary, selectedSalary } = getSalaryData();
  displayResult("result-bruto", grossSalary);
  displayResult("summary-bruto", grossSalary);

  const amounts = Object.fromEntries(
    Object.entries(amountInputs).map(([id, calculate]) => [id, calculate($(id).value)]),
  );
  let pension = null;
  const noPensionInsurance = $("pensioenfonds").value === "geen";
  if ($("cao").value && ((premiumLoaded && !premiumLoadError) || noPensionInsurance)) {
    pension = calculatePensioenpremie({
      rows: premiumRows,
      cao: $("cao").value,
      functiecategorie: $("functiecategorie").value,
      schaal: $("schaal").value,
      trede: $("trede").value,
      salaryRows,
      grossSalary,
      fullTimeSalary: Number($("voltijdssalaris").value),
      workFactor: Number($("deeltijdfactor").value.replace(",", ".")),
      pensionFund: $("pensioenfonds").value,
    });
  }
  amounts.pensioenpremie = pension?.employeeTotal ?? null;
  renderPension(pension);
  const pensionUnavailable = $("cao").value
    && !noPensionInsurance
    && (!premiumLoaded || premiumLoadError || pension?.premiumsAvailable === false || !pension);
  const leaveIds = ["seniorenverlof", "ouderschapsverlof", "onbetaald-verlof"];
  const invalidLeave = leaveIds.some((id) => $(id).value !== "" && amounts[id] === null);
  const taxableWage = grossSalary !== null && !pensionUnavailable && !invalidLeave
    ? Math.max(0, grossSalary - (amounts.pensioenpremie ?? 0)
      - leaveIds.reduce((total, id) => total + (amounts[id] ?? 0), 0))
    : null;
  displayResult("taxable-wage", taxableWage);
  $("taxable-wage-calculation").textContent = taxableWage === null ? "" : [
    `max(€ 0,00; bruto salaris ${formatEuro(grossSalary)}`,
    `− pensioenpremie ${formatEuro(amounts.pensioenpremie ?? 0)}`,
    `− seniorenverlof ${formatEuro(amounts.seniorenverlof ?? 0)}`,
    `− ouderschapsverlof ${formatEuro(amounts.ouderschapsverlof ?? 0)}`,
    `− onbetaald verlof ${formatEuro(amounts["onbetaald-verlof"] ?? 0)})`,
  ].join(" ");
  const taxYear = Number($("peildatum").value.slice(0, 4));
  let taxResult = null;
  let taxError = "";
  let taxWarning = "";
  if (taxLoaded && !taxLoadError && taxYear && $("leeftijdsgroep").value) {
    try {
      getParameters(taxRows, taxYear);
      const staffels = getStaffels(taxStaffelRows, taxYear);
      const credits = staffels[`ARBEIDSKORTING/${$("leeftijdsgroep").value}`];
      if (credits.some((current, index) => {
        if (index === 0) return false;
        const previous = credits[index - 1];
        const previousEnd = Math.max(0, previous.vasteWaarde + (previous.tot - previous.van) * previous.percentage);
        return Math.abs(previousEnd - current.vasteWaarde) > 1;
      })) {
        taxWarning = "Let op: de arbeidskortingstaffels sluiten niet aan op alle omslagpunten. Laat de fiscale gegevens controleren.";
      }
      if (taxableWage !== null) {
        taxResult = calculateLoonheffing({
          belastingjaar: taxYear,
          loonVoorLoonheffing: taxableWage,
          leeftijdsgroep: $("leeftijdsgroep").value,
          loonheffingskorting: $("loonheffingskorting").checked,
          arbeidskortingVanToepassing: $("arbeidskorting").checked,
          alleenstaandeOudere: $("alleenstaande-oudere").checked,
        }, taxRows, taxStaffelRows);
      }
    } catch (error) {
      taxError = error.message;
    }
  }
  $("tax-table-warning").textContent = taxWarning;
  displayResult("tax-month-result", taxResult?.loonheffingMaand ?? null);
  amounts.loonheffing = $("loonheffing").value === ""
    ? taxResult?.loonheffingMaand ?? null
    : readManualAmount($("loonheffing").value);
  for (const [id, amount] of Object.entries(amounts)) {
    displayResult(`result-${id}`, amount);
    displayResult(`summary-${id}`, amount);
  }

  const deductions = [
    amounts.loonheffing,
    amounts.seniorenverlof ?? 0,
    amounts.ouderschapsverlof ?? 0,
    amounts["onbetaald-verlof"] ?? 0,
    amounts.pensioenpremie ?? 0,
  ];
  const netSalary = grossSalary !== null && amounts.loonheffing !== null && !pensionUnavailable
    ? grossSalary - deductions.reduce((total, value) => total + value, 0)
    : null;
  const payout = netSalary !== null
    ? netSalary + (amounts.reiskosten ?? 0) + (amounts["overige-toelagen"] ?? 0)
    : null;
  displayResult("result-netto", netSalary);
  displayResult("result-uit-te-betalen", payout);

  const taxStatus = $("tax-status");
  if ($("loonheffing").value !== "") {
    taxStatus.textContent = amounts.loonheffing === null
      ? "Ongeldige handmatige loonheffing."
      : "Handmatig maandbedrag gebruikt voor de loonheffing.";
  } else if (taxLoadError) {
    taxStatus.textContent = "De loonheffingstabellen konden niet worden geladen. Controleer de bestanden in data.";
  } else if (!taxLoaded) {
    taxStatus.textContent = "Loonheffingstabel wordt geladen…";
  } else if (!taxYear) {
    taxStatus.textContent = "Vul een peildatum in om het belastingjaar te bepalen.";
  } else if (!$("leeftijdsgroep").value) {
    taxStatus.textContent = "Vul een geldige geboortedatum en peildatum in of kies een leeftijdsgroep.";
  } else if (taxError) {
    taxStatus.textContent = `Loonheffing niet beschikbaar: ${taxError}`;
  } else if (grossSalary === null) {
    taxStatus.textContent = "Vul een bruto salaris in om de loonheffing te schatten.";
  } else if (pensionUnavailable) {
    taxStatus.textContent = "De pensioenpremie is niet beschikbaar; de loonheffing kan niet worden berekend.";
  } else if (invalidLeave) {
    taxStatus.textContent = "Controleer de inhoudingen voor verlof.";
  } else {
    taxStatus.textContent = `Geschatte loonheffing op basis van de tabellen voor ${taxYear}.`;
  }

  const status = $("salary-status");
  if (salaryLoadError) {
    status.textContent = "De salaristabel kon niet worden geladen. Start de tool via een lokale webserver.";
  } else if (!salaryLoaded) {
    status.textContent = "Salaristabel wordt geladen…";
  } else if (selectedSalary && !$("voltijdssalaris").dataset.edited) {
    status.textContent = `Salarisbedrag geldig vanaf ${new Intl.DateTimeFormat("nl-NL").format(new Date(`${selectedSalary.effectiveDate}T00:00:00`))}.`;
  } else if ($("voltijdssalaris").dataset.edited) {
    status.textContent = "Voltijds salaris handmatig ingesteld.";
  } else if ($("functiecategorie").value && $("schaal").options.length === 1) {
    status.textContent = "Geen salarisschalen gevonden voor deze cao en groep in de salaristabel.";
  } else if ([$("cao").value, $("functiecategorie").value, $("schaal").value, $("trede").value].every(Boolean)) {
    status.textContent = "Geen salarisbedrag beschikbaar voor deze trede op de peildatum.";
  } else {
    status.textContent = "Kies je cao, groep, schaal en trede om het salaris op te zoeken.";
  }
}

function setDefaultReferenceDate() {
  const now = new Date();
  const localToday = new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
  $("peildatum").value = localToday;
}

$("voltijdssalaris").addEventListener("input", (event) => {
  if (event.currentTarget.value === "") {
    delete event.currentTarget.dataset.edited;
    delete event.currentTarget.dataset.effectiveDate;
  } else {
    event.currentTarget.dataset.edited = "true";
  }
  update();
});
$("deeltijdfactor").addEventListener("blur", (event) => {
  const value = event.currentTarget.value.trim();
  if (value === "") return;

  const factor = Number(value.replace(",", "."));
  if (Number.isFinite(factor) && factor >= 0) {
    event.currentTarget.value = new Intl.NumberFormat("nl-NL", {
      minimumFractionDigits: 4,
      maximumFractionDigits: 4,
      useGrouping: false,
    }).format(factor);
    update();
  }
});
function handleFormInput(event) {
  if (event.target.id === "pensioenfonds") {
    event.target.dataset.edited = "true";
  }
  if (["geboortedatum", "peildatum"].includes(event.target.id)
    && !$("pensioenfonds").dataset.edited) {
    $("pensioenfonds").value = getDefaultPensionFund($("geboortedatum").value, $("peildatum").value);
  }
  if (["geboortedatum", "peildatum"].includes(event.target.id)) {
    $("leeftijdsgroep").value = getDefaultAgeGroup($("geboortedatum").value, $("peildatum").value)
      ?? "";
  }
  if (["cao", "functiecategorie", "schaal", "peildatum"].includes(event.target.id)) {
    updateSalaryOptions();
  }
  update();
}
$("salary-form").addEventListener("input", handleFormInput);
$("salary-form").addEventListener("change", (event) => {
  if (["geboortedatum", "peildatum"].includes(event.target.id)) handleFormInput(event);
});
setDefaultReferenceDate();
$("pensioenfonds").value = getDefaultPensionFund($("geboortedatum").value, $("peildatum").value);
$("leeftijdsgroep").value = getDefaultAgeGroup($("geboortedatum").value, $("peildatum").value)
  ?? "";
update();

fetch("./data/salarissen.csv")
  .then((response) => {
    if (!response.ok) throw new Error("Salaristabel niet beschikbaar.");
    return response.text();
  })
  .then((csv) => {
    salaryRows = parseCsv(csv);
    salaryLoaded = true;
    updateSalaryOptions();
    update();
  })
  .catch(() => {
    salaryLoaded = true;
    salaryLoadError = true;
    update();
  });

Promise.all(["./data/loonheffing.csv", "./data/loonheffing_staffels.csv"].map(async (url) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Loonheffingstabel niet beschikbaar: ${url}`);
  return parseCsv(await response.text());
}))
  .then(([parameters, staffels]) => {
    taxRows = parameters;
    taxStaffelRows = staffels;
    taxLoaded = true;
    update();
  })
  .catch(() => {
    taxLoaded = true;
    taxLoadError = true;
    update();
  });

fetch("./data/CAO%20en%20premietabel.csv")
  .then((response) => {
    if (!response.ok) throw new Error("CAO- en premietabel niet beschikbaar.");
    return response.text();
  })
  .then((csv) => {
    premiumRows = parseCsv(csv);
    premiumLoaded = true;
    update();
  })
  .catch(() => {
    premiumLoaded = true;
    premiumLoadError = true;
    update();
  });
