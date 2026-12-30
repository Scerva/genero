# Genero

Send a photo of the ingredients on a skincare box and find the closest formula at a lower cost.

It is a static site with no server, build step or API key, so it runs on GitHub Pages. Photos are read in the browser and never uploaded.

## Turn on GitHub Pages

In this repository, open **Settings > Pages**, choose **Deploy from a branch**, then `main` and `/ (root)`, and save.

## How it works

1. `js/image.js` finds the small print in the photo, straightens it and evens out the light.
2. `js/ocr.js` reads the text with [Tesseract.js](https://github.com/naptha/tesseract.js), stored in `vendor/`.
3. `js/parse.js` cuts out the ingredient list and corrects misread names against `data/inci.json`.
4. `js/match.js` names the product if it knows it, then scores every product that is not from a premium brand.

The score is 65% "how much of your formula does this product cover" and 35% "how much of this product is in yours". Ingredients early in the list count more, key active ingredients count most, and water, preservatives and thickeners count little. Related ingredients (two different peptides, two forms of vitamin E) earn partial credit.

## Add a product

Add two lines to `tools/products.txt` (details, then ingredients in label order) and run `npm run data`. Some hand-kept entries were collected from shop and brand pages, and many of those sites ban automated collection in their terms, so a site may ask for its entries to be removed. Products marked `budget` can be suggested. Products marked `premium` are only used to name what was photographed.

## Refresh the Open Beauty Facts products

```
curl -o /tmp/obf.csv.gz https://openfoodfacts-ds.s3.eu-west-3.amazonaws.com/en.openbeautyfacts.org.products.csv.gz
node tools/import-obf.mjs /tmp/obf.csv.gz   # about a minute, writes data/obf.json
```

The importer keeps an entry only if it has a brand, a recognisable product type and at least 8 ingredients, 80% of which it can read. It drops near-identical formulas from the same brand. The lists at the top of `tools/import-obf.mjs` say which brands count as cheaper or premium. Brands on neither list can still be suggested, and the page says their price level is unchecked. These entries have no price.

## Refresh the FDA labels

```
node tools/fetch-fda.mjs /tmp/fda.json
node tools/import-fda.mjs /tmp/fda.json   # writes data/fda.json; run it after import-obf.mjs
```

These are US over-the-counter products: sunscreens, acne and eczema care. Lists sorted from A to Z are dropped, because their order says nothing about amounts.

## Alcohol-free and fragrance-free

`AVOID` in `js/match.js` holds the rules. Alcohol-free rules out drying alcohols (alcohol denat., ethanol, isopropyl alcohol) but not fatty alcohols such as cetyl alcohol. Fragrance-free rules out parfum, named scent components and essential oils. A product passes only if its whole list could be read.

## Run and test

```
npm start   # http://localhost:8000
npm test
```

## Sources

`data/obf.json` is derived from [Open Beauty Facts](https://world.openbeautyfacts.org) and is available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/).

`data/fda.json` is derived from [openFDA](https://open.fda.gov) and is in the public domain (CC0). The few hand-kept lists come from label photos and brand pages; each product's source is in `data/products.json`. Most ingredient names come from [behoss/skincare-ingredients](https://github.com/behoss/skincare-ingredients) (MIT, Copyright (c) 2026 Bez). Licenses for Tesseract.js and the Jost font are in `vendor/`.
