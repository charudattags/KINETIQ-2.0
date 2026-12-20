import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const srcDir = path.join(root, 'src');

function walk(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx|css|html)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const files = [...walk(srcDir), path.join(root, 'index.html')].filter((f) => fs.existsSync(f));

const hardCopyBans = [
  /\bheals\b/i,
  /\btreats\b/i,
  /\bcures\b/i,
  /\bseamless(ly)?\b/i,
  /\bfuture-ready\b/i,
  /\bbest-in-class\b/i,
  /\btransformative\b/i,
  /\bcutting-edge\b/i,
  /\byour trusted partner\b/i,
  /\bunlock\b/i,
];

// Engine directories that must have zero DOM dependency (except HTMLVideoElement passed into poseEngine)
const headlessDirs = [
  path.join(srcDir, 'core') + path.sep,
  path.join(srcDir, 'exercises') + path.sep,
  path.join(srcDir, 'feedback') + path.sep,
];

const domViolations = [
  { re: /\bdocument\./, label: 'document.*' },
  { re: /\bwindow\./, label: 'window.*' },
  { re: /\bHTMLCanvasElement\b/, label: 'HTMLCanvasElement' },
  { re: /\brequestAnimationFrame\b/, label: 'requestAnimationFrame (use scheduler/callback or keep in session/UI)' },
  { re: /\blocalStorage\b/, label: 'localStorage' },
];

const errors = [];
const warnings = [];

for (const file of files) {
  const rel = path.relative(root, file);
  const content = fs.readFileSync(file, 'utf8');
  const lines = content.split(/\r?\n/);

  lines.forEach((line, idx) => {
    const lineNo = idx + 1;

    // 1. Copy & medical claim checks
    if (!rel.endsWith('.css')) {
      for (const re of hardCopyBans) {
        if (re.test(line)) {
          errors.push(`${rel}:${lineNo} banned copy/medical term (${re.source}): ${line.trim()}`);
        }
      }
    }

    // 2. SDK boundary: app/screens/ui may ONLY import from sdk/index.ts, never internals
    const isAppLayer =
      rel.startsWith(`src${path.sep}app${path.sep}`) ||
      rel.startsWith(`src${path.sep}screens${path.sep}`) ||
      rel.startsWith(`src${path.sep}ui${path.sep}`);
    if (isAppLayer && /from\s+['"](?:\.\.\/)+(?:core|exercises|feedback|data|sdk\/.+|physio|replay|simulator|storage|pose|filters|recorder|live|renderer)['"]/.test(line)) {
      errors.push(`${rel}:${lineNo} SDK boundary violation (import only from sdk): ${line.trim()}`);
    }

    // 3. Headless engine DOM-free check (allow camera.ts for navigator.mediaDevices, poseEngine.ts for HTMLVideoElement type, voice.ts for guarded speechSynthesis)
    const isHeadless = headlessDirs.some((d) => file.startsWith(d));
    if (isHeadless) {
      const allowRaf = rel.endsWith(`core${path.sep}poseLoop.ts`);
      for (const { re, label } of domViolations) {
        if (allowRaf && label.startsWith('requestAnimationFrame')) continue;
        if (re.test(line)) {
          errors.push(`${rel}:${lineNo} DOM dependency in headless engine (${label}): ${line.trim()}`);
        }
      }
    }

    // 4. UI-phase style/font warnings (non-blocking until UI overhaul unless --strict-ui)
    if (rel.endsWith('.css') && /(backdrop-filter|transition:\s*all)/.test(line)) {
      warnings.push(`${rel}:${lineNo} UI rule pending visual phase: ${line.trim()}`);
    }
  });
}

if (warnings.length) {
  console.log(`[slop-grep] ${warnings.length} CSS/UI-phase items deferred (run with UI audit later).`);
}

if (errors.length) {
  console.error(`[slop-grep] FAILED with ${errors.length} violation(s):`);
  for (const err of errors) console.error(`  - ${err}`);
  process.exit(1);
}

console.log(`[slop-grep] PASSED (${files.length} files scanned, 0 errors).`);
