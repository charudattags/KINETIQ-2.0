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

const files = [...walk(srcDir), path.join(root, 'index.html'), path.join(root, 'examples', 'embed.html')].filter(
  (f) => fs.existsSync(f),
);

const tokensFile = path.join(srcDir, 'styles', 'tokens.css');
const literalColorRe = /#[0-9a-fA-F]{3,8}\b|rgba?\(\s*\d|hsla?\(\s*\d/;

const hardCopyBans = [
  /\bheals\b/i,
  /\btreats\b/i,
  /\bcures\b/i,
  /\bseamless(ly)?\b/i,
  /\bfuture-ready\b/i,
  /\bbest-in-class\b/i,
  /\btransformative\b/i,
  /\byour trusted partner\b/i,
  /\bunlock\b/i,
];

const hardStyleBans = [
  { re: /backdrop-filter/i, label: 'backdrop-filter' },
  { re: /transition:\s*all\b/i, label: 'transition: all' },
  { re: /bg-gradient|linear-gradient|radial-gradient|background-clip:\s*text/i, label: 'gradient/gradient-text' },
  { re: /from-purple|purple|violet|indigo/i, label: 'banned purple/violet/indigo' },
  { re: /Space Grotesk|Orbitron|Plus Jakarta Sans|\bSyne\b|\bInter\b|\bRoboto\b|system-ui/i, label: 'banned font family' },
];

const headlessDirs = [
  path.join(srcDir, 'core') + path.sep,
  path.join(srcDir, 'exercises') + path.sep,
  path.join(srcDir, 'feedback') + path.sep,
];

const domViolations = [
  { re: /\bdocument\./, label: 'document.*' },
  { re: /\bwindow\./, label: 'window.*' },
  { re: /\bHTMLCanvasElement\b/, label: 'HTMLCanvasElement' },
  { re: /\brequestAnimationFrame\b/, label: 'requestAnimationFrame' },
  { re: /\blocalStorage\b/, label: 'localStorage' },
];

const errors = [];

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

    // 2. Strict UI / CSS / Type hard-ban checks
    if (rel.endsWith('.css') || rel.endsWith('.html')) {
      for (const { re, label } of hardStyleBans) {
        if (re.test(line)) {
          errors.push(`${rel}:${lineNo} design hard ban (${label}): ${line.trim()}`);
        }
      }
    }

    // 2b. Palette tokens are the single source of truth: no literal colours outside tokens.css
    // (browser meta theme-color must be a static hex, so it is exempt)
    if (file !== tokensFile && literalColorRe.test(line) && !/name="theme-color"/.test(line)) {
      errors.push(`${rel}:${lineNo} literal colour outside tokens.css: ${line.trim()}`);
    }

    // Check cubic-bezier overshoot (> 1 in second or fourth argument)
    const cbMatch = line.match(/cubic-bezier\(\s*[^,]+,\s*([^,]+),\s*[^,]+,\s*([^)]+)\)/i);
    if (cbMatch) {
      const y1 = Number(cbMatch[1]);
      const y2 = Number(cbMatch[2]);
      if ((Number.isFinite(y1) && (y1 > 1 || y1 < 0)) || (Number.isFinite(y2) && (y2 > 1 || y2 < 0))) {
        errors.push(`${rel}:${lineNo} overshoot cubic-bezier banned: ${line.trim()}`);
      }
    }

    // 3. SDK boundary: app/screens/ui may ONLY import from sdk/index.ts
    const isAppLayer =
      rel.startsWith(`src${path.sep}app${path.sep}`) ||
      rel.startsWith(`src${path.sep}screens${path.sep}`) ||
      rel.startsWith(`src${path.sep}ui${path.sep}`);
    if (
      isAppLayer &&
      /from\s+['"](?:\.\.\/)+(?:core|exercises|feedback|data|sdk\/.+|physio|replay|simulator|storage|pose|filters|recorder|live|renderer)['"]/.test(
        line,
      )
    ) {
      errors.push(`${rel}:${lineNo} SDK boundary violation (import only from sdk): ${line.trim()}`);
    }

    // 4. Headless engine DOM-free check
    const isHeadless = headlessDirs.some((d) => file.startsWith(d));
    if (isHeadless) {
      for (const { re, label } of domViolations) {
        if (re.test(line)) {
          errors.push(`${rel}:${lineNo} DOM dependency in headless engine (${label}): ${line.trim()}`);
        }
      }
    }
  });
}

if (errors.length) {
  console.error(`[slop-grep] FAILED with ${errors.length} violation(s):`);
  for (const err of errors) console.error(`  - ${err}`);
  process.exit(1);
}

console.log(`[slop-grep] STRICT PASSED (${files.length} files scanned, 0 errors).`);
