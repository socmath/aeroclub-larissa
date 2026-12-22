import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../node_modules/@angular/cli/bin/ng.js', import.meta.url));
const args = process.argv.slice(2);
const singleLocale = args.some(
  (arg) =>
    arg === '-c' ||
    arg.startsWith('-c=') ||
    arg === '--configuration' ||
    arg.startsWith('--configuration='),
);
const englishPort = process.env.AEROCLUB_EN_DEV_PORT ?? '4201';
const env = { ...process.env, AEROCLUB_EN_DEV_PORT: englishPort };

function serve(options) {
  return spawn(process.execPath, [cli, 'serve', ...options], { env, stdio: 'inherit' });
}

// Each Angular dev server builds one locale. The public server proxies /en to
// the English server, keeping routes, assets and live reload on one origin.
const servers = singleLocale
  ? [serve(args)]
  : [
      serve(['--configuration=en', '--host=127.0.0.1', '--port=' + englishPort, '--prebundle=false']),
      serve(['--proxy-config=config/dev-proxy.mjs', ...args]),
    ];

let stopping = false;
function stop(exitCode) {
  if (stopping) return;
  stopping = true;
  process.exitCode = exitCode;
  for (const server of servers) {
    if (server.exitCode === null && server.signalCode === null) server.kill();
  }
}

for (const server of servers) {
  server.once('error', (error) => {
    console.error(error);
    stop(1);
  });
  server.once('exit', (code) => stop(code ?? 1));
}
process.on('SIGINT', () => stop(130));
process.on('SIGTERM', () => stop(143));
