# Invictus 2011 – web pro GitHub Pages

Hotová jednostránková prezentace klubu. Web nevyžaduje instalaci ani sestavení.

## Nasazení

Nahrajte obsah této složky do kořene repozitáře GitHub Pages:

- `index.html`
- `style.css`
- `script.js`
- složku `assets`

## Snadné úpravy

- Texty a sekce: `index.html`
- Hráči a názvy fotografií: začátek `script.js`
- Statistiky hráčů: generovaný soubor `players-data.js`
- Barvy a vzhled: proměnné na začátku `style.css`
- Fotografie galerie: složka `assets` a sekce `gallery-grid` v `index.html`

## Automatický Instagram feed

Sekce Instagram používá oficiální vložení veřejného profilu `@futsalinvictus2011` přes `https://www.instagram.com/embed.js`. Obsah se obnovuje přímo na straně Instagramu a web nepotřebuje přístupový token, Meta aplikaci ani naplánovaný GitHub Actions workflow.

## Úvod, Instagram a mobilní galerie

Úvodní stránka rozlišuje aktuální sezonu od archivních výsledků. Průběžné pořadí a střelce z dodaného přehledu zobrazí i při nedostupnosti ligového zdroje; příští zápas čeká na ověřený rozpis. Klubové novinky, fotografie a Instagram mají také vlastní přehled na úvodní stránce.

`instagram.js` načítá náhled až při otevření instagramové sekce. Při chybě nebo po 12 sekundách bez vytvořeného náhledu nabídne přímý odkaz a opakování. Přítomnost vloženého rámce neoznačuje jako ověřený živý obsah; Instagram může zobrazit přihlášení nebo obsah blokovat.

`gallery.js` je společný pro úvodní i samostatnou galerii. Umožňuje ovládání tlačítky, šipkami, klávesou Escape a vodorovným tahem jednoho prstu. Vícedotykové gesto ponechává přiblížení prohlížeče. Mobilní ovládání respektuje bezpečné okraje displeje.

Workflow **Web – tabulky, úvod, Instagram a galerie** ověřuje změny před sloučením v prohlížeči bez přístupu k ligovému zdroji. Workflow **Aktualizace zápisů a hráčských statistik** po změně hlavní větve provede přepočet, publikuje výsledek a porovná veřejně dostupné HTML, skripty, styly, data a zdrojové obrázky s konečnou verzí. Testovací Instagram je oddělený od skutečného profilu.

Lokální kontrola prohlížeče (Playwright 1.62.0 s nainstalovaným Chromium):

```bash
python3 tests/test-site-ui.py
python3 tests/test-season-snapshot.py
```

## Průběžná tabulka a kluboví střelci 2026/27

`data/season-snapshot.json` obsahuje přepis dvou obrázků dodaných klubem: `IMG_0647.png` (14 týmů) a `IMG_0645.png` (pět střelců). Datum 1. 1. 2027 označuje vložení, nikoli datum platnosti statistik. Pořadí při shodě bodů/gólů odpovídá podkladům. Pět uvedených střelců má dohromady 11 gólů. Všech 14 týmových branek je nyní doložených v samostatných digitálních zápisech; dodaný výběr pěti střelců zůstává zachovaný.

Původní PNG v `assets/season-2026-27` jsou zachována beze změny. Dekorativní výřezy přes SVG viewBox používají původní znaky a portréty vedle čitelného HTML textu. Tabulky fungují i bez JavaScriptu a jsou shodné na úvodu i na `havirovska-liga.html`. Na telefonu lze ligové statistiky posouvat do stran, přičemž klub zůstává viditelný.

Po úpravě údajů spusťte:

```bash
node scripts/render-season-snapshot.mjs
node scripts/render-season-snapshot.mjs --check
```

Generátor ověřuje bilance zápasů, body a součty gólů a aktualizuje obě tabulky i stav v `match-center-data.js`. Sám nic nestahuje z HFL. Automatická denní synchronizace zůstává samostatně v konceptu PR #14 a není součástí tohoto nasazení. Archivní výsledky a historické součty hráčů tímto přehledem neměníme.

## Digitální zápisy sezony 2026/27

Sezona má přehled všech osmi odehraných zápasů na úvodní stránce a na `sezona-2026-27.html`. Každý výsledek odkazuje na samostatný digitální zápis ve složce `zapasy`: skóre, poločas, sestavy obou týmů, střelci, karty a oficiální osoby.

Údaje pocházejí z fotografií zápisů dodaných klubem. Ve veřejném přepisu nejsou data narození, podpisy ani původní snímky. Nečitelná jména jsou označená. Herní čísla odpovídají konkrétním zápisům a mohou se lišit od aktuálních čísel na soupisce.

Jediný podklad je `data/match-records-2026-27.json`. Po uložení do hlavní větve naváže automatická aktualizace. Pro místní přegenerování celého propojeného obsahu:

```bash
node scripts/refresh-season.mjs
node scripts/refresh-season.mjs --check
```

Generátor ověřuje součty branek a aktualizuje přehled, jednotlivé zápisy i poslední výsledky v zápasovém centru. Hráčské součty navazuje samostatný přepočet popsaný níže. Prohlížečové testy kontrolují všech osm detailů na počítači i telefonu, navigaci, karty a rozměry stránky.

```bash
python3 tests/browser-match-records.py
```

## Hráčské statistiky včetně sezony 2026/27

Letošní starty, góly a karty se počítají z jednotlivých sestav v `data/match-records-2026-27.json`. Každý uvedený hráč má jeden start za utkání; druhá žlutá a následné vyloučení se nepřičítají znovu z textové poznámky. Nuly u hráčů bez letošního startu jsou výslovné. Po změně zápisů proběhne přepočet automaticky po uložení do větve `main`. Pro místní kontrolu lze spustit:

```bash
node scripts/refresh-season.mjs
node scripts/refresh-season.mjs --check
python3 tests/test-player-season-statistics.py --data-only
```

Přepočet nahrazuje pouze řádek Invictusu pro aktuální sezonu a znovu sečte doložené sezonní řádky v profilu. Opakované spuštění je bezpečné; ani dříve vložená Nicolasova sezona se nezdvojuje. Historické řádky a ostatní kluby zůstávají zachované. Soukop, Stebel a Adamčík mají zatím doloženou jen sezonu 2026/27, což profily výslovně uvádějí. Profilové součty jsou součty dostupných hráčských záznamů, nikoli záruka kompletní kariéry.

Klubové žebříčky na úvodu a v historii započítávají výhradně Invictus, včetně ověřených karvinských a ostravských údajů. Jejich neměnný podklad do sezony 2025/26 je v `data/club-rankings-baseline.json`; k němu přibývá letošní sezona právě jednou. Proto se klubové součty mohou lišit od individuálních profilů. Přehled přepočtené sezony je v `data/player-season-2026-27.json`. Smazaní hráči se do aktivní soupisky nevracejí, jejich doložené zápasy zůstávají v historii.

Při přechodu na další sezonu je potřeba nejprve ověřit a aktualizovat historický podklad. Testy vycházejí z počtu a obsahu aktuálních zápisů. Samostatná izolovaná zkouška přidává další utkání, ověřuje přesné přírůstky, opravu i odstranění a kontroluje, že opakování nic nezdvojí. Nový zápis nevyžaduje ruční změnu očekávaného počtu zápasů v testech. Úplná kontrola profilů, součtů, modalů a žebříčků v prohlížeči:

```bash
python3 tests/test-player-season-statistics.py
```

## Automatické aktualizace po vložení zápisu

### Výsledková grafika pro oba zápasy hracího dne

Po uložení zápisů do hlavní větve se automaticky vytvoří také společný obrázek pro dva zápasy se stejným datem v časovém pásmu Europe/Prague. První samostatný zápis už aktualizuje výsledky a statistiky; grafika počká na druhý. Časy určují pořadí obou utkání a domácí/hosté zůstávají podle zápisu. Výsledky, vlastní střelci, bodový zisk i bilance dne vycházejí ze stejných dat jako digitální zápisy.

Schválená černo-zlatá šablona, původní znaky všech 14 klubů a licencovaná písma jsou v `assets/social-template`; jejich nastavení je v `data/matchday-graphic-config.json`. Generátor `scripts/render-matchday-graphics.mjs` vytváří PNG 1080 × 1350 pro příspěvek a PNG 1080 × 1920 pro Stories. Malý WebP náhled na stránce šetří přenos dat. Odkazy ke stažení jsou u jednotlivých hracích dnů na `sezona-2026-27.html`, v detailech obou utkání a pro nejnovější dokončený den na úvodu.

Oprava skóre nebo střelce obnoví oba obrázky i verzi odkazu pro vyprázdnění cache. Nezměněné podklady se znovu nevykreslují. Po odebrání jednoho ze dvou zápisů zmizí i neúplná grafika a její odkazy. Manifest `data/matchday-graphics.json` eviduje úplné i čekající dny a kontrolní součty všech exportů v `assets/matchday-graphics`. Neplatné skóre, nesouhlasící střelci, duplicitní zápis, třetí zápas ve stejný den nebo chybějící znak ukončí generování před zápisem výstupů.

Přepočet je součástí společného příkazu `node scripts/refresh-season.mjs` i jednoho publikačního workflow. Pro místní spuštění je potřeba Node.js, Inkscape a ImageMagick (`convert`); Ubuntu: `sudo apt-get install inkscape imagemagick`. Písma se načítají ze složky šablony s vlastní dočasnou konfigurací. Jejich licence OFL jsou přiložené. Izolovaná zkouška `python3 tests/test-matchday-graphics.py` ověřuje doplnění druhého utkání, české datum přes půlnoc UTC, opravy, opakování, obnovu chybějícího souboru, odstranění a odmítnutí chybných dat. Prohlížečové testy kontrolují skutečné stažení obou PNG, odkazy bez JavaScriptu a zobrazení na telefonu i počítači. Kontrola po publikaci porovnává se zdrojem také manifest a všechny vygenerované obrázky. Obrázky se na Instagram samy neodesílají.

Stačí přidat nebo opravit utkání v `data/match-records-2026-27.json`, upravit `updatedAt` na datum přepisu a uložit změnu do hlavní větve. Samotné přiložení fotografie do chatu ještě není digitální přepis; při zpracování nové fotografie doplňujeme tento jediný datový podklad. Jednotlivé zápasy musí mít jedinečné ID. Změny lze před sloučením zkontrolovat v PR.

Workflow **Aktualizace zápisů a hráčských statistik** automaticky obnoví rozpis a výsledky, digitální zápisy, sezonní řádky hráčů, dostupné součty, samostatné profily, klubové žebříčky na úvodu i v historii a mapu webu. Před publikováním kontroluje součty branek a karet a duplicity. Oprava stejného zápisu nahrazuje původní hodnoty. Odstranění zápisu také odstraní jeho generovanou stránku; ručně vytvořené stránky bez značky generátoru nemaže.

Celý přepočet zajišťuje `node scripts/refresh-season.mjs`; kontrolní režim `--check` ověřuje i profily a verze datových skriptů. Verze skriptů se odvozují od obsahu, takže prohlížeč dostane nová data také po opravě zápisu se stejným datem.

Přepočet, uložení, mapa webu a publikace mají jeden společný workflow. Při souběžné editaci se načte nejnovější hlavní větev a přepočet se zopakuje; skript nepřepisuje cizí změny starou vygenerovanou verzí. Nepoužívá force push. Neplatný zápis ukončí aktualizaci před uložením generovaných souborů. Původní samostatná automatizace sitemap je nahrazena tímto společným postupem.

Po automatickém commitu workflow výslovně vyžádá sestavení GitHub Pages a ověří zveřejněné soubory. Nespoléhá na spuštění dalšího workflow botím commitem. Ověření a ruční spuštění je dostupné v záložce Actions. Tato automatizace čerpá z klubových zápisů; denní načítání HFL v konceptu PR #14 zůstává samostatnou změnou.

```bash
python3 tests/test-season-refresh.py
```

## Klubová čísla na úvodní stránce

Stejný automatický přepočet aktualizuje také dlaždice soutěžních zápasů a vstřelených gólů. Historický základ se čte z číselných týmových bilancí v `season-archive-data.js` a aktuální sezona výhradně z digitálních zápisů. Původních 198 zápasů a 397 gólů pochází z 12 soutěžních bilancí do ročníku 2025/26; tato čísla byla na webu již v srpnu 2026. Po započtení osmi utkání s 14 góly proto úvod uvádí 206 zápasů a 411 gólů.

`scripts/sync-club-totals.mjs` obnovuje HTML i přehled `data/club-totals.json`. Přidání zápisu zvýší počet o jeden a góly podle výsledku Invictusu. Oprava výsledku nebo odstranění zápisu se přepočítá znovu z celého podkladu; góly se nesčítají z hráčských kariérních součtů. Starší nedohledaná utkání se neodhadují. Rok založení vychází z roku 2011 a počet společných let se vztahuje k počátku soutěžní sezony, tedy 15 pro jubilejní sezonu 2026/27.

Kontrolu `python3 tests/test-club-totals.py` doplňuje dočasné testovací utkání ve společném regresním testu: ověřuje přírůstek +1 zápas/+3 góly, opravu na +2 góly, opakování a návrat k původním hodnotám po odstranění. Dlaždice mají správné údaje i bez JavaScriptu.

## Obsah k doplnění

Kontaktní e-mail zatím není uvedený. Klubový Instagram je propojený.
