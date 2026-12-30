/**
 * Prints the version of a build: 0.1, 0.2, 0.3 … 0.10, 0.11.
 * The number behind the dot grows with every run of the "Windows app" workflow.
 *
 * For a new main version such as 1.0, change version.json: raise "major" and set
 * "firstRun" to the number of the next workflow run. 0.x starts with 1, all others with 0.
 */
import { readFileSync } from 'node:fs';

export function version({ major, firstRun }, run) {
  if (!Number.isInteger(run) || run < firstRun) throw new Error(`Run ${run} is older than version ${major} (first run ${firstRun})`);
  return `${major}.${run - firstRun + (major === 0 ? 1 : 0)}`;
}

if (import.meta.filename === process.argv[1]) {
  const config = JSON.parse(readFileSync(new URL('../version.json', import.meta.url), 'utf8'));
  console.log(version(config, Number(process.argv[2])));
}
