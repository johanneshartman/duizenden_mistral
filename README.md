# duizenden_mistral

Het dobbelspel **Duizenden** (5000en / Tienduizenden, internationaal bekend als Farkle of 10.000) als webapp met echte 3D-dobbelstenen.

## Features

- **Beide varianten:** 5000en (doel 5.000) en Tienduizenden (doel 10.000)
- **2 t/m 6 spelers**; elke speler is een mens of de computer (met simpele strategie)
- **3D-dobbelstenen** met rolanimaties en shadows; scorende stenen zijn met de muis selecteerbaar (Three.js, gevendord — geen internet nodig)
- Automatische markering van scorende stenen, apart leggen, doorrollen, noteren en volle bak
- Laatste ronde bij het halen van het doel, playoff bij gelijkspel
- Ingebouwde spelregels en puntentelling

## Lokaal spelen

De app is een statische site zonder build-stap. ES modules vragen wel een HTTP-server:

```bash
python3 -m http.server 8000
# of: npx serve .
```

Open daarna `http://localhost:8000`. De app kan ook worden gehost op GitHub Pages.

## Spelregels (zoals geïmplementeerd)

- Gooi met 6 dobbelstenen; leg scorende stenen apart en rol verder met de rest.
- **Noteren mag pas vanaf 350 beurtpunten.**
- Geen scorende steen in een worp = afgedobbeld, alle beurtpunten vervallen.
- Alle stenen gescoord = volle bak, alle 6 opnieuw gooien.
- Punten: losse 1 = 100, losse 5 = 50, drietal = ogen × 100 (drie enen = 1.000), viertal = 2×, vijf-tal = 4×, zes-tal = 8× het drietal, straat = 1.500, drie paren = 1.500.
- Iemand haalt het doel → andere spelers krijgen één laatste beurt; hoogste score wint. Bij gelijkspel: playoff tussen de koplopers.

Huisregels verschillen per groep; pas de telling aan in `js/game.js` als jouw groep anders speelt.

## Tests

```bash
npm test
```

Dekt de puntentelling, beurtverloop, afdobben, volle bak, laatste ronde, playoff en de 3D-oriëntatie van de dobbelstenen.

## Structuur

```
index.html          # setup-, spel- en modalschermen
css/style.css       # styling
js/game.js          # pure spellogica (Game, analyzeRoll)
js/ai.js            # computer-tegenstanders
js/dice3d.js        # Three.js-tafel, dobbelstenen en animaties
js/textures.js      # dobbelsteen-texturen via canvas
js/main.js          # UI-koppeling
js/vendor/          # Three.js r170 (MIT-licentie)
test/               # Node-testsuite
```
