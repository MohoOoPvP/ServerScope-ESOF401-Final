'use strict';

// "Build" stage for the pipeline. Plain Node.js has no compile step, so the build
// checks the syntax of every source file and makes sure the app modules load.

const { readdirSync } = require('node:fs');
const { join } = require('node:path');
const { spawnSync } = require('node:child_process');

const srcDir = join(__dirname, '..', 'src');
const files = readdirSync(srcDir).filter((f) => f.endsWith('.js'));

for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', join(srcDir, file)], { stdio: 'inherit' });
  if (result.status !== 0) {
    console.error(`Build failed: syntax error in src/${file}`);
    process.exit(1);
  }
}

require('../src/app'); // loads app, store, metrics and logger without starting the server
console.log(`Build OK: ${files.length} source files checked.`);
