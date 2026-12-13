module.exports = {
  content: ['./src/**/*.{jsx,js}'],
  darkMode: 'class',
  corePlugins: { boxShadow: false, ringWidth: false, dropShadow: false, backdropBlur: false },
  theme: {
    extend: {
      colors: { paper: 'var(--bg)', ink: 'var(--ink)', mute: 'var(--mute)', line: 'var(--line)', gold: 'var(--gold)' },
      fontFamily: {
        serif: ['Newsreader', 'Georgia', 'serif'],
        sans: ['"Instrument Sans"', 'system-ui', 'sans-serif'],
        arabic: ['"Amiri Quran"', 'serif'],
      },
    },
  },
};
