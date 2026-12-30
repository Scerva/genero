# Genero

Photograph the ingredients on a skincare box and get the cheaper product with the closest formula.

It is a static site with no server, build step or API key, so it runs on GitHub Pages. Photos are read in the browser and never uploaded.

## Turn on GitHub Pages

In this repository, open **Settings > Pages**, choose **Deploy from a branch**, then `main` and `/ (root)`, and save.

## How it works

1. `js/image.js` finds the small print in the photo, straightens it and evens out the light.
2. `js/ocr.js` reads the text with [Tesseract.js](https://github.com/naptha/tesseract.js), stored in `vendor/`.
3. `js/parse.js` cuts out the ingredient list and corrects misread names against `data/inci.json`.
4. `js/match.js` names the product if it knows it, then scores every budget product.

The score is 65% "how much of your formula does this product cover" and 35% "how much of this product is in yours". Ingredients early in the list count more, key active ingredients count most, and water, preservatives and thickeners count little. Related ingredients (two different peptides, two forms of vitamin E) earn partial credit.

## Add a product

Add two lines to `tools/products.txt` (details, then ingredients in label order) and run `npm run data`. Products marked `budget` can be suggested. Products marked `premium` are only used to name what was photographed.

## Run and test

```
npm start   # http://localhost:8000
npm test
```

## Sources

Ingredient lists come from brand and store pages, SkinSort, and label photos. Each product's source is in `data/products.json`. Most ingredient names come from [behoss/skincare-ingredients](https://github.com/behoss/skincare-ingredients) (MIT, Copyright (c) 2026 Bez). Licenses for Tesseract.js and the Archivo font are in `vendor/`.
