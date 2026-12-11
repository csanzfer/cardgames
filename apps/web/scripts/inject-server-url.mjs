import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const serverUrl = process.env.CARDGAMES_SERVER_URL?.trim();
if (!serverUrl) {
  process.exit(0);
}

let parsed;
try {
  parsed = new URL(serverUrl);
} catch {
  console.error(`[inject-server-url] CARDGAMES_SERVER_URL inválida: "${serverUrl}"`);
  process.exit(1);
}

if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
  console.error(
    `[inject-server-url] CARDGAMES_SERVER_URL debe usar http:// o https:// (recibido: "${parsed.protocol}")`,
  );
  process.exit(1);
}

const indexPath = resolve(import.meta.dirname, '../dist/web/browser/index.html');
if (!existsSync(indexPath)) {
  console.error(`[inject-server-url] No se encontró ${indexPath}`);
  process.exit(1);
}

const normalizedUrl = serverUrl.replace(/\/+$/, '');
const html = readFileSync(indexPath, 'utf8');
const updated = html.replace(
  /<meta\s+name="cardgames-server-url"\s+content="[^"]*"\s*\/?>/,
  `<meta name="cardgames-server-url" content="${normalizedUrl}" />`,
);

writeFileSync(indexPath, updated, 'utf8');
console.log(`[inject-server-url] Inyectado CARDGAMES_SERVER_URL=${normalizedUrl}`);
