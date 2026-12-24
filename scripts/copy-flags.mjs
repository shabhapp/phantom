// بينسخ أعلام الدول من حزمة flag-icons لمجلد public (لو محتاج تحدّثها)
import fs from 'node:fs';
import path from 'node:path';

const src = path.join(process.cwd(), 'node_modules', 'flag-icons', 'flags', '4x3');
const dest = path.join(process.cwd(), 'client', 'public', 'flags', '4x3');
if (!fs.existsSync(src)) {
  console.error('flag-icons مش متسطّب. شغّل npm install الأول.');
  process.exit(1);
}
fs.mkdirSync(dest, { recursive: true });
fs.cpSync(src, dest, { recursive: true });
console.log('اتنسخت ' + fs.readdirSync(dest).length + ' علم في client/public/flags/4x3');
