# Bruto-netto

Een Nederlandstalige bruto-netto rekentool. Start de tool vanuit deze map met:

```sh
python3 -m http.server 8000
```

Open daarna <http://localhost:8000>. De tool gebruikt geen externe JavaScript-pakketten.

## Salarisgegevens bijhouden

Vul `data/salarissen.csv` aan met één rij per cao, arbeidsvoorwaardengroep, schaal en trede. Bedragkolommen krijgen de naam `bedrag_JJJJ-MM-DD`; de datum geeft aan vanaf wanneer het voltijdssalaris geldt. Voeg een nieuwe bedragkolom toe wanneer salarissen wijzigen. De tool kiest de nieuwste ingangsdatum op of vóór de peildatum. CSV-bestanden met komma's of puntkomma's als scheidingsteken worden ondersteund.

`data/loonheffing.csv` is het gegevenssjabloon voor loonheffing per belastingjaar. De kolommen zijn `belastingjaar`, `schijf_vanaf`, `schijf_tot` en `tarief`. Vul de officiële gegevens voor 2026 in voordat deze tabel voor berekeningen wordt gebruikt.

De tabellen zijn leeg omdat er geen cao-salarissen of gevalideerde loonheffingsgegevens zijn aangeleverd. De invoervelden voor verlof, pensioen, loonheffing en vergoedingen accepteren voorlopig handmatige maandbedragen; hun specifieke rekenregels zijn nog niet geïmplementeerd. Netto en uitbetaling verschijnen alleen wanneer alle benodigde bedragen zijn ingevuld.

## Tests

```sh
npm test
```
