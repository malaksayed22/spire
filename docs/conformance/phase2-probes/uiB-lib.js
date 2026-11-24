// UI-B probe helpers: UI-B's own servers (API 8812, web 8822) on top of lib.js.
process.env.APP_URL = process.env.APP_URL || 'http://localhost:8822';
process.env.API_URL = process.env.API_URL || 'http://localhost:8812';
const lib = require('./lib');
const path = require('path');
const navRoot = (page) => page.getByRole('navigation', { name: 'Main navigation' });
module.exports = {
  ...lib,
  navRoot,
  navClick: (page, label) => navRoot(page).getByRole('link', { name: label, exact: true }).click(),
  menuLabels: (page) => navRoot(page).getByRole('link').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label'))),
  SHOTS: path.join(__dirname, '..', 'phase2-shots'),
  /** Opens a route directly (deep link) as an already-logged-in persona, in a fresh page of the same context. */
  deepLink: async (page, route) => {
    await page.goto(lib.BASE + route, { waitUntil: 'domcontentloaded', timeout: 120000 });
  },
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
};
