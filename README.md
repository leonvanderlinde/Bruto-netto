# Bruto-netto

Een Nederlandstalige bruto-netto rekentool. Start de tool vanuit deze map met:

```sh
python3 -m http.server 8000
```

Open daarna <http://localhost:8000>. De tool gebruikt geen externe JavaScript-pakketten.

## Salarisgegevens bijhouden

Vul `data/salarissen.csv` aan met één rij per cao, arbeidsvoorwaardengroep, schaal en trede. Bedragkolommen krijgen de naam `bedrag_JJJJ-MM-DD`; de datum geeft aan vanaf wanneer het voltijdssalaris geldt. Voeg een nieuwe bedragkolom toe wanneer salarissen wijzigen. De tool kiest de nieuwste ingangsdatum op of vóór de peildatum. CSV-bestanden met komma's of puntkomma's als scheidingsteken worden ondersteund.

`data/loonheffing.csv` bevat de Nederlandse box 1-tarieven voor 2026. De kolommen zijn `belastingjaar`, `schijf_vanaf`, `schijf_tot` en `tarief`. De tool schat de maandelijkse loonheffing met deze tarieven, de algemene heffingskorting en arbeidskorting voor werknemers onder de AOW-leeftijd. Een ingevuld bedrag bij loonheffing overschrijft de schatting.

De salaristabel is leeg omdat er geen cao-salarissen zijn aangeleverd; vul daarom zelf een voltijds maandsalaris in of voeg cao-gegevens toe. De schatting gaat uit van 12 gelijke maandsalarissen en houdt geen rekening met vakantiegeld, bonussen, persoonlijke aftrekposten, AOW-tarieven of een pensioenpremie vóór belasting. Lege bedragen voor verlof, pensioen en vergoedingen tellen als € 0. Dit is een indicatie en geen officiële salarisberekening.

De gebruikte tarieven en heffingskortingen zijn gebaseerd op de Belastingdienst-tabellen voor 2026:

- [Tarieven loonheffing 2026](https://www.belastingdienst.nl/wps/wcm/connect/bldcontenten/belastingdienst/business/payroll_taxes/you_are_not_established_in_the_netherlands_are_you_required_to_withhold_payroll_taxes/when_you_are_going_to_withhold_payroll_taxes/calculating_payroll_taxes/rates/rates-2026/table-1-brackets-wage-tax-national-insurance-contributions-2026)
- [Heffingskortingen loonheffing 2026](https://www.belastingdienst.nl/wps/wcm/connect/bldcontenten/belastingdienst/business/payroll_taxes/you_are_not_established_in_the_netherlands_are_you_required_to_withhold_payroll_taxes/when_you_are_going_to_withhold_payroll_taxes/calculating_payroll_taxes/rates/rates-2026/table-2a-2b-tax-credits-2026)

## Tests

```sh
npm test
```
