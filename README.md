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

## Automatická tabulka, výsledky a příští zápasy HFL

Aktuální ročník je **2026/27**. Zdroj údajů je veřejný [oficiální profil Invictusu na Futsalu Havířov](https://www.futsalhavirov.cz/klub/invictus-2011/).

Workflow **HFL – tabulka, výsledky a rozpis** kontroluje ligový web jednou denně v 03:17 UTC (04:17 v zimě a 05:17 v létě v Česku). GitHub může naplánovaný běh zpozdit. První aktualizace proběhne po začlenění změn do `main`; další lze spustit v **Actions → HFL – tabulka, výsledky a rozpis → Run workflow**. Workflow potřebuje povolené GitHub Actions a oprávnění zapisovat `data/hfl.json` do `main`.

Python skript `scripts/update-hfl-data.py` používá pouze standardní knihovnu. Zkontroluje ročník, úplnost tabulky, přítomnost Invictusu, termíny a výsledky. Chybná odpověď nebo výpadek zdroje nepřepíše poslední platný soubor. Neodehrané a odložené zápasy se nepovažují za výsledek 0:0. Zobrazené termíny používají časové pásmo Europe/Prague včetně letního času.

`hfl-live.js` zobrazuje tabulku na hlavní stránce a spolu s výsledky a rozpisem také na `havirovska-liga.html#aktualni-sezona`. Zápasové centrum používá stejná data pro příští utkání, kalendář a poslední výsledky.

Pro aktuální údaje se čte veřejný JSON přímo z větve `main` na `raw.githubusercontent.com`; při jeho nedostupnosti se použije publikovaná místní kopie a nakonec poslední platná kopie v prohlížeči. Je u ní uvedeno datum načtení. Toto řešení nevyžaduje samostatný server ani přístupový token v prohlížeči. Je záměrné: [commity vytvořené pomocí `GITHUB_TOKEN` samy nespouštějí sestavení GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site#troubleshooting-publishing-from-a-branch).

Na web se dostanou pouze údaje zveřejněné ligou. Úplný rozpis je dostupný přes odkaz na oficiální profil. Při změně ročníku upravte sezonu v Python skriptu, `hfl-live.js`, workflow a výchozích popiscích obou HTML stránek. Pokud liga změní strukturu tabulek, kontrola běhu v Actions nahlásí chybu místo publikování neúplných údajů.

Lokální ověření:

```bash
python3 -m unittest discover -s tests -p test_hfl_sync.py -v
node --test tests/hfl-live.test.cjs
python3 scripts/update-hfl-data.py --season 2026/27 --output data/hfl.json
```

Poslední příkaz vyžaduje přístup k ligovému webu; testy používají výslovně testovací údaje z `tests/fixtures/hfl-team.html`.

## Obsah k doplnění

Kontaktní e-mail zatím není uvedený. Klubový Instagram je propojený.

