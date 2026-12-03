const fs = require('node:fs');
const path = require('node:path');
const { releaseChannel } = require('./release-channel.js');

function syncVersions(cwd = path.resolve(__dirname, '..')) {
  const read = file => JSON.parse(fs.readFileSync(path.join(cwd, file), 'utf8'));
  const policy = releaseChannel(read('package.json').version);
  const desktopPath = 'packages/desktop/package.json';
  const extensionPath = 'packages/extension/public/manifest.json';
  const mcpPath = 'packages/mcp-server/package.json';
  // Read and validate all target files before changing any file.
  const desktop = read(desktopPath);
  const extension = read(extensionPath);
  const hasMcp = fs.existsSync(path.join(cwd, mcpPath));
  const mcp = hasMcp ? read(mcpPath) : null;
  desktop.version = policy.version;
  extension.version = policy.extensionVersion;
  if (policy.isPrerelease) extension.version_name = policy.version;
  else delete extension.version_name;
  const targets = [[desktopPath, desktop], [extensionPath, extension]];
  if (mcp) {
    mcp.version = policy.version;
    targets.push([mcpPath, mcp]);
  }
  for (const [file, data] of targets) {
    const content = JSON.stringify(data, null, 2) + '\n';
    if (fs.readFileSync(path.join(cwd, file), 'utf8') !== content) {
      fs.writeFileSync(path.join(cwd, file), content);
    }
  }
  return policy;
}

if (require.main === module) {
  try { console.log(`Versions synchronized: ${syncVersions().version}`); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { syncVersions };
