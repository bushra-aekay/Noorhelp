/* Converts the QUL word-roots SQLite file into the two small files the app loads.
 *
 *   node scripts/build-word-roots.mjs [path/to/word-root.db]      (default: data/word-root.db)
 *
 *   public/data/word-roots.json   { "surah:ayah:word": "ق ر أ", ... }           the root of each word
 *   public/data/root-stats.json   { "ق ر أ": [words_count, uniq_words_count] }  from the roots table
 *
 * The roots table is: id, arabic_trilateral, english_trilateral, words_count, uniq_words_count.
 * root_words points each word at a root. Its exact columns are worked out from the file itself, and
 * if they cannot be, the script prints what it found instead of guessing. Needs Node 22.13 or newer
 * (the built in node:sqlite), no packages. */
import fs from 'fs';
import { DatabaseSync } from 'node:sqlite';

const IN = process.argv[2] || 'data/word-root.db';
const OUT = 'public/data';
if (!fs.existsSync(IN)) { console.error('word-roots: ' + IN + ' not found. Pass the path to the QUL word-root.db.'); process.exit(1); }

const db = new DatabaseSync(IN, { readOnly: true });
const cols = (t) => db.prepare('PRAGMA table_info("' + t + '")').all().map((c) => c.name);
const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all().map((t) => t.name);
const fail = (why) => {
  console.error('word-roots: ' + why);
  for (const t of tables) {
    console.error('\n' + t + ' (' + cols(t).join(', ') + ')');
    for (const r of db.prepare('SELECT * FROM "' + t + '" LIMIT 3').all()) console.error('  ' + JSON.stringify(r));
  }
  process.exit(1);
};
if (!tables.includes('roots') || !tables.includes('root_words')) fail('expected tables roots and root_words');

const rootCols = cols('roots'), rwCols = cols('root_words');
const rootText = rootCols.includes('arabic_trilateral') ? 'arabic_trilateral' : rootCols.find((c) => /arabic|root/.test(c) && c !== 'id');
if (!rootText) fail('no Arabic root column in roots');

/* ---- how root_words names a word, and which root it belongs to ---- */
const sample = db.prepare('SELECT * FROM root_words LIMIT 50').all();
if (!sample.length) fail('root_words is empty');
const looksLike = (re) => (c) => sample.every((r) => r[c] != null && re.test(String(r[c])));
const named = (re, ok = () => true) => rwCols.find((c) => re.test(c) && ok(c));

const locCol = rwCols.find(looksLike(/^\d+:\d+:\d+$/));                 // "1:2:3"
const verseKeyCol = rwCols.find(looksLike(/^\d+:\d+$/));                 // "1:2" plus a word number
const surahCol = named(/^(surah|sura|chapter)(_id|_number|_no)?$/);
const ayahCol = named(/^(ayah|aya|verse)(_number|_no|_id)?$/, (c) => c !== verseKeyCol);
const wordCol = named(/^(word|position|word_number|word_no|word_index|index)$/);
const rootRefCol = named(/^root_id$/) || named(/^root$/);

let locate;
if (locCol) locate = (r) => String(r[locCol]);
else if (verseKeyCol && wordCol) locate = (r) => r[verseKeyCol] + ':' + r[wordCol];
else if (surahCol && ayahCol && wordCol) locate = (r) => r[surahCol] + ':' + r[ayahCol] + ':' + r[wordCol];
else fail('could not find where root_words says which word a row is (looked for a "1:2:3" column, a verse key plus word number, or surah, ayah and word columns)');
if (!rootRefCol) fail('could not find which root a row of root_words points to (looked for root_id)');

/* ---- the roots ---- */
const spaced = (t) => [...String(t || '').replace(/[\sً-ٰٟـ]/g, '')].join(' ');
const roots = new Map();
for (const r of db.prepare('SELECT * FROM roots').all()) roots.set(r.id, { text: spaced(r[rootText]), count: r.words_count || 0, uniq: r.uniq_words_count || 0 });

/* ---- the words ---- */
const map = {};
let n = 0, skipped = 0;
for (const r of db.prepare('SELECT * FROM root_words').all()) {
  const ref = r[rootRefCol];
  const root = roots.has(ref) ? roots.get(ref).text : typeof ref === 'string' ? spaced(ref) : '';
  const at = locate(r);
  if (!root || !/^\d+:\d+:\d+$/.test(at)) { skipped++; continue; }
  map[at] = root; n++;
}
if (!n) fail('read ' + skipped + ' rows but none gave both a root and a location');

const stats = {};
for (const { text, count, uniq } of roots.values()) if (text) stats[text] = [count, uniq];

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(OUT + '/word-roots.json', JSON.stringify(map));
fs.writeFileSync(OUT + '/root-stats.json', JSON.stringify(stats));
const kb = (f) => (fs.statSync(OUT + '/' + f).size / 1024).toFixed(0) + ' KB';
console.log('word-roots: ' + n + ' words, ' + Object.keys(stats).length + ' roots' + (skipped ? ', ' + skipped + ' rows skipped' : ''));
console.log('  ' + OUT + '/word-roots.json ' + kb('word-roots.json') + '\n  ' + OUT + '/root-stats.json ' + kb('root-stats.json'));
