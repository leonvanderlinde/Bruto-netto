import { parseCsv } from "./csv.js";
import { findSalary } from "./salaris.js";
import { calculateGrossSalary, parseMonthFactor, roundWorkFactor } from "./werktijdfactor.js";
import { calculateSeniorenverlof } from "./seniorenverlof.js";
import { calculateOuderschapsverlof } from "./ouderschapsverlof.js";
import { calculateOnbetaaldVerlof } from "./onbetaald-verlof.js";
import {
  calculatePensioenpremie,
  formatPensionCalculation,
  getDefaultPensionFund,
} from "./pensioenpremie.js";
import { calculateLoonheffing, getDefaultAgeGroup, getLoonheffingParameters, readManualAmount } from "./loonheffing.js";
import { calculateReiskosten } from "./reiskosten.js";
import { calculateOverigeToelagen } from "./overige-toelagen.js";
import { getDefaultReferenceDate } from "./reference-date.js";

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
  "Middelbaar Beroepsonderwijs": ["Jeugdigen", "Ondersteunend en beheerspersoneel", "Onderwijzend Personeel", "Participatiebaan"],
  "Hoger Beroepsonderwijs": ["alle"],
};
let salaryRows = [];
let salaryLoaded = false;
let salaryLoadError = false;
let premiumRows = [];
let premiumLoaded = false;
let premiumLoadError = false;
let taxRows = [];
let taxLoaded = false;
let taxLoadError = false;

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

function displayResult(id, amount, deduction = false) {
  $(id).textContent = amount === null ? "—" : `${deduction && amount > 0 ? "− " : ""}${formatEuro(amount)}`;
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

function renderPension(pension, invalidPensionableIncome) {
  const status = $("pension-status");
  const pensionSelect = $("pensioenfonds");
  const cao = $("cao").value;
  const isKinderopvang = cao === "Kinderopvang";

  const manualPremium = $("pensioenpremie-handmatig").value;
  if (invalidPensionableIncome) {
    status.textContent = "Vul een geldig afwijkend maandinkomen in van minimaal € 0,00 en maximaal twee decimalen.";
  } else if (manualPremium !== "") {
    status.textContent = readManualAmount(manualPremium) === null
      ? "Ongeldige handmatige werknemerspremie."
      : "De handmatig ingevulde werknemerspremie wordt gebruikt voor loonheffing en netto salaris.";
  } else if (pension?.noInsurance || pensionSelect.value === "geen") {
    status.textContent = "Geen pensioenverzekering geselecteerd; alle pensioenpremies zijn € 0,00.";
  } else if ($("peildatum").value && !$("peildatum").value.startsWith("2027-")) {
    status.textContent = "Automatische pensioenpremies zijn alleen beschikbaar voor 2027. Vul de werknemerspremie handmatig in.";
  } else if (premiumLoadError) {
    status.textContent = "De cao- en premietabel kon niet worden geladen. Controleer data/CAO en premietabel.csv.";
  } else if (!premiumLoaded) {
    status.textContent = "Premietabel wordt geladen…";
  } else {
    const messages = [];
    if (pension && !pension.premiumsAvailable) {
      messages.push("De pensioenpremies voor deze cao zijn niet beschikbaar.");
    } else if (pension) {
      messages.push("Premies berekend met de cao- en premietabel voor 2027.");
      if (isKinderopvang) messages.push("De PFZW-franchises en premieverdeling kunnen voorlopige waarden bevatten; controleer de premietabel.");
    } else {
      messages.push("Vul je cao, schaal en trede in om de pensioenpremie te berekenen.");
    }
    if (pension?.capped) {
      messages.push(`Het automatisch berekende maandinkomen${isKinderopvang ? " voor OP/NP" : ""} is gemaximeerd op ${formatEuro(pension.maximum)}.`);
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
    if (pension.grossSalary !== undefined) {
      addPensionRow(
        income,
        `Brutosalaris (voltijd ${formatEuro(pension.fullTimeSalary)} × deeltijdfactor ${formatFactor(pension.workFactor)} × maandfactor ${formatFactor(pension.monthFactor)})`,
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
          `Oktoberuitkering (${formatEuro(pension.octoberBase)} ${pension.octoberType} × ${formatFactor(pension.workFactor)}${pension.monthFactor === 1 ? "" : ` × ${formatFactor(pension.monthFactor)}`})`,
          formatEuro(pension.octoberPayment),
        );
      }
      if (pension.capped) {
        addPensionRow(income, `Totaal vóór maximering (${formatEuro(pension.maximum)} maximum${isKinderopvang ? " voor OP/NP" : ""})`, formatEuro(pension.uncappedIncome));
      }
      if (pension.manualIncomeUsed) {
        addPensionRow(income, "Automatisch berekend maandinkomen", formatEuro(pension.calculatedPensionableIncome));
      }
    }
    if (pension.manualIncomeUsed) {
      addPensionRow(income, "Afwijkend maandinkomen voor de premieberekening", formatEuro(pension.pensionableIncome));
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
  displayResult("employee-premium-total", pension.employeeTotal);
  displayResult("employer-premium-total", pension.employerTotal);
}

function renderReserves(pension) {
  $("reserve-vakantie").textContent = pension?.vacationAllowance === undefined
    ? "—"
    : formatEuro(pension.vacationAllowance);
  $("reserve-eindejaars").textContent = pension?.yearEndBonus === undefined
    ? "—"
    : formatEuro(pension.yearEndBonus);
  $("reserve-oktober").textContent = pension?.octoberType
    ? formatEuro(pension.octoberPayment)
    : pension?.grossSalary !== undefined ? formatEuro(0) : "—";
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
  const isCaoWide = groups.length === 1 && groups[0] === "alle";
  setOptions("functiecategorie", cao ? "Kies een groep" : "Kies eerst een cao",
    groups.map((group) => ({ value: group, label: group === "alle" ? "Alle" : group })));
  $("functiecategorie-field").hidden = isCaoWide;
  if (isCaoWide) $("functiecategorie").value = "alle";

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
    .map((row) => row.trede).filter(Boolean))].sort((a, b) =>
    a === "Aanlooptrede" ? -1 : b === "Aanlooptrede" ? 1 : sortValues(a, b));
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

  const amount = salaryInput.value === "" ? null : calculateGrossSalary(
    salaryInput.value,
    $("cao").value === "Kinderopvang" ? roundWorkFactor($("deeltijdfactor").value) : $("deeltijdfactor").value,
    $("maandfactor").value,
  );
  return { amount, selectedSalary };
}

function update() {
  const { amount: grossSalary, selectedSalary } = getSalaryData();
  const taxYear = Number($("peildatum").value.slice(0, 4));
  displayResult("summary-bruto", grossSalary);

  const amounts = Object.fromEntries(
    Object.entries(amountInputs).map(([id, calculate]) => [id, calculate($(id).value)]),
  );
  let pension = null;
  const noPensionInsurance = $("pensioenfonds").value === "geen";
  const manualIncomeInput = $("pensioeninkomen-handmatig");
  const manualPensionableIncome = manualIncomeInput.value === ""
    ? null : readManualAmount(manualIncomeInput.value);
  const invalidPensionableIncome = !manualIncomeInput.validity.valid
    || (manualIncomeInput.value !== "" && manualPensionableIncome === null);
  if (!invalidPensionableIncome && $("cao").value && taxYear === 2027
      && ((premiumLoaded && !premiumLoadError) || noPensionInsurance)) {
    pension = calculatePensioenpremie({
      rows: premiumRows,
      cao: $("cao").value,
      functiecategorie: $("functiecategorie").value,
      schaal: $("schaal").value,
      trede: $("trede").value,
      salaryRows,
      grossSalary,
      fullTimeSalary: Number($("voltijdssalaris").value),
      workFactor: $("deeltijdfactor").value.trim() === ""
        ? NaN : Number($("deeltijdfactor").value.replace(",", ".")),
      monthFactor: parseMonthFactor($("maandfactor").value),
      pensionFund: $("pensioenfonds").value,
      manualPensionableIncome,
    });
  }
  const manualPension = $("pensioenpremie-handmatig").value;
  amounts.pensioenpremie = manualPension !== "" ? readManualAmount(manualPension)
    : noPensionInsurance ? 0 : pension?.employeeTotal ?? null;
  renderPension(pension, invalidPensionableIncome);
  renderReserves(pension);
  const pensionUnavailable = amounts.pensioenpremie === null;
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
  let taxResult = null;
  let taxError = "";
  let taxParameters = null;
  if (taxLoadError) {
    taxError = "De loonheffingstabel kon niet worden geladen. Controleer data/loonheffing.csv.";
  } else if (taxLoaded && taxYear) {
    try {
      taxParameters = getLoonheffingParameters(taxRows, taxYear);
    } catch (error) {
      taxError = error.message;
    }
  }
  $("tax-year-warning").textContent = taxParameters && taxParameters.rekenjaar !== taxYear
    ? `Let op: de loonheffing voor ${taxYear} is een voorlopige schatting met de cijfers en rekenvoorschriften van ${taxParameters.rekenjaar}.`
    : "";
  if (taxParameters && $("leeftijdsgroep").value && taxableWage !== null) {
    try {
      taxResult = calculateLoonheffing({
        rows: taxRows,
        belastingjaar: taxYear,
        loonVoorLoonheffing: taxableWage,
        leeftijdsgroep: $("leeftijdsgroep").value,
        loonheffingskorting: $("loonheffingskorting").checked,
        arbeidskortingVanToepassing: $("arbeidskorting").checked,
        alleenstaandeOudere: $("alleenstaande-oudere").checked,
      });
    } catch (error) {
      taxError = error.message;
    }
  }
  displayResult("tax-month-result", taxResult?.loonheffingMaand ?? null);
  amounts.loonheffing = $("loonheffing").value === ""
    ? taxResult?.loonheffingMaand ?? null
    : readManualAmount($("loonheffing").value);
  const deductionIds = [...leaveIds, "pensioenpremie", "loonheffing"];
  for (const [id, amount] of Object.entries(amounts)) {
    displayResult(`summary-${id}`, amount, deductionIds.includes(id));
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
  } else if (!taxYear) {
    taxStatus.textContent = "Vul een peildatum in om het belastingjaar te bepalen.";
  } else if (!taxLoaded && !taxLoadError) {
    taxStatus.textContent = "Loonheffingstabel wordt geladen…";
  } else if (taxError) {
    taxStatus.textContent = `Loonheffing niet beschikbaar: ${taxError}`;
  } else if (!$("leeftijdsgroep").value) {
    taxStatus.textContent = "Vul een geldige geboortedatum en peildatum in of kies een leeftijdsgroep.";
  } else if (grossSalary === null) {
    taxStatus.textContent = "Vul een bruto salaris in om de loonheffing te schatten.";
  } else if (pensionUnavailable) {
    taxStatus.textContent = "De pensioenpremie is niet beschikbaar; vul de werknemerspremie handmatig in.";
  } else if (invalidLeave) {
    taxStatus.textContent = "Controleer de inhoudingen voor verlof.";
  } else if (taxParameters.rekenjaar !== taxYear) {
    taxStatus.textContent = `Voorlopige loonheffing voor ${taxYear}, berekend met de cijfers en rekenvoorschriften van ${taxParameters.rekenjaar}.`;
  } else {
    taxStatus.textContent = `Geschatte loonheffing op basis van de tabellen voor ${taxYear}.`;
  }

  const status = $("salary-status");
  if (salaryLoadError) {
    status.textContent = "De salaristabel kon niet worden geladen. Start de tool via een lokale webserver.";
  } else if (!salaryLoaded) {
    status.textContent = "Salaristabel wordt geladen…";
  } else if (parseMonthFactor($("maandfactor").value) === null) {
    status.textContent = "Vul een geldige maandfactor tussen 0 en 1 in, bijvoorbeeld 21/31.";
  } else if (selectedSalary && !$("voltijdssalaris").dataset.edited) {
    status.textContent = `Salarisbedrag geldig vanaf ${new Intl.DateTimeFormat("nl-NL").format(new Date(`${selectedSalary.effectiveDate}T00:00:00`))}.`;
  } else if ($("voltijdssalaris").dataset.edited) {
    status.textContent = "Voltijds salaris handmatig ingesteld.";
  } else if ($("functiecategorie").value && $("schaal").options.length === 1) {
    status.textContent = $("functiecategorie-field").hidden
      ? "Geen salarisschalen gevonden voor deze cao in de salaristabel."
      : "Geen salarisschalen gevonden voor deze cao en groep in de salaristabel.";
  } else if ([$("cao").value, $("functiecategorie").value, $("schaal").value, $("trede").value].every(Boolean)) {
    status.textContent = "Geen salarisbedrag beschikbaar voor deze trede op de peildatum.";
  } else {
    status.textContent = $("functiecategorie-field").hidden
      ? "Kies je cao, schaal en trede om het salaris op te zoeken."
      : "Kies je cao, groep, schaal en trede om het salaris op te zoeken.";
  }
}

function setDefaultReferenceDate() {
  const now = new Date();
  const localToday = new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
  $("peildatum").value = getDefaultReferenceDate(localToday);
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
  if (["geboortedatum", "peildatum", "cao"].includes(event.target.id)
    && !$("pensioenfonds").dataset.edited) {
    $("pensioenfonds").value = getDefaultPensionFund($("geboortedatum").value, $("peildatum").value, $("cao").value);
  } else if (event.target.id === "cao" && $("pensioenfonds").value !== "geen") {
    $("pensioenfonds").value = $("cao").value === "Kinderopvang" ? "PFZW" : "ABP";
  }
  if (event.target.id === "cao") {
    $("pensioenfonds").querySelector('[value="ABP"]').disabled = $("cao").value === "Kinderopvang";
    $("pensioenfonds").querySelector('[value="PFZW"]').disabled = $("cao").value !== "Kinderopvang";
  }
  if (["geboortedatum", "peildatum"].includes(event.target.id)) {
    delete $("leeftijdsgroep").dataset.edited;
    $("leeftijdsgroep").value = getDefaultAgeGroup($("geboortedatum").value, $("peildatum").value, taxRows)
      ?? "";
  }
  if (event.target.id === "leeftijdsgroep") $("leeftijdsgroep").dataset.edited = "true";
  if (["cao", "functiecategorie", "schaal", "peildatum"].includes(event.target.id)) {
    updateSalaryOptions();
  }
  update();
}
$("salary-form").addEventListener("input", handleFormInput);
$("salary-form").addEventListener("change", (event) => {
  if (["geboortedatum", "peildatum", "cao"].includes(event.target.id)) handleFormInput(event);
});
setDefaultReferenceDate();
$("pensioenfonds").value = getDefaultPensionFund($("geboortedatum").value, $("peildatum").value, $("cao").value);
$("pensioenfonds").querySelector('[value="PFZW"]').disabled = true;
$("leeftijdsgroep").value = getDefaultAgeGroup($("geboortedatum").value, $("peildatum").value, taxRows)
  ?? "";
update();

fetch("./data/loonheffing.csv")
  .then((response) => {
    if (!response.ok) throw new Error("Loonheffingstabel niet beschikbaar.");
    return response.text();
  })
  .then((csv) => {
    taxRows = parseCsv(csv);
    taxLoaded = true;
    if (!$("leeftijdsgroep").dataset.edited) {
      $("leeftijdsgroep").value = getDefaultAgeGroup($("geboortedatum").value, $("peildatum").value, taxRows) ?? "";
    }
    update();
  })
  .catch(() => {
    taxLoaded = true;
    taxLoadError = true;
    update();
  });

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
