/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // one warm neutral family; colour beyond these means payment status only
        paper: '#F3F1EC',
        surface: '#FAF9F6',
        line: '#D8D4CA',
        ink: { DEFAULT: '#1D1C19', soft: '#47443D', mute: '#69655B' },
        got: { DEFAULT: '#1E7536', tint: '#E2EFE3' },
        wait: { DEFAULT: '#7A5200', tint: '#FBEFCB', strong: '#EDB23A' },
        no: { DEFAULT: '#B02A20', tint: '#F8E1DE' },
      },
      fontFamily: {
        sans: ['"Anek Latin"', '"Anek Devanagari"', 'system-ui', '"Noto Sans Devanagari"', 'sans-serif'],
      },
      zIndex: {
        dock: '20',
        banner: '30',
        modal: '50',
      },
    },
  },
  plugins: [],
};
