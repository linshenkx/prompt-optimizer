#!/usr/bin/env node

'use strict';

const nodeVersion = (process.versions && process.versions.node) || 'unknown';
const major = Number(nodeVersion.split('.')[0]);

if (!Number.isInteger(major) || major < 24 || major >= 27) {
  process.stderr.write(
    `MCP startup failed (UNSUPPORTED_NODE_VERSION): detected Node.js v${nodeVersion}, requires Node.js >=24 <27.\n`
  );
  process.exitCode = 1;
} else {
  import('../dist/product/index.js').then(({ main }) => main()).catch(() => {
    process.stderr.write('MCP startup failed (INVALID_CONFIGURATION_OR_SOURCE).\n');
    process.exitCode = 1;
  });
}
