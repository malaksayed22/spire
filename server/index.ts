/** Spire server entry point. `npm run server` or `npx tsx server/index.ts`. */
import { createSpireApp } from './app';
import { loadConfig } from './config';

const config = loadConfig();
const app = createSpireApp(config);

app
  .listen(config.port)
  .then((port) => {
    process.stdout.write(
      `[spire] listening on http://localhost:${port} (adapter: ${app.context.adapter.name}, db: ${config.dbPath})\n`,
    );
    if (config.staticDir) process.stdout.write(`[spire] serving static files from ${config.staticDir}\n`);
  })
  .catch((error: unknown) => {
    process.stderr.write(`[spire] failed to start: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  });

const shutdown = (): void => {
  void app.close().then(() => process.exit(0));
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
