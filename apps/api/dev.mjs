import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const compiler = spawn(
  process.execPath,
  [
    require.resolve('typescript/bin/tsc'),
    '--watch',
    '--preserveWatchOutput',
    '-p',
    'tsconfig.json',
  ],
  { stdio: ['inherit', 'pipe', 'inherit'] },
);
let server;
compiler.stdout.on('data', (chunk) => {
  process.stdout.write(chunk);
  if (
    String(chunk).includes('Found 0 errors. Watching for file changes.') &&
    !server
  ) {
    server = spawn(process.execPath, ['--watch', 'dist/main.js'], {
      stdio: 'inherit',
    });
  }
});
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () => {
    compiler.kill();
    server?.kill();
  });
compiler.on('exit', (code) => {
  server?.kill();
  process.exitCode = code || 0;
});
