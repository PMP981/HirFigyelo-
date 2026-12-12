# HírRadar

Egyszerű, reszponzív híroldal HTML + CSS + JavaScript használatával.

## Indítás
1. Csomagold ki a ZIP-et.
2. Nyisd meg a mappát VS Code-ban.
3. Indítsd el az `index.html` fájlt Live Serverrel (ajánlott), vagy nyisd meg böngészőben.

## Indítás helyi szerverrel (ajánlott, legmegbízhatóbb)
```
node server.js
```
Majd nyisd meg: http://localhost:3000 – így a hírek szerveroldalon töltődnek le, külső proxy nélkül.

## Hírforrás
A hírek a Google Hírek RSS-kereséseiből érkeznek, a helyi szerveren (server.js), vagy tartalékként nyilvános CORS-proxykon (AllOrigins, corsproxy.io, CodeTabs) keresztül. A weboldal ezért internetkapcsolatot igényel. A külső RSS/proxy szolgáltatás elérhetősége és a képek megléte nem garantálható; ha egy cikkhez nincs kép, a kártya grafikus helyőrzőt mutat.

## Fájlok
- `index.html` – oldal felépítése
- `style.css` – megjelenés, reszponzív elrendezés, animációk
- `server.js` – opcionális helyi szerver az RSS letöltéséhez
- `app.js` – RSS betöltés, kategóriák, kártyák és frissítés

## Képek
A Google Hírek RSS-ben nincsenek képek, ezért az oldal elsősorban a hírportálok saját RSS-csatornáit használja (lista: `DIRECT` az `app.js`-ben), mert azokban van borítókép. A Google Hírek csak tartalékként szolgál, ha egy kategóriából kevés cikk jön össze. Új forrást a `DIRECT` listához adhatsz hozzá.

## Újdonságok (2.0)
- **Fontos hírek** a főoldalon: a program pontozza a cikkeket (hány forrás ír róla, mennyire friss, van-e képe, fontos téma-e), és a legjobb ötöt kiemeli.
- **Gyorsabb betöltés:** a legutóbbi hírek azonnal megjelennek a böngésző tárolójából, közben háttérben frissül; a források egyesével, folyamatosan jelennek meg; a szerver 5 percig gyorsítótárazza és tömöríti a csatornákat; 5 percenként automatikus frissítés.
- **Keresés**, **mentés későbbre** (♡), **világos/sötét téma**, "Továbbiak" gomb.
