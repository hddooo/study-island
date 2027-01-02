// Public allowlist. Never copy private packets, raw datasets or server code.
const fs = require('node:fs');
const path = require('node:path');
const out = 'dist-account';
const include = [
  'index.html', 'version.json', 'manifest.json',
  'assets/icons', 'assets/v2/island.svg',
  'assets/v2/sync.js', 'assets/v2/app.css', 'assets/v2/app.js', 'assets/v2/exam-access.js', 'assets/v2/engineer.js',
];
for (const file of include) {
  fs.mkdirSync(path.dirname(path.join(out, file)), { recursive: true });
  fs.cpSync(file, path.join(out, file), {
    recursive: true, filter: src => {
      if (fs.lstatSync(src).isDirectory()) return true;
      if (!fs.lstatSync(src).isFile()) throw Error('Unexpected file type');
      return file === src || /\.(?:png|jpg|mp4|svg|ico)$/i.test(src);
    },
  });
}
