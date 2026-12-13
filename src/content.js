/* ============================================================
   Cards. To add a card, add an object to CARDS.
   Fields still marked PASTE are placeholders waiting for text.
   `brief` is a private note for whoever fills the card; it is never shown.
   ============================================================ */
const P = 'PASTE';

const snippet = (o) => ({ type: 'snippet', ...o });

export const CARDS = [
  snippet({
    id: 'iqra', surah: 96, ayahs: '1-5', ref: "Al-'Alaq 96:1-5",
    hook: "The first word revealed was 'read', to a man who couldn't read.",
    ayah: { arabic: P, translation: P },
    words: [{ arabic: 'اقْرَأْ', translit: 'iqra', root: 'ق ر أ (q-r-ʾ)', meaning: 'to read, recite, gather together' }],
    context: { text: P, source: P, brief: 'The first revelation in the cave of Hira; the Prophet ﷺ said "I am not a reader", Sahih al-Bukhari 3.' },
    thread: 'Verse 4 says He taught by the pen. Learning was built into the very first word.',
  }),
  snippet({
    id: 'near', surah: 2, ayahs: '186', ref: 'Al-Baqarah 2:186',
    hook: "Every time people ask the Prophet ﷺ something in this surah, the answer begins with 'Say'. Except once.",
    ayah: { arabic: P, translation: P },
    words: [{ arabic: 'قَرِيبٌ', translit: 'qarib', meaning: 'near' }],
    context: { text: P, source: P, brief: 'Tafsir.' },
    thread: 'When they ask about Him, no messenger stands in between. Just: I am near.',
  }),
  snippet({
    id: 'play', surah: 57, ayahs: '20', ref: 'Al-Hadid 57:20',
    hook: 'The Quran describes this world with the word for play.',
    ayah: { arabic: P, translation: P },
    words: [
      { arabic: 'لَعِبٌ', translit: "la'ib", meaning: 'play' },
      { arabic: 'لَهْوٌ', translit: 'lahw', meaning: 'diversion' },
    ],
    context: { text: P, source: P },
    thread: "Play isn't bad. It's just not where you live.",
  }),
  snippet({
    id: 'flee', surah: 51, ayahs: '50', ref: 'Adh-Dhariyat 51:50',
    hook: 'One verse tells you to run. Just not away.',
    ayah: { arabic: P, translation: P },
    words: [{ arabic: 'فَفِرُّوا', translit: 'fa-firru', root: 'ف ر ر (f-r-r)', meaning: 'to flee, run for refuge' }],
    context: { text: P, source: P },
    thread: 'Everyone runs to something when it gets hard.',
  }),
  snippet({
    id: 'two-eases', surah: 94, ayahs: '5-6', ref: 'Ash-Sharh 94:5-6',
    hook: 'Why is the same sentence repeated twice in a row?',
    ayah: { arabic: P, translation: P },
    words: [
      { arabic: 'الْعُسْرِ', translit: "al-'usr", meaning: "the hardship, with 'the'" },
      { arabic: 'يُسْرًا', translit: 'yusr', meaning: "an ease, without 'the'" },
    ],
    context: { text: P, source: P, brief: 'Scholars noted the hardship is the same one both times while the ease is new each time; reported from Ibn Abbas: one hardship will not overcome two eases.' },
    thread: 'The hardship is counted once. The ease, twice.',
  }),
  snippet({
    id: 'owners', surah: 39, ayahs: '29', ref: 'Az-Zumar 39:29',
    hook: 'A man owned by quarrelling partners, and a man owned by one.',
    ayah: { arabic: P, translation: P },
    words: [{ arabic: 'مُتَشَاكِسُونَ', translit: 'mutashakisun', meaning: 'quarrelling, at odds' }],
    context: { text: P, source: P },
    thread: 'Everything you serve has opinions about your day.',
  }),
  snippet({
    id: 'rest', surah: 13, ayahs: '28', ref: "Ar-Ra'd 13:28",
    hook: "The word for a heart at rest is more specific than 'calm'.",
    ayah: { arabic: P, translation: P },
    words: [{ arabic: 'تَطْمَئِنُّ', translit: "tatma'innu", meaning: 'to settle, to become still after being unsettled' }],
    context: { text: P, source: P },
    thread: "Settled isn't the same as distracted.",
  }),
  snippet({
    id: 'time', surah: 103, ayahs: '1-3', ref: "Al-'Asr 103:1-3",
    hook: 'A whole surah that opens with an oath by time.',
    ayah: { arabic: P, translation: P },
    words: [{ arabic: 'الْعَصْرِ', translit: "al-'asr", meaning: 'time, the passing age, also the late afternoon' }],
    context: { text: P, source: P, brief: "Imam al-Shafi'i is reported to have said that if people reflected on this surah alone, it would be enough for them." },
    thread: 'Where did today go?',
  }),
  snippet({
    id: 'we', surah: 1, ayahs: '5', ref: 'Al-Fatihah 1:5',
    hook: "Why 'we' worship, and not 'I'?",
    ayah: { arabic: P, translation: P },
    words: [{ arabic: 'نَعْبُدُ', translit: "na'budu", root: "ع ب د ('-b-d)", meaning: "we worship; the root of 'abd" }],
    context: { text: P, source: P },
    thread: 'Even alone, you say it as one of many.',
  }),

  { id: 'subhanallah', type: 'dhikr', arabic: 'سُبْحَانَ اللّٰهِ', translit: 'Subhanallah', meaning: 'Glory be to Allah',
    fact: 'From the root s-b-h, which is also used for swimming: moving freely, effortlessly, above everything.' },
  { id: 'alhamdulillah', type: 'dhikr', arabic: 'الْحَمْدُ لِلّٰهِ', translit: 'Alhamdulillah', meaning: 'All praise is for Allah',
    fact: 'Hamd is praise for who He is, not only thanks for what He gave.' },
  { id: 'astaghfirullah', type: 'dhikr', arabic: 'أَسْتَغْفِرُ اللّٰهَ', translit: 'Astaghfirullah', meaning: "I ask Allah's forgiveness",
    fact: 'From the root gh-f-r. A mighfar is a helmet. It means asking to be covered and protected, not just pardoned.' },
  { id: 'la-hawla', type: 'dhikr', arabic: 'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللّٰهِ', translit: 'La hawla wa la quwwata illa billah',
    meaning: 'There is no power and no strength except through Allah',
    fact: 'The Prophet ﷺ called it a treasure from the treasures of Paradise (Bukhari and Muslim).' },

  { id: 'talk', type: 'talk', ref: 'Al-Baqarah 2:186' },
  { id: 'move', type: 'move', seconds: 45, stretches: [
    { name: 'Neck rolls', line: 'Slow circles. Let the head be heavy.' },
    { name: 'Shoulder opener', line: 'Hands clasped behind, chest wide.' },
    { name: 'Standing forward fold', line: 'Knees soft. Hang.' },
    { name: 'Seated twist', line: 'Turn from the middle. Switch sides halfway.' },
  ] },
  { id: 'puzzle', type: 'puzzle' },
];
