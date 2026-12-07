import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  buildRoofBenchmarkReport,
  parseRoofBenchmarkInput,
  RoofBenchmarkInputError,
} from '../src/lib/roof-benchmark';

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 1 && ['--help', '-h'].includes(args[0])) {
    console.log(
      'Usage: npm run roofs:benchmark -- <records.json|records.csv> [--output report.json]',
    );
    console.log(
      'Use opaque property IDs, verified reference areas, and disjoint calibration/validation properties.',
    );
    return;
  }
  if (
    ![1, 3].includes(args.length) ||
    args[0].startsWith('-') ||
    (args.length === 3 && args[1] !== '--output')
  )
    throw new RoofBenchmarkInputError(
      'Expected an input JSON/CSV file and optional --output path.',
    );
  const extension = path.extname(args[0]).toLowerCase();
  if (!['.json', '.csv'].includes(extension))
    throw new RoofBenchmarkInputError('Input file must use .json or .csv.');
  const info = await stat(args[0]);
  if (!info.isFile() || info.size > 10 * 1024 * 1024)
    throw new RoofBenchmarkInputError('Input must be a regular file no larger than 10 MiB.');
  const rows = parseRoofBenchmarkInput(
    await readFile(args[0], 'utf8'),
    extension === '.csv' ? 'csv' : 'json',
  );
  const output = JSON.stringify(buildRoofBenchmarkReport(rows), null, 2) + '\n';
  if (args.length === 3) {
    if (path.resolve(args[0]) === path.resolve(args[2]))
      throw new RoofBenchmarkInputError('Output must not overwrite the input records.');
    await mkdir(path.dirname(path.resolve(args[2])), { recursive: true, mode: 0o700 });
    await writeFile(args[2], output, { mode: 0o600, flag: 'wx' });
    console.log('Benchmark report written. Existing output files are never overwritten.');
  } else process.stdout.write(output);
}

main().catch((error: unknown) => {
  console.error(
    error instanceof RoofBenchmarkInputError
      ? error.message
      : 'Unable to read benchmark input or write the report. Check paths and permissions.',
  );
  process.exitCode = 1;
});
