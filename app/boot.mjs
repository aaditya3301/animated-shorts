// Entry point for `npm start`. Applies settings that platform modules read at import time
// (dry-run posting), then starts the server.
import {loadConfig} from '../scripts/config.mjs';

const cfg = loadConfig();
if (cfg.publishing?.dryRun || process.argv.includes('--dry-run')) process.env.SHORTS_DRY_RUN = '1';
await import('./server.mjs');
