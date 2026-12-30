// Explicit public allowlist. Exam papers and figures are function inputs only.
const fs = require('node:fs');
const path = require('node:path');
const out = 'dist';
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
const papers = require('../data/career_exams.json');
const ids = papers.flatMap(s => s.questions.map(q => q.id));
if (new Set(ids).size !== ids.length) throw Error('Duplicate exam reference');
fs.writeFileSync(path.join(out, 'data/exam-ids.json'), JSON.stringify(ids));
for (const file of ['data/career_exams.json', 'data/cbt_sets.json', 'assets/v2/exams', 'api', 'sealed', '.git']) {
  if (fs.existsSync(path.join(out, file))) throw Error('Unexpected private build input');
}
