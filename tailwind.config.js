/** @type {import('tailwindcss').Config} */
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      screens: { wide: '900px' },
      // Values live in src/index.css as CSS variables, one set per theme.
      colors: {
        bg: token('bg'),
        card: token('card'),
        raised: token('raised'),
        line: token('line'),
        fg: token('fg'),
        muted: token('muted'),
        accent: token('accent'),
        ok: token('ok'),
        wait: token('wait'),
        no: token('no'),
        spoof: token('spoof'),
      },
      fontFamily: {
        sans: ['Inter', '"Noto Sans Devanagari"', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        caption: ['12px', '16px'],
        label: ['13px', '18px'],
        body: ['15px', '22px'],
        'body-lg': ['16px', '24px'],
        title: ['20px', '28px'],
        figure: ['32px', '38px'],
        hero: ['52px', '56px'],
      },
      borderRadius: {
        card: '20px',
        inner: '12px',
      },
      boxShadow: {
        card: 'var(--shadow-card)',
        toast: 'var(--shadow-toast)',
      },
      zIndex: {
        sticky: '10',
        header: '20',
        nav: '30',
        dock: '35',
        toast: '40',
        modal: '50',
      },
      transitionTimingFunction: {
        out: 'cubic-bezier(0.25, 1, 0.5, 1)',
      },
    },
  },
  plugins: [],
};
