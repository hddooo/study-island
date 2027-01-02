// Public allowlist. Never copy private packets, raw datasets or server code.
const fs = require('node:fs');
const path = require('node:path');
const syncLab = process.argv.includes('--sync-lab');
const out = syncLab ? 'dist-sync-lab' : 'dist';
const include = [
  'index.html', 'version.json', 'manifest.json',
  'assets/icons', 'assets/v2/island.svg',
  'assets/v2/study.js', 'assets/v2/app.css', 'assets/v2/app.js', 'assets/v2/exam-access.js', 'assets/v2/engineer.js',
  'data/curriculum.json', 'data/glossary.json', 'data/emphasis.json', 'data/section_quizzes.json',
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
// Staged only. Normal builds do not load the experimental transport.
if (syncLab) {
  const index = path.join(out, 'index.html');
  fs.copyFileSync('assets/v2/sync.js',path.join(out,'assets/v2/sync.js'));
  fs.writeFileSync(index, fs.readFileSync(index, 'utf8').replace(
    '  <script src="./assets/v2/engineer.js', '  <script src="./assets/v2/sync.js"></script>\n  <script src="./assets/v2/engineer.js'));
}
const papers = require('../data/career_exams.json');
// Only the previously published annual papers and their nine diagrams.
const publicPapers = papers.map(({ id, year, subject, title, provisional, questions }) => ({
  id, year, subject, title, provisional,
  questions: questions.map(q => {
    if (!q.figure) return q;
    const src = q.figure.src;
    if (!/^\.\/assets\/v2\/exams\/[\w-]+\.png$/.test(src) || !fs.lstatSync(src).isFile()) throw Error('Invalid public diagram');
    const image = 'data:image/png;base64,' + fs.readFileSync(src).toString('base64');
    return { ...q, figure: { ...q.figure, src: image } };
  })
}));
fs.writeFileSync(path.join(out, 'data/public-exams.json'), JSON.stringify(publicPapers));
const ids = papers.flatMap(s => s.questions.map(q => q.id));
if (new Set(ids).size !== ids.length) throw Error('Duplicate exam reference');
fs.writeFileSync(path.join(out, 'data/exam-ids.json'), JSON.stringify(ids));
for (const file of ['data/career_exams.json', 'data/cbt_sets.json', 'assets/v2/exams', 'api', 'sealed', 'annual-sealed', '.git']) {
  if (fs.existsSync(path.join(out, file))) throw Error('Unexpected private build input');
}
