# Bruto-netto

Een Nederlandstalige bruto-netto rekentool. Start de tool vanuit deze map met:

```sh
python3 -m http.server 8000
```

Open daarna <http://localhost:8000>. De tool gebruikt geen externe JavaScript-pakketten.

## Salarisgegevens bijhouden

Vul `data/salarissen.csv` aan met één rij per cao, arbeidsvoorwaardengroep, schaal en trede. Gebruik `alle` als groep voor Kinderopvang en Hoger Beroepsonderwijs; de groepskeuze wordt voor deze cao's automatisch overgeslagen. Voor Middelbaar Beroepsonderwijs zijn de afzonderlijke groepen opgenomen. Bedragkolommen krijgen de naam `bedrag_JJJJ-MM-DD`; de datum geeft aan vanaf wanneer het voltijdssalaris geldt. Voeg een nieuwe bedragkolom toe wanneer salarissen wijzigen. De tool kiest het nieuwste ingevulde bedrag op of vóór de peildatum en toont dit bij de trede. Bedragen mogen Nederlandse duizendtalseparatoren en decimale komma's bevatten, bijvoorbeeld `3.688` of `3.688,50`. CSV-bestanden met komma's of puntkomma's als scheidingsteken worden ondersteund.

Bij bruto salaris kan een maandfactor worden ingevuld om een gedeeltelijke maand te berekenen, bijvoorbeeld `21/31`. Deze factor wordt toegepast naast de deeltijdfactor. De maandelijkse reserveringen voor vakantie-, eindejaars- en oktoberuitkering worden getoond zodra de beschikbare cao-gegevens de berekening toelaten.

De automatische loonheffing gebruikt voor 2026 de witte maandtabel voor inwoners van Nederland met volledige belasting- en premieplicht, volgens de *Rekenvoorschriften voor de geautomatiseerde loonadministratie 2026*, versie 2, paragraaf 2. De berekening houdt rekening met de loonstappen, afrondingen, arbeidskorting, algemene heffingskorting en eventuele ouderenkortingen. Boven het hoogste tabelloon wordt de tijdvaktabelsystematiek toegepast. Voor 2027 gebruikt de tool voorlopig dezelfde cijfers en rekenvoorschriften van 2026; de uitkomst is geen officiële berekening voor 2027. Voor andere jaren is geen automatische loonheffing beschikbaar. De oude 2027-gegevens in `data/loonheffing.csv` en `data/loonheffing_staffels.csv` worden niet gebruikt. Vervang de voorlopige berekening voor 2027 pas na controle van de officiële voorschriften en tabellen.

De leeftijdsgroep wordt voor 2026 en 2027 automatisch gekozen vanaf de eerste dag van de maand waarin iemand 67 wordt. Deze keuze kan handmatig worden aangepast. Loonheffingskorting staat standaard aan en kan worden uitgezet; arbeidskorting wordt alleen bij loonheffingskorting toegepast. Alleenstaande ouderenkorting kan worden geselecteerd voor een AOW-gerechtigde; controleer zelf of deze van toepassing is.

Het loon voor loonheffing is het bruto maandloon min de werknemerspensioenpremie en verlofinhoudingen, met een ondergrens van nul. De zelfstandige functie `calculateLoonheffing(input)` ontvangt het belastbare maandloon en geeft de maandinhouding in centen, de verrekende jaarbedragen en het gebruikte `rekenjaar` terug. Bij een te laag loon worden kortingen afgetopt volgens de voorschriften. Een handmatig maandbedrag overschrijft de automatische loonheffing.

De beschikbare pensioenpremietabel betreft uitsluitend 2027. Voor een andere peildatum met pensioenverzekering moet de werknemerspremie handmatig worden ingevuld; kies alleen voor geen pensioenverzekering als dat werkelijk van toepassing is. De huidige salaristabel begint eveneens in 2027: voor 2026 moet het salaris handmatig worden ingevuld.

De berekening is een indicatie voor regulier maandloon, niet voor bijzondere beloningen, uitkeringen, buitenlandse woonlanden, beperkte belasting- of premieplicht, jonggehandicaptenkorting of andere bijzondere situaties. Zij vervangt geen volledige salarisadministratie.

`data/CAO en premietabel.csv` bevat de cao-toeslagen en ABP-premies vanaf 1 januari 2027. Voor PO en VO wordt de hoge oktoberuitkering gebruikt voor schalen 1 t/m 8 en voor schalen 9 t/m 18 of L/A/D-schalen op de laatste trede; anders geldt de basisuitkering. Het pensioengevend maandinkomen bestaat uit het deeltijdssalaris, vakantie- en eindejaarsuitkering en waar van toepassing de oktoberuitkering. Vakantie-uitkering is minimaal het cao-minimumbedrag naar rato van de deeltijdfactor. De franchise wordt eveneens naar rato toegepast; het maandinkomen wordt gemaximeerd op de cao-grens. Kinderopvang heeft nog geen premietarieven voor 2027, dus daarvoor wordt alleen het pensioengevend inkomen getoond.

De huidige salaristabel bevat alleen bedragen vanaf 1 januari 2027. Voor een eerdere peildatum is geen tabelbedrag beschikbaar; vul dan zelf een voltijds maandsalaris in of voeg oudere gegevens toe. De schatting gaat uit van 12 gelijke belastbare maandlonen en houdt geen rekening met vakantiegeld, bonussen of persoonlijke aftrekposten. Lege bedragen voor verlof en vergoedingen tellen als € 0. Dit is een indicatie en geen officiële salarisberekening.

## Tests

```sh
npm test
```
