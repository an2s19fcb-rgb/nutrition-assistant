# Nutrition Assistant

Mobile-first clinical nutrition assessment app (English / Arabic), based on the Abbott "Calculation of Caloric / Protein Requirements" sheet.

- Plain HTML/CSS/JS progressive web app, works offline once opened.
- Patient records are stored only on the device, encrypted in IndexedDB. Nothing is sent to a server.
- Tests: `node tests/calc.test.js ./calc.js`, `node tests/smart.test.js .`, `node tests/modules.test.js .`; browser tests in `tests/e2e.js` (Playwright).
