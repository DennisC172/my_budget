# My Budget

A personal budgeting app for an iPhone and a Windows computer. It compares a planned budget with real spending, keeps purchases for each credit card, follows bank balances, and predicts what the rest of the year will cost.

This repository holds the **GitHub version**, the part that runs on the iPhone. It opens from the Home Screen and works without internet. No budget entries are stored here.

## What it does

| Page | What it shows |
| --- | --- |
| Overview | Money available in the bank, savings for the year, the next payments and spending by category |
| Budget | Ideal and actual amounts by category, for a month, half a month or the whole year |
| Payments due | A checklist of bills, paid in full or in part |
| Banks | Money in and out of each account, and a check of each month against the real bank balance |
| Credit cards | Purchases on each card, with search and filters, and what is left to pay |
| Loans and interest | Loans, and accounts that earn interest, until they end |
| Predictions | What each cost is expected to be in the coming months |
| Savings | Predicted savings, a savings goal with what to save each month to reach it, and a place to try other amounts without changing the budget |
| Income and taxes | Income, extra money, tax withheld and the amount left to pay in April |
| Healthcare | Money planned for healthcare and money spent |

It also:

- Imports card and bank statements from CSV and PDF files, and shows the lines for a check before anything is saved.
- Makes month and year reports that can be shared or saved as a PDF, and compares a year with the one before, by month and by category. Both are in **Settings > Reports**.
- Keeps a separate file for each budget year, which can start in any month. A new year begins with the balances of the one before.
- Lets you change categories, cards and accounts, undo recent changes, and choose light or dark colors in Settings.

## How it works

The app has three parts that share one folder in the owner's Google Drive.

| Part | Where it runs | In this repository |
| --- | --- | --- |
| Computer app | Windows, in the browser, with a small Python program | No |
| GitHub version | iPhone, served by GitHub Pages | Yes |
| Google Script version | iPhone, served by Google Apps Script | No |

1. The GitHub version keeps the whole budget on the iPhone. A change is saved there first, so it shows at once.
2. When the app is open and has internet, it sends the change to a small Google Apps Script program in the owner's own Google account. That program saves it in Google Drive.
3. Each device writes only its own file. If the same entry was changed in two places, the app asks which one to keep.

## Privacy

- The files here are only the app. Entries stay on the owner's devices and in the owner's Google Drive.
- The app connects only to its own GitHub page and to Google Apps Script, and the page blocks every other connection. It has no ads and no tracking.
- Statements are read on the device and the files are not sent anywhere. Only the lines you choose to save become part of the budget.
- Reports are made on the device too. A PDF leaves it only when you share it.
- The budget opens only with a private web address and key, which are not in this repository. Without them, the page shows only its setup screen.

## Files

| File | What it is |
| --- | --- |
| `index.html` | The whole app in one page |
| `sw.js` | Keeps the app on the iPhone so that it opens without internet |
| `pdftext.js` | Reads PDF statements |
| `manifest.webmanifest` | The name, colors and icon for the Home Screen |
| `icon.png` | The app icon |
| `licenses.txt` | Licenses of the fonts and the PDF reader |

> **Upload only these six files and this README.** Never add the `Data` folder, spreadsheets, bank statements, the web address or the key. Everything in a public repository can be seen by anyone, and older versions of a file stay in its history.

## Set it up on an iPhone

The page does not work by itself. It needs the computer app, opened at least once, and the Apps Script program running in the same Google account. Neither is in this repository.

1. In this repository, open **Settings > Pages**. Choose **Deploy from a branch**, then **main** and **/ (root)**, and save. After a few minutes the same page shows the app's address.
2. Open that address in Safari on the iPhone. Tap **Share > Add to Home Screen**, leave **Open as Web App** on, and tap **Add**.
3. Open the app from its new icon, with internet on. Paste the web address and key of the Apps Script program, and tap **Connect**.

## Update it

1. Click **Add file > Upload files**, drag in the six new files, and commit. They replace the old ones because the names are the same.
2. Wait up to 10 minutes. Open the app with internet on, close it, and open it again.
3. Check the version under **Settings > This iPhone**.

The entries, the connection and the Home Screen icon stay as they are.

## Built with

Plain HTML, CSS and JavaScript, with no framework. The app includes [PDF.js](https://github.com/mozilla/pdf.js) (Apache License 2.0) and the fonts [Inter](https://github.com/rsms/inter) and [Space Grotesk](https://github.com/floriankarsten/space-grotesk) (SIL Open Font License 1.1). Their licenses are in [`licenses.txt`](licenses.txt).
