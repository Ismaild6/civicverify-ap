# Deploying CivicVerify AP on Free Hosting

Because **CivicVerify AP** runs 100% in the browser (PDF.js + Tesseract.js OCR + optional Gemini BYOK), it requires **no paid backend server** and deploys to free static hosting in under a minute.

## Option 1: Vercel (Recommended)
1. Push this repository to GitHub.
2. Go to [vercel.com/new](https://vercel.com/new) and import the repository.
3. Vercel auto-detects `vercel.json` (`npm run build`, output `dist`). Click **Deploy**.
4. *(Optional)* Add `VITE_GEMINI_API_KEY` under **Project Settings → Environment Variables** if you want Vision AI enabled by default without entering a key in the UI.

## Option 2: Netlify
1. Push to GitHub and import into [app.netlify.com](https://app.netlify.com).
2. Build command: `npm run build`
3. Publish directory: `dist`

## Option 3: Local Preview
```bash
npm run build
npm run preview
```
