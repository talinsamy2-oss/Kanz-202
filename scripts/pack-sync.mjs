import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const outputPath = resolve('build', 'Kanz-194f8-source.zip');

mkdirSync('build', { recursive: true });
execFileSync(
  'git',
  ['archive', '--format=zip', '--prefix=Kanz-194f8/', `--output=${outputPath}`, 'HEAD'],
  { stdio: 'inherit' }
);

console.log(`Created ${outputPath} from committed Git files at HEAD.`);