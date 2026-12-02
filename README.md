# MOAMEDIA website

GitHub Pages site for the MOAMEDIA company introduction and product information. The public company pages currently feature Hovercat.

## Page map

| Language | Company page | Privacy policy |
| --- | --- | --- |
| 한국어 | `/` | `/clearclip/privacy/` |
| English | `/en/` | `/clearclip/privacy/en/` |
| 日本語 | `/ja/` | `/clearclip/privacy/ja/` |
| Español | `/es/` | `/clearclip/privacy/es/` |

The company pages use the browser's preferred language when it is Korean, English, Japanese, or Spanish. Visitors can switch languages from the page menu; their manual choice is remembered in the browser.

## Product presentation

- The company pages introduce Hovercat in four languages.
- Hovercat is described as an upcoming mobile translation service: text in a messaging input can be translated into a user-selected language; when the input is empty, copied text can be translated into the device language and shown separately.
- This is a product concept under preparation. Do not present these features as released or verified app behavior.
- ClearClip product promotion has been removed from company pages. The existing ClearClip pages and policy URLs remain directly available so existing app-store and privacy-policy links continue to work.

## Updating pages

- Edit `index.html`, `en/index.html`, `ja/index.html`, and `es/index.html` for company-page content.
- Keep the four privacy policies aligned with the released app, ad SDK behavior, and Play Console Data safety declaration.
- Shared images and styling live in `assets/`. `assets/language.js` handles browser-language routing and remembers a visitor's manual language choice.
- Public contact: `imoamedia@gmail.com`.

## GitHub Pages

Publish from the `main` branch and `/(root)` folder. The default GitHub Pages address is `https://wiseappl.github.io/moamedia/`. A custom domain, if configured in Settings → Pages, points to the same multilingual site.
