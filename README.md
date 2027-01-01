# WorkPay

🚀 **Открыть приложение:** https://artemu1453.github.io/WorkPay/

Mobile-first personal work-time and earnings tracker.

## Product rules

- Primary currency: Belarusian ruble (BYN), displayed as **Br**.
- Local-first storage in IndexedDB. No cloud account or sync is required.
- The Belarus production calendar is an orientation reference; personal date overrides always take precedence.
- Two manually maintained hourly rates: regular workdays and weekends/holidays.
- Every rate version has a mandatory effective date.
- Saved shifts retain their applied hourly rate and calculated earnings. New rates never rewrite history.
- Work shifts are entered manually. Overnight shifts and breaks are not supported.
- Each shift's earnings are rounded to two decimal places; period totals sum stored shift amounts.

## Production calendar references

- [Belarus production calendar 2026](https://fin.kartoteka.by/work-calendar-2026)
- [Belarus production calendar 2027](https://fin.kartoteka.by/work-calendar-2027)

Calendar data is bundled for 2026 and 2027. Other years currently show only the ordinary Saturday/Sunday rule and are clearly marked as not yet imported.

## Development

```bash
npm install
npm run dev
```

Build:

```bash
npm run build
```

The app is built with React, TypeScript, Vite, and browser IndexedDB. It includes a web app manifest and service worker for installation and offline app-shell access. On iPhone, open the deployed site in Safari, use Share, then Add to Home Screen.

## GitHub Pages deployment

The `main` branch is built and deployed automatically with GitHub Actions. Pull requests run the same production build as a validation step.

To enable the first deployment:

1. Open the repository settings on GitHub.
2. Go to **Pages**.
3. Set **Build and deployment → Source** to **GitHub Actions**.
4. Merge the deployment workflow into `main`. The workflow will publish the app from `dist/`.

The Vite configuration uses relative asset paths, so the app works from the repository's GitHub Pages project URL. After the first successful deployment, open the Pages URL in Safari on iPhone and use **Share → Add to Home Screen**.
