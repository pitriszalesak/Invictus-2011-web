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

## Denní automatická aktualizace HFL

Zdroj údajů je veřejný [oficiální profil Invictusu na Futsalu Havířov](https://www.futsalhavirov.cz/klub/invictus-2011/). Workflow **HFL – denní aktualizace statistik** načítá data jednou denně v 03:17 UTC (04:17 v zimě a 05:17 v létě v Česku). GitHub může naplánovaný běh zpozdit. Aktualizace nepotřebuje otevřený ChatGPT ani další předplatné ChatGPT.

Synchronizuje se:

- průběžná ligová tabulka, body, bilance a skóre;
- výsledky a další termíny Invictusu včetně zápasového centra a kalendáře;
- zveřejněné hráčské starty, góly, žluté a červené karty;
- navazující hráčské profily, historické žebříčky a týmové součty;
- nově sledované ročníky v archivu sezon.

Skript `scripts/update-hfl-data.py` automaticky rozpozná ročník v oficiální tabulce. Denní soubor `data/hfl.json` uchovává také dříve synchronizované sezony, takže přechod na další ročník nevyžaduje změnu kódu. Nové záznamy HFL se připočítávají k dosud ověřenému historickému základu do sezony 2025/26. Ostatní soutěže (Karviná a Ostrava) jsou vedeny v doloženém archivním rozsahu; futsalhavirov.cz k nim neposkytuje průběžná data. Údaje z minulosti, které liga ve zdroji nezveřejňuje, se nedopočítávají odhadem.

Hráčské fotografie, čísla a životopisy spravuje stávající `players-data.js`. Denní synchronizace doplňuje statistické řádky HFL a přepočítává odpovídající součty. Počet sezon, zápasů a gólů se aktualizuje také v týmových přehledech. U historických výsledků zůstává uveden doložený rozsah evidence.

### Spuštění a kontrola

Po začlenění změn do `main` se spustí první aktualizace. Další lze vyvolat v **Actions → HFL – denní aktualizace statistik → Run workflow**. Workflow potřebuje povolené GitHub Actions a oprávnění zapisovat `data/hfl.json` do `main`. Živý zdroj se před sloučením ověřuje samostatnou kontrolou v pull requestu; při nedostupném zdroji není návrh připraven k nasazení.

Při HTTP 401 nebo 403 je potřeba s provozovatelem ligového webu ověřit povolený automatický přístup nebo veřejný datový export/API. Samotná chyba přístupu není důkazem napadení webu. Kód neobchází přihlášení ani omezení zdroje a nepotřebuje heslo v prohlížeči.

Kontroluje se ročník, úplnost tabulek, přítomnost Invictusu, termíny, odkazy a statistické hodnoty. Neplatná odpověď nebo výpadek zdroje nepřepíše poslední platný soubor. Neodehrané a odložené zápasy se nepovažují za výsledek 0:0. Časy používají Europe/Prague včetně letního času. Všechny přesměrované požadavky musí zůstat na povolených HTTPS adresách ligového webu.

`hfl-live.js` čte veřejný JSON přímo z větve `main` na `raw.githubusercontent.com`; při jeho nedostupnosti použije publikovanou místní kopii a nakonec poslední platnou kopii v prohlížeči. Zobrazuje datum posledního načtení. Toto řešení nevyžaduje samostatný server ani přístupový token v prohlížeči. Přímé načítání je záměrné: [commity vytvořené pomocí GITHUB_TOKEN samy nespouštějí sestavení GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site#troubleshooting-publishing-from-a-branch).

Lokální ověření bez síťového přístupu:

```bash
python3 -m unittest discover -s tests -p test_hfl_sync.py -v
node --test tests/hfl-live.test.cjs
```

Načtení skutečných dat (vyžaduje dostupný ligový web):

```bash
python3 scripts/update-hfl-data.py --output data/hfl.json
```

Test prohlížeče v CI používá Playwright 1.62.0 a výslovně testovací údaje z `tests/fixtures/hfl-team.html`. Ověřuje hlavní stránku, HFL, hráčský profil, historii, archiv a výpadek zdroje. Testovací statistiky se nepublikují.

## Obsah k doplnění

Kontaktní e-mail zatím není uvedený. Klubový Instagram je propojený.

