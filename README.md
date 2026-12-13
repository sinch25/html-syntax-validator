# HTML Syntax Validator & Parse Tree Generator

A React application for exploring HTML syntax validation, an expandable parse tree, a traditional derivation tree, and a token/PDA simulation. Parsing runs in the browser.

## Run locally

```sh
npm install
npm run dev
```

Build production files with `npm run build`, and preview them locally with `npm run preview`.

## Supported grammar

- Opening and closing tags are case-insensitive and must be explicitly nested.
- Common element names and multiple top-level fragment nodes are accepted.
- Standard void elements (`area`, `base`, `br`, `col`, `embed`, `hr`, `img`, `input`, `link`, `meta`, `param`, `source`, `track`, `wbr`) close at their opening tag. A slash is optional.
- Attributes may be boolean or have quoted/unquoted values. Duplicate attributes and malformed names/values are rejected.
- Text, HTML comments, and one `<!doctype html>` declaration are supported.
- Browser tag inference, script/style raw-text parsing, and HTML conformance rules unrelated to syntax are outside this educational grammar.

The parser reports the first syntax error with its source position and suggestion. Trees are generated only for valid input. The token/PDA visualization consumes the same tokenizer and validation result.

## Deploy on Vercel

This is a static Vite site. The included `vercel.json` sets the production build command and output directory.

1. Push the project to a GitHub repository.
2. Sign in to [Vercel](https://vercel.com/) and import that repository.
3. Keep the detected Vite settings and select **Deploy**. Vercel runs `npm run build` automatically.
4. Open the generated `*.vercel.app` URL. Later pushes to the connected branch trigger redeployments.

The dashboard method requires GitHub and Vercel accounts. No backend, database, environment variables, or API keys are required.
