// Runs as the Vercel build step. Stamps the commit and build time into the site so every screen can show
// which version it is, and names the offline cache after the commit so each deploy replaces the last one.
import { readFileSync, writeFileSync } from 'node:fs';

const sha = (process.env.VERCEL_GIT_COMMIT_SHA || 'dev').slice(0, 7);
const time = new Date().toISOString();
writeFileSync(new URL('../public/version.js', import.meta.url),
  `export const VERSION = { sha: ${JSON.stringify(sha)}, time: ${JSON.stringify(time)} };\n`);

const swPath = new URL('../public/sw.js', import.meta.url);
writeFileSync(swPath, readFileSync(swPath, 'utf8').replace("'word-train-dev'", `'word-train-${sha}'`));
console.log(`Stamped version ${sha} at ${time}`);
