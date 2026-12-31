// Build the portable Windows x64 folder for ShopPOS.
// Run from the project root with: npm run package:win
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { packager } from '@electron/packager';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const releaseRoot = path.join(root, 'release');
const icon = path.join(root, 'build', 'icon.ico');
if (!fs.existsSync(path.join(root, 'dist', 'index.html'))) {
  console.error('dist/index.html is missing. Run "npm run build" first.');
  process.exit(1);
}
if (!fs.existsSync(icon)) {
  console.error('build/icon.ico is missing.');
  process.exit(1);
}

fs.mkdirSync(releaseRoot, { recursive: true });

const ignore = [
  /^\/src($|\/)/,
  /^\/tests($|\/)/,
  /^\/scripts($|\/)/,
  /^\/reference($|\/)/,
  /^\/frames($|\/)/,
  /^\/screenshots($|\/)/,
  /^\/release($|\/)/,
  /^\/\.venv($|\/)/,
  /^\/package-lock\.json$/,
  /^\/.*\.log$/,
  /^\/test-output\.log$/,
  /^\/dev-server\.log$/,
  /^\/dist\/.*\.map$/,
  /^\/node_modules\/\.cache($|\/)/
];

console.log('Packaging ShopPOS for Windows x64...');
const appPaths = await packager({
  dir: root,
  out: releaseRoot,
  name: 'ShopPOS',
  executableName: 'ShopPOS',
  platform: 'win32',
  arch: 'x64',
  icon,
  asar: true,
  prune: true,
  overwrite: true,
  appVersion: '1.0.0',
  buildVersion: '1.0.0',
  appCopyright: 'Copyright © 2026 SoftTech Services',
  win32metadata: {
    CompanyName: 'SoftTech Services',
    FileDescription: 'ShopPOS - Offline Shop Management & POS',
    ProductName: 'ShopPOS',
    InternalName: 'ShopPOS',
    OriginalFilename: 'ShopPOS.exe'
  },
  ignore,
  quiet: false
});
console.log('Packaged:', appPaths.join('\n'));
