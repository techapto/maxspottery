# Pottery class calendar

A searchable calendar of classes at Max's Pottery. It runs on GitHub Pages with no server and no API keys.

## Put it online

1. Create a new **public** GitHub repository with a `main` branch.
2. Open **Settings > Pages** and set **Source** to **GitHub Actions**.
3. Add all these files, including the hidden `.github` folder.
4. Open the **Actions** tab and wait for "Update classes and publish site" to finish. The address appears on the run.

If you added the files before step 2, open the workflow in **Actions** and choose **Run workflow**.

## How it stays up to date

GitHub reads the public booking page every 3 hours between 6.17am and 9.17pm UTC, then republishes the site. To check straight away, use **Run workflow**. To change the times, edit the `cron` line in `.github/workflows/site.yml`.

- If a check fails, the last good version stays online and GitHub normally emails you.
- GitHub can pause scheduled runs in a public repository after 60 days without activity. The **Actions** tab has a button to turn them back on.
- The updater relies on how Acuity's page works today. If Acuity changes it, `scripts/update.mjs` will need fixing.

## Change things

| To change | Edit |
| --- | --- |
| A class description, ages, level or tags | `data/notes.json` |
| Colours and fonts | the top of `style.css` |
| Words the search understands | `search.js` |
| Filters and example searches | the top of `app.js` |

New classes show up by themselves, using the start of the studio's own description and guessed tags. Add an entry to `data/notes.json`, keyed by the class ID, to improve one.

## Run it on your computer

```
npm install
npm start      # opens a local copy
npm test       # checks the search
npx playwright install chromium && npm run update   # reads the booking page now
```

Class names, prices and dates belong to Max's Pottery. If this isn't your studio, ask them before sharing the site.
