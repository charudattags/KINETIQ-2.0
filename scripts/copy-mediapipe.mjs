import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const wasmSrc = path.join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const wasmDest = path.join(root, 'public', 'wasm');
const modelsDest = path.join(root, 'public', 'models');

if (!fs.existsSync(wasmSrc)) {
  console.error(`[copy-mediapipe] Missing source directory: ${wasmSrc}`);
  process.exit(1);
}

fs.mkdirSync(wasmDest, { recursive: true });
fs.mkdirSync(modelsDest, { recursive: true });

let copied = 0;
for (const entry of fs.readdirSync(wasmSrc, { withFileTypes: true })) {
  if (!entry.isFile()) continue;
  if (!entry.name.startsWith('vision_wasm_')) continue;
  fs.copyFileSync(path.join(wasmSrc, entry.name), path.join(wasmDest, entry.name));
  copied += 1;
}

const requiredModels = ['pose_landmarker_full.task', 'pose_landmarker_lite.task'];
const missingModels = requiredModels.filter((m) => !fs.existsSync(path.join(modelsDest, m)));

console.log(`[copy-mediapipe] Synced ${copied} WASM files to public/wasm.`);
if (missingModels.length) {
  console.warn(`[copy-mediapipe] Missing models in public/models: ${missingModels.join(', ')}`);
} else {
  console.log(`[copy-mediapipe] Verified models in public/models: ${requiredModels.join(', ')}`);
}
