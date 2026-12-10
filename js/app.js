import { parseCsv } from "./csv.js";
import { findSalary } from "./salaris.js";
import { calculateGrossSalary } from "./werktijdfactor.js";
import { calculateSeniorenverlof } from "./seniorenverlof.js";
import { calculateOuderschapsverlof } from "./ouderschapsverlof.js";
import { calculateOnbetaaldVerlof } from "./onbetaald-verlof.js";
import { calculatePensioenpremie } from "./pensioenpremie.js";
import { calculateLoonheffing } from "./loonheffing.js";
import { calculateReiskosten } from "./reiskosten.js";
import { calculateOverigeToelagen } from "./overige-toelagen.js";

const $ = (id) => document.getElementById(id);
const amountInputs = {
  seniorenverlof: calculateSeniorenverlof,
  ouderschapsverlof: calculateOuderschapsverlof,
  "onbetaald-verlof": calculateOnbetaaldVerlof,
  pensioenpremie: calculatePensioenpremie,
  loonheffing: calculateLoonheffing,
  reiskosten: calculateReiskosten,
  "overige-toelagen": calculateOverigeToelagen,
};
let salaryRows = [];
let salaryLoaded = false;

function formatEuro(amount) {
  return new Intl.NumberFormat("nl-NL", {
    style: "currency",
    currency: "EUR",
  }).format(amount);
}

function displayResult(id, amount) {
  $(id).textContent = amount === null ? "—" : formatEuro(amount);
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
  for (const [id, amount] of Object.entries(amounts)) {
    displayResult(`result-${id}`, amount);
  }

  const deductions = [
    amounts.seniorenverlof,
    amounts.ouderschapsverlof,
    amounts["onbetaald-verlof"],
    amounts.pensioenpremie,
    amounts.loonheffing,
  ];
  const netSalary = grossSalary !== null && deductions.every((value) => value !== null)
    ? grossSalary - deductions.reduce((total, value) => total + value, 0)
    : null;
  const payout = netSalary !== null && amounts.reiskosten !== null && amounts["overige-toelagen"] !== null
    ? netSalary + amounts.reiskosten + amounts["overige-toelagen"]
    : null;
  displayResult("result-netto", netSalary);
  displayResult("result-uit-te-betalen", payout);

  const status = $("salary-status");
  if (!salaryLoaded) {
    status.textContent = "Salaristabel wordt geladen…";
  } else if (selectedSalary && !$("voltijdssalaris").dataset.edited) {
    status.textContent = `Salarisbedrag geldig vanaf ${new Intl.DateTimeFormat("nl-NL").format(new Date(`${selectedSalary.effectiveDate}T00:00:00`))}.`;
  } else if ($("voltijdssalaris").dataset.edited) {
    status.textContent = "Voltijds salaris handmatig ingesteld.";
  } else if ([$("cao").value, $("functiecategorie").value, $("schaal").value, $("trede").value].every(Boolean)) {
    status.textContent = "Geen overeenkomend salaris gevonden. Controleer de invoer en de salaristabel.";
  } else {
    status.textContent = "Vul je cao, groep, schaal en trede in om het salaris op te zoeken.";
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
$("salary-form").addEventListener("input", update);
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
    update();
  })
  .catch(() => {
    salaryLoaded = true;
    $("salary-status").textContent = "De salaristabel kon niet worden geladen. Start de tool via een lokale webserver.";
  });
