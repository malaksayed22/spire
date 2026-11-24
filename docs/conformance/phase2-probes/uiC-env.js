// Shared setup for the UI-C probes: points lib.js at UI-C's own servers (API 8813, web 8823).
process.env.APP_URL = process.env.APP_URL || 'http://localhost:8823';
process.env.API_URL = process.env.API_URL || 'http://localhost:8813';
process.env.PLAYWRIGHT_PATH = process.env.PLAYWRIGHT_PATH || require('path').resolve(__dirname, '../../..');
module.exports = require('./lib');
