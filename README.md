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

Workflow **Web – tabulky, úvod, Instagram a galerie** ověřuje změny v prohlížeči bez přístupu k ligovému zdroji. Po změně hlavní větve navíc porovná veřejně dostupné HTML, skripty, styly, data a zdrojové obrázky s nasazeným commitem. Testovací Instagram je oddělený od skutečného profilu.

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

Jediný podklad je `data/match-records-2026-27.json`. Po jeho úpravě spusťte:

```bash
node scripts/render-match-records.mjs
node scripts/render-match-records.mjs --check
```

Generátor ověřuje součty branek a aktualizuje přehled, jednotlivé zápisy i poslední výsledky v zápasovém centru. Hráčské součty navazuje samostatný přepočet popsaný níže. Prohlížečové testy kontrolují všech osm detailů na počítači i telefonu, navigaci, karty a rozměry stránky.

```bash
python3 tests/browser-match-records.py
```

## Hráčské statistiky včetně sezony 2026/27

Letošní starty, góly a karty se počítají z jednotlivých sestav v `data/match-records-2026-27.json`. Každý uvedený hráč má jeden start za utkání; druhá žlutá a následné vyloučení se nepřičítají znovu z textové poznámky. Nuly u hráčů bez letošního startu jsou výslovné. Po změně zápisů spusťte:

```bash
node scripts/render-match-records.mjs
node scripts/sync-player-season-stats.mjs
node scripts/generate-player-pages.mjs
node scripts/sync-player-season-stats.mjs --check
python3 tests/test-player-season-statistics.py --data-only
```

Přepočet nahrazuje pouze řádek Invictusu pro aktuální sezonu a znovu sečte doložené sezonní řádky v profilu. Opakované spuštění je bezpečné; ani dříve vložená Nicolasova sezona se nezdvojuje. Historické řádky a ostatní kluby zůstávají zachované. Soukop, Stebel a Adamčík mají zatím doloženou jen sezonu 2026/27, což profily výslovně uvádějí. Profilové součty jsou součty dostupných hráčských záznamů, nikoli záruka kompletní kariéry.

Klubové žebříčky na úvodu a v historii započítávají výhradně Invictus, včetně ověřených karvinských a ostravských údajů. Jejich neměnný podklad do sezony 2025/26 je v `data/club-rankings-baseline.json`; k němu přibývá letošní sezona právě jednou. Proto se klubové součty mohou lišit od individuálních profilů. Přehled přepočtené sezony je v `data/player-season-2026-27.json`. Smazaní hráči se do aktivní soupisky nevracejí, jejich doložené zápasy zůstávají v historii.

Při přechodu na další sezonu je potřeba nejprve ověřit a aktualizovat historický podklad. Test obsahuje konkrétní kontrolní součty z prvních osmi zápisů; při doplnění dalších utkání aktualizujte také tyto očekávané hodnoty podle nových zápisů. Úplná kontrola profilů, součtů, modalů a žebříčků v prohlížeči:

```bash
python3 tests/test-player-season-statistics.py
```

## Obsah k doplnění

Kontaktní e-mail zatím není uvedený. Klubový Instagram je propojený.
