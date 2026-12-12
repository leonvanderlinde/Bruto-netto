# Bruto-netto

Een Nederlandstalige bruto-netto rekentool. Start de tool vanuit deze map met:

```sh
python3 -m http.server 8000
```

Open daarna <http://localhost:8000>. De tool gebruikt geen externe JavaScript-pakketten.

## Salarisgegevens bijhouden

Vul `data/salarissen.csv` aan met één rij per cao, arbeidsvoorwaardengroep, schaal en trede. Gebruik `alle` als groep voor Kinderopvang en Hoger Beroepsonderwijs; de groepskeuze wordt voor deze cao's automatisch overgeslagen. Voor Middelbaar Beroepsonderwijs zijn de afzonderlijke groepen opgenomen. Bedragkolommen krijgen de naam `bedrag_JJJJ-MM-DD`; de datum geeft aan vanaf wanneer het voltijdssalaris geldt. Voeg een nieuwe bedragkolom toe wanneer salarissen wijzigen. De tool kiest het nieuwste ingevulde bedrag op of vóór de peildatum en toont dit bij de trede. Bedragen mogen Nederlandse duizendtalseparatoren en decimale komma's bevatten, bijvoorbeeld `3.688` of `3.688,50`. CSV-bestanden met komma's of puntkomma's als scheidingsteken worden ondersteund.

Bij bruto salaris kan een maandfactor worden ingevuld om een gedeeltelijke maand te berekenen, bijvoorbeeld `21/31`. Deze factor wordt toegepast naast de deeltijdfactor. De maandelijkse reserveringen voor vakantie-, eindejaars- en oktoberuitkering worden getoond zodra de beschikbare cao-gegevens de berekening toelaten.

De automatische loonheffing gebruikt `data/loonheffing.csv` voor de witte maandtabel voor inwoners van Nederland met volledige belasting- en premieplicht. De 2026-kolom volgt de *Rekenvoorschriften voor de geautomatiseerde loonadministratie 2026*, versie 2, paragraaf 2. De berekening houdt rekening met de loonstappen, afrondingen, arbeidskorting, algemene heffingskorting en eventuele ouderenkortingen. Boven het hoogste tabelloon wordt de tijdvaktabelsystematiek toegepast.

De kolom 2027 is bewust leeg. Zolang die volledig leeg is, gebruikt de tool voorlopig de waarden en rekenvoorschriften van 2026 en toont een waarschuwing; dit is geen officiële berekening voor 2027. Vul zodra bekend **alle** waarden voor 2027 in, inclusief ongewijzigde waarden en nullen, na controle van de officiële rekenvoorschriften en witte maandtabellen. Gebruik getallen zonder duizendtalscheiding en met een punt als decimaalteken; percentages zijn fracties (bijvoorbeeld `0.15` voor 15%). De grenzen, tarieven en vaste bedragen van de drie belastingschijven en de opbouw en afbouw van kortingen staan per parameter op een eigen rij. Een gedeeltelijk ingevulde of ongeldige kolom leidt tot een fout, niet tot een menging van jaren. De gebruikte formules gaan uit van de structuur van de voorschriften van 2026: controleer bij nieuwe voorschriften ook of de formules, afrondingen en het aantal schijven aangepast moeten worden. Voor andere jaren is geen automatische loonheffing beschikbaar. `data/loonheffing_staffels.csv` wordt niet gebruikt.

De leeftijdsgroep wordt voor 2026 en 2027 automatisch gekozen vanaf de eerste dag van de maand waarin iemand de AOW-leeftijd uit de gebruikte kolom bereikt (nu 67 jaar). Deze keuze kan handmatig worden aangepast. Loonheffingskorting staat standaard aan en kan worden uitgezet; arbeidskorting wordt alleen bij loonheffingskorting toegepast. Alleenstaande ouderenkorting kan worden geselecteerd voor een AOW-gerechtigde; controleer zelf of deze van toepassing is.

Het loon voor loonheffing is het bruto maandloon min de werknemerspensioenpremie en verlofinhoudingen, met een ondergrens van nul. De zelfstandige functie `calculateLoonheffing(input)` ontvangt naast het belastbare maandloon de met `parseCsv` ingelezen tabel als `input.rows` en geeft de maandinhouding in centen, de verrekende jaarbedragen en het gebruikte `rekenjaar` terug. Bij een te laag loon worden kortingen afgetopt volgens de voorschriften. Een handmatig maandbedrag overschrijft de automatische loonheffing.

De beschikbare pensioenpremietabel betreft uitsluitend 2027. Voor een andere peildatum met pensioenverzekering moet de werknemerspremie handmatig worden ingevuld; kies alleen voor geen pensioenverzekering als dat werkelijk van toepassing is. De huidige salaristabel begint eveneens in 2027: voor 2026 moet het salaris handmatig worden ingevuld.

De berekening is een indicatie voor regulier maandloon, niet voor bijzondere beloningen, uitkeringen, buitenlandse woonlanden, beperkte belasting- of premieplicht, jonggehandicaptenkorting of andere bijzondere situaties. Zij vervangt geen volledige salarisadministratie.

`data/CAO en premietabel.csv` bevat de cao-toeslagen en pensioenpremies vanaf 1 januari 2027. Voor PO en VO wordt de hoge oktoberuitkering gebruikt voor schalen 1 t/m 8 en voor schalen 9 t/m 18 of L/A/D-schalen op de laatste trede; anders geldt de basisuitkering. Het pensioengevend maandinkomen bestaat uit het deeltijdssalaris, vakantie- en eindejaarsuitkering en waar van toepassing de oktoberuitkering. Vakantie-uitkering is minimaal het cao-minimumbedrag naar rato van de deeltijdfactor. De franchise wordt eveneens naar rato toegepast; het maandinkomen wordt gemaximeerd op de cao-grens.

Voor Kinderopvang wordt standaard PFZW gekozen. De reguliere OP/NP-premie gebruikt de voltijdgrens van € 137.800 per jaar naar rato van de deeltijd- en maandfactor; de WIA-excedentpremie gebruikt het inkomen zonder die grens. De deeltijdfactor wordt afgerond op vier decimalen. De jaarlijkse franchises in de premietabel zijn **voorlopig de bedragen van 2026** (€ 17.283 voor OP/NP en € 79.409 voor WIA-excedent); vervang ze zodra de bedragen voor 2027 bekend zijn. De verdeling van de OP/NP-premie (12,9% werknemer en 13,0% werkgever) is eveneens voorlopig op basis van 2026; de WIA-excedentpremie van 3,17% is volledig voor de werkgever.

Een afwijkend pensioengevend maandinkomen vervangt het automatisch berekende maandinkomen voor de werknemers- en werkgeverspremie. Dit is het definitieve maandbedrag: het wordt niet nogmaals naar rato berekend of gemaximeerd. De franchise blijft wel naar rato gelden. Een handmatig ingevulde werknemerspremie blijft voorrang houden bij de berekening van loonheffing en netto salaris.

De huidige salaristabel bevat alleen bedragen vanaf 1 januari 2027. Voor een eerdere peildatum is geen tabelbedrag beschikbaar; vul dan zelf een voltijds maandsalaris in of voeg oudere gegevens toe. De schatting gaat uit van 12 gelijke belastbare maandlonen en houdt geen rekening met vakantiegeld, bonussen of persoonlijke aftrekposten. Lege bedragen voor verlof en vergoedingen tellen als € 0. Dit is een indicatie en geen officiële salarisberekening.

## Tests

```sh
npm test
```
