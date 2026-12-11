import { parseCsv } from "./csv.js";
import { findSalary } from "./salaris.js";
import { calculateGrossSalary } from "./werktijdfactor.js";
import { calculateSeniorenverlof } from "./seniorenverlof.js";
import { calculateOuderschapsverlof } from "./ouderschapsverlof.js";
import { calculateOnbetaaldVerlof } from "./onbetaald-verlof.js";
import { calculatePensioenpremie } from "./pensioenpremie.js";
import { calculateLoonheffing, readManualAmount } from "./loonheffing.js";
import { calculateReiskosten } from "./reiskosten.js";
import { calculateOverigeToelagen } from "./overige-toelagen.js";

const $ = (id) => document.getElementById(id);
const amountInputs = {
  seniorenverlof: calculateSeniorenverlof,
  ouderschapsverlof: calculateOuderschapsverlof,
  "onbetaald-verlof": calculateOnbetaaldVerlof,
  pensioenpremie: calculatePensioenpremie,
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
let taxLoaded = false;
let taxLoadError = false;

function formatEuro(amount) {
  return new Intl.NumberFormat("nl-NL", {
    style: "currency",
    currency: "EUR",
  }).format(amount);
}

function displayResult(id, amount) {
  $(id).textContent = amount === null ? "—" : formatEuro(amount);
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

  const amounts = Object.fromEntries(
    Object.entries(amountInputs).map(([id, calculate]) => [id, calculate($(id).value)]),
  );
  const automaticTax = taxLoaded ? calculateLoonheffing(grossSalary, taxRows) : null;
  amounts.loonheffing = $("loonheffing").value === ""
    ? automaticTax
    : readManualAmount($("loonheffing").value);
  for (const [id, amount] of Object.entries(amounts)) {
    displayResult(`result-${id}`, amount);
  }

  const deductions = [
    amounts.loonheffing,
    amounts.seniorenverlof ?? 0,
    amounts.ouderschapsverlof ?? 0,
    amounts["onbetaald-verlof"] ?? 0,
    amounts.pensioenpremie ?? 0,
  ];
  const netSalary = grossSalary !== null && amounts.loonheffing !== null
    ? grossSalary - deductions.reduce((total, value) => total + value, 0)
    : null;
  const payout = netSalary !== null
    ? netSalary + (amounts.reiskosten ?? 0) + (amounts["overige-toelagen"] ?? 0)
    : null;
  displayResult("result-netto", netSalary);
  displayResult("result-uit-te-betalen", payout);

  const taxStatus = $("tax-status");
  if (taxLoadError) {
    taxStatus.textContent = "De loonheffingstabel kon niet worden geladen. Controleer data/loonheffing.csv.";
  } else if (!taxLoaded) {
    taxStatus.textContent = "Loonheffingstabel wordt geladen…";
  } else if ($("loonheffing").value !== "") {
    taxStatus.textContent = "Handmatig maandbedrag gebruikt voor de loonheffing.";
  } else if (grossSalary === null) {
    taxStatus.textContent = "Vul een bruto salaris in om de loonheffing te schatten.";
  } else {
    taxStatus.textContent = "Geschatte loonheffing op basis van de tarieven en heffingskortingen voor 2026.";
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
$("salary-form").addEventListener("input", (event) => {
  if (["cao", "functiecategorie", "schaal", "peildatum"].includes(event.target.id)) {
    updateSalaryOptions();
  }
  update();
});
setDefaultReferenceDate();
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

fetch("./data/loonheffing.csv")
  .then((response) => {
    if (!response.ok) throw new Error("Loonheffingstabel niet beschikbaar.");
    return response.text();
  })
  .then((csv) => {
    taxRows = parseCsv(csv);
    if (!taxRows.some((row) => row.belastingjaar === "2026")) {
      throw new Error("Geen loonheffingstarieven voor 2026 gevonden.");
    }
    taxLoaded = true;
    update();
  })
  .catch(() => {
    taxLoaded = true;
    taxLoadError = true;
    update();
  });
