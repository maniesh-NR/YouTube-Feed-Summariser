import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST_PATH = path.join(ROOT_DIR, 'userscript', 'manifest.json');

export function sha256Hex(content) {
  return crypto.createHash('sha256').update(content).digest('hex');
}

export function loadUserscriptManifest(rootDir = ROOT_DIR) {
  const manifestPath = path.join(rootDir, 'userscript', 'manifest.json');
  const raw = fs.readFileSync(manifestPath, 'utf8');
  const manifest = JSON.parse(raw);
  if (!manifest || !Array.isArray(manifest.modules) || manifest.modules.length === 0) {
    throw new Error('userscript/manifest.json must declare a non-empty modules array.');
  }
  if (typeof manifest.output !== 'string' || !manifest.output.trim()) {
    throw new Error('userscript/manifest.json must declare an output path.');
  }
  return manifest;
}

export function assembleUserscriptFromModules(rootDir = ROOT_DIR) {
  const manifest = loadUserscriptManifest(rootDir);
  const parts = manifest.modules.map((entry) => {
    const relPath = typeof entry === 'string' ? entry : entry.path;
    const absPath = path.join(rootDir, relPath);
    if (!fs.existsSync(absPath)) {
      throw new Error(`Missing userscript source module: ${relPath}`);
    }
    return fs.readFileSync(absPath, 'utf8');
  });
  return {
    manifest,
    outputPath: path.join(rootDir, manifest.output),
    content: parts.join('\n'),
    moduleCount: parts.length
  };
}

export function verifyUserscriptSync(rootDir = ROOT_DIR) {
  const { manifest, outputPath, content, moduleCount } = assembleUserscriptFromModules(rootDir);
  if (!fs.existsSync(outputPath)) {
    return {
      ok: false,
      moduleCount,
      output: manifest.output,
      reason: `Built output missing: ${manifest.output}`
    };
  }
  const existing = fs.readFileSync(outputPath, 'utf8');
  const expectedSha = sha256Hex(content);
  const actualSha = sha256Hex(existing);
  const headerMatch = content.match(/^\/\/\s*@version\s+([^\s]+)/m);
  const headerVersion = headerMatch ? headerMatch[1].trim() : null;
  if (manifest.version && headerVersion && headerVersion !== manifest.version) {
    return {
      ok: false,
      moduleCount,
      output: manifest.output,
      reason: `Version mismatch: manifest=${manifest.version}, header=${headerVersion}`
    };
  }
  return {
    ok: expectedSha === actualSha,
    moduleCount,
    output: manifest.output,
    expectedSha256: expectedSha,
    actualSha256: actualSha,
    reason: expectedSha === actualSha ? null : 'Built userscript differs from userscript/src modules. Run npm run build:userscript.'
  };
}

const isDirectCli = (() => {
  if (!process.argv[1]) return false;
  const argvPath = path.resolve(process.argv[1]);
  const modPath = path.resolve(fileURLToPath(import.meta.url));
  return process.platform === 'win32'
    ? argvPath.toLowerCase() === modPath.toLowerCase()
    : argvPath === modPath;
})();

if (isDirectCli) {
  const checkOnly = process.argv.includes('--check');
  if (checkOnly) {
    const res = verifyUserscriptSync(ROOT_DIR);
    console.log(JSON.stringify(res, null, 2));
    if (!res.ok) process.exit(1);
  } else {
    const { manifest, outputPath, content, moduleCount } = assembleUserscriptFromModules(ROOT_DIR);
    fs.writeFileSync(outputPath, content, 'utf8');
    const digest = sha256Hex(content);
    console.log(JSON.stringify({
      ok: true,
      output: manifest.output,
      moduleCount,
      bytes: Buffer.byteLength(content, 'utf8'),
      sha256: digest
    }, null, 2));
  }
}
