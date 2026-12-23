// بيتأكد إن stations.json سليم. لو فيه غلطة، الفحص بيفشل ويقولك فين بالظبط.
import fs from 'fs';
import { validateCatalog } from './validate.mjs';
const file = process.argv[2] || 'stations.json';
let data;
try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) {
  console.error(`الملف ${file} مش JSON سليم: ${e.message}`);
  console.error('غالباً فيه فاصلة , ناقصة أو زيادة، أو علامة " ناقصة.');
  process.exit(1);
}
const v = validateCatalog(data);
if (!v.ok) { console.error('القايمة فيها غلطات:\n- ' + v.errors.join('\n- ')); process.exit(1); }
console.log(`القايمة سليمة: ${data.stations.length} إذاعة.`);
