import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../dist/', import.meta.url));
const out = join(root, '961-Offline');
const input = join(root, 'vercel/.vercel/output');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(join(input, 'static'), join(out, 'static'), {
  recursive: true,
  filter: path => !/[\\/]demo-[a-f0-9]{64}\.bin$/.test(path),
});
cpSync(join(root, 'local-seed'), join(out, 'static'), { recursive: true });
cpSync(join(input, 'config.json'), join(out, 'config.json'));
cpSync(new URL('offline.mjs', import.meta.url), join(out, 'offline.mjs'));
writeFileSync(
  join(out, 'Start 961.cmd'),
  [
    '@echo off',
    'setlocal',
    'title 961 Auto Parts - Lebanon',
    'node "%~dp0offline.mjs" --open',
    'if errorlevel 1 pause',
    'endlocal',
    '',
  ].join('\r\n'),
);
writeFileSync(
  join(out, 'README.txt'),
  `961 Auto Parts · لبنان

فكّ ضغط الملف كامل قبل التشغيل. شغّل Start 961.cmd وخلّي النافذة مفتوحة خلال العرض.
على هالكمبيوتر Node.js موجود. على كمبيوتر تاني لازم تكون نسخة Node.js 22 أو أحدث مركّبة.
اختار سيارة وقطعة وقارن العروض. بدّل بين أدوار الزبون والمحل والإدارة ضمن التبويب نفسه.
إعادة تحميل الصفحة بتبلّش جلسة جديدة وبتشيل طلبات التجربة.
بالتأمين، اختار التغطية والشركة وسجّل عرضين للتجربة. العروض بتضلّ بس بهالجلسة.
الأسعار والمخزون والمحلّات للعرض. ما في دفع أو إرسال طلبات. روابط مصادر الصور والتأمين بدها إنترنت.

Extract the entire folder. Run Start 961.cmd on Windows, or run node offline.mjs inside this folder on macOS or Linux.
Use Node.js 22 or later. The app runs at the local address printed in the terminal. Keep it open while presenting.
Switch views in the same browser tab. Reloading clears the demo session. Use sample data only.
Try two sample quotes on the same vehicle and coverage type. Reloading clears the quotes.
The demo does not send orders, collect payments or contact providers. External references require internet access.
`,
);
console.log('Prepared dist/961-Offline');
