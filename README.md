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

Úvodní stránka rozlišuje aktuální sezonu od archivních výsledků. Pokud nejsou nové ligové údaje ověřené, zobrazí odpovídající hlášení a odkazy na soupisku a galerii. Klubové novinky, fotografie a Instagram mají také vlastní přehled na úvodní stránce.

`instagram.js` načítá náhled až při otevření instagramové sekce. Při chybě nebo po 12 sekundách bez vytvořeného náhledu nabídne přímý odkaz a opakování. Přítomnost vloženého rámce neoznačuje jako ověřený živý obsah; Instagram může zobrazit přihlášení nebo obsah blokovat.

`gallery.js` je společný pro úvodní i samostatnou galerii. Umožňuje ovládání tlačítky, šipkami, klávesou Escape a vodorovným tahem jednoho prstu. Vícedotykové gesto ponechává přiblížení prohlížeče. Mobilní ovládání respektuje bezpečné okraje displeje.

Workflow **Web – úvod, Instagram a galerie** ověřuje změny v prohlížeči bez přístupu k ligovému zdroji. Po změně hlavní větve navíc porovná veřejně dostupné HTML, skripty a styl s nasazeným commitem. Testovací Instagram je oddělený od skutečného profilu.

Lokální kontrola prohlížeče (Playwright 1.62.0 s nainstalovaným Chromium):

```bash
python3 tests/test-site-ui.py
```

## Obsah k doplnění

Kontaktní e-mail zatím není uvedený. Klubový Instagram je propojený.
