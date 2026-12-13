const fs = require('node:fs');
const path = require('node:path');

const packageJson = require('../package.json');
const runtimeScripts = [
  'start:prod',
  'start:staging',
  'staging:migrate',
  'staging:preflight',
  'staging:initialize-auth',
  'staging:initialize-fixtures',
  'worker',
];

const failures = [];

for (const scriptName of runtimeScripts) {
  const command = packageJson.scripts[scriptName];
  const match = typeof command === 'string'
    ? command.match(/(?:^|&&\s*)node\s+(dist\/\S+\.js)(?:\s|$)/)
    : null;

  if (!match) {
    failures.push(`${scriptName}: expected a node dist/*.js runtime command`);
    continue;
  }

  const artifactPath = path.resolve(__dirname, '..', match[1]);
  if (!fs.existsSync(artifactPath) || !fs.statSync(artifactPath).isFile()) {
    failures.push(`${scriptName}: missing ${match[1]}`);
  }
}

if (failures.length > 0) {
  console.error('Build artifact verification failed:');
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.info(`Verified runtime artifacts for ${runtimeScripts.length} package scripts.`);
}
