# Bruto-netto

Een Nederlandstalige bruto-netto rekentool. Start de tool vanuit deze map met:

```sh
python3 -m http.server 8000
```

Open daarna <http://localhost:8000>. De tool gebruikt geen externe JavaScript-pakketten.

## Salarisgegevens bijhouden

Vul `data/salarissen.csv` aan met één rij per cao, arbeidsvoorwaardengroep, schaal en trede. Gebruik `alle` als groep voor Kinderopvang, Middelbaar Beroepsonderwijs en Hoger Beroepsonderwijs. Bedragkolommen krijgen de naam `bedrag_JJJJ-MM-DD`; de datum geeft aan vanaf wanneer het voltijdssalaris geldt. Voeg een nieuwe bedragkolom toe wanneer salarissen wijzigen. De tool kiest het nieuwste ingevulde bedrag op of vóór de peildatum en toont dit bij de trede. Bedragen mogen Nederlandse duizendtalseparatoren en decimale komma's bevatten, bijvoorbeeld `3.688` of `3.688,50`. CSV-bestanden met komma's of puntkomma's als scheidingsteken worden ondersteund.

`data/loonheffing.csv` bevat de Nederlandse box 1-tarieven voor 2026. De kolommen zijn `belastingjaar`, `schijf_vanaf`, `schijf_tot` en `tarief`. De tool schat de maandelijkse loonheffing met deze tarieven, de algemene heffingskorting en arbeidskorting voor werknemers onder de AOW-leeftijd. Een ingevuld bedrag bij loonheffing overschrijft de schatting.

`data/CAO_en_premietabel.csv` bevat de cao-toeslagen en ABP-premies vanaf 1 januari 2027. Voor PO en VO wordt de hoge oktoberuitkering gebruikt voor schalen 1 t/m 8 en voor schalen 9 t/m 18 of L/A/D-schalen op de laatste trede; anders geldt de basisuitkering. Het pensioengevend maandinkomen bestaat uit het deeltijdssalaris, vakantie- en eindejaarsuitkering en waar van toepassing de oktoberuitkering. Vakantie-uitkering is minimaal het cao-minimumbedrag naar rato van de deeltijdfactor. De franchise wordt eveneens naar rato toegepast; het maandinkomen wordt gemaximeerd op de cao-grens. Kinderopvang heeft nog geen premietarieven voor 2027, dus daarvoor wordt alleen het pensioengevend inkomen getoond.

De huidige salaristabel bevat alleen bedragen vanaf 1 januari 2027. Voor een eerdere peildatum is geen tabelbedrag beschikbaar; vul dan zelf een voltijds maandsalaris in of voeg oudere gegevens toe. De schatting gaat uit van 12 gelijke maandsalarissen en houdt geen rekening met vakantiegeld, bonussen, persoonlijke aftrekposten, AOW-tarieven of een pensioenpremie vóór belasting. Lege bedragen voor verlof, pensioen en vergoedingen tellen als € 0. Dit is een indicatie en geen officiële salarisberekening.

De gebruikte tarieven en heffingskortingen zijn gebaseerd op de Belastingdienst-tabellen voor 2026:

- [Tarieven loonheffing 2026](https://www.belastingdienst.nl/wps/wcm/connect/bldcontenten/belastingdienst/business/payroll_taxes/you_are_not_established_in_the_netherlands_are_you_required_to_withhold_payroll_taxes/when_you_are_going_to_withhold_payroll_taxes/calculating_payroll_taxes/rates/rates-2026/table-1-brackets-wage-tax-national-insurance-contributions-2026)
- [Heffingskortingen loonheffing 2026](https://www.belastingdienst.nl/wps/wcm/connect/bldcontenten/belastingdienst/business/payroll_taxes/you_are_not_established_in_the_netherlands_are_you_required_to_withhold_payroll_taxes/when_you_are_going_to_withhold_payroll_taxes/calculating_payroll_taxes/rates/rates-2026/table-2a-2b-tax-credits-2026)

## Tests

```sh
npm test
```
