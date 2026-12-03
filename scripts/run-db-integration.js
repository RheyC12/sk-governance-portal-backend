import { spawnSync } from 'node:child_process';

const result = spawnSync(process.execPath, ['--test', 'src/database.integration.test.js'], {
  stdio: 'inherit',
  env: { ...process.env, RUN_DB_INTEGRATION: '1', NODE_ENV: 'test' },
});

if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
