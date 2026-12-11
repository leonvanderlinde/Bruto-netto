# Bruto-netto

Een Nederlandstalige bruto-netto rekentool. Start de tool vanuit deze map met:

```sh
python3 -m http.server 8000
```

Open daarna <http://localhost:8000>. De tool gebruikt geen externe JavaScript-pakketten.

## Salarisgegevens bijhouden

Vul `data/salarissen.csv` aan met één rij per cao, arbeidsvoorwaardengroep, schaal en trede. Gebruik `alle` als groep voor Kinderopvang, Middelbaar Beroepsonderwijs en Hoger Beroepsonderwijs. Bedragkolommen krijgen de naam `bedrag_JJJJ-MM-DD`; de datum geeft aan vanaf wanneer het voltijdssalaris geldt. Voeg een nieuwe bedragkolom toe wanneer salarissen wijzigen. De tool kiest het nieuwste ingevulde bedrag op of vóór de peildatum en toont dit bij de trede. Bedragen mogen Nederlandse duizendtalseparatoren en decimale komma's bevatten, bijvoorbeeld `3.688` of `3.688,50`. CSV-bestanden met komma's of puntkomma's als scheidingsteken worden ondersteund.

De loonheffing wordt berekend op basis van het jaar van de peildatum, uit `data/loonheffing.csv` (parameters per jaar) en `data/loonheffing_staffels.csv` (staffels met een jaarkolom, `1` betekent van toepassing). Alleen 2027 is momenteel ingevuld. De leeftijdsgroep wordt bij wijziging van de geboorte- of peildatum automatisch gekozen: na de 67e verjaardag de AOW-groep voor het geboortejaar, anders de jongere groep. Deze keuze kan handmatig worden aangepast; dit is geen bepaling van de wettelijke AOW-leeftijd. Loonheffingskorting staat standaard aan en kan worden uitgezet. Arbeidskorting staat vast aan en wordt alleen toegepast als ook loonheffingskorting aanstaat. Alleenstaande ouderenkorting kan worden geselecteerd. Een ingevuld maandbedrag overschrijft de automatische schatting.

Het loon voor loonheffing is het bruto maandloon min de werknemerspensioenpremie en verlofinhoudingen, met een ondergrens van nul. De gebruikte bedragen staan naast het belastbaar maandloon. De geschatte loonheffing wordt per maand getoond; de groene onderdeelregel toont het daadwerkelijk gebruikte maandbedrag, inclusief een eventuele handmatige inhouding. Als een geselecteerde pensioenpremie niet beschikbaar is, wordt de automatische loonheffing niet berekend. De zelfstandige functie `calculateLoonheffing(input, parameterRows, staffelRows)` ontvangt het belastbare maandloon al berekend en geeft de jaarbedragen en de op hele euro's afgeronde maandheffing terug. Staffels moeten per regeling en leeftijdsgroep aaneengesloten zijn vanaf nul en eindigen met precies één rij zonder bovengrens. Bij arbeidskorting is `vaste_waarde` de korting aan het begin van de staffel; `percentage` is negatief voor afbouw. Een eindstaffel met nulwaarde en nulpercentage geeft een vervallen korting weer.

Let op: de aangeleverde arbeidskortingstaffels voor 2027 sluiten qua `vaste_waarde` niet op alle omslagpunten op elkaar aan. De berekening volgt deze waarden letterlijk; laat de fiscale gegevens controleren voordat de uitkomst wordt gebruikt.

`data/CAO en premietabel.csv` bevat de cao-toeslagen en ABP-premies vanaf 1 januari 2027. Voor PO en VO wordt de hoge oktoberuitkering gebruikt voor schalen 1 t/m 8 en voor schalen 9 t/m 18 of L/A/D-schalen op de laatste trede; anders geldt de basisuitkering. Het pensioengevend maandinkomen bestaat uit het deeltijdssalaris, vakantie- en eindejaarsuitkering en waar van toepassing de oktoberuitkering. Vakantie-uitkering is minimaal het cao-minimumbedrag naar rato van de deeltijdfactor. De franchise wordt eveneens naar rato toegepast; het maandinkomen wordt gemaximeerd op de cao-grens. Kinderopvang heeft nog geen premietarieven voor 2027, dus daarvoor wordt alleen het pensioengevend inkomen getoond.

De huidige salaristabel bevat alleen bedragen vanaf 1 januari 2027. Voor een eerdere peildatum is geen tabelbedrag beschikbaar; vul dan zelf een voltijds maandsalaris in of voeg oudere gegevens toe. De schatting gaat uit van 12 gelijke belastbare maandlonen en houdt geen rekening met vakantiegeld, bonussen of persoonlijke aftrekposten. Lege bedragen voor verlof en vergoedingen tellen als € 0. Dit is een indicatie en geen officiële salarisberekening.

## Tests

```sh
npm test
```
