/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Pretendard"', '"Inter"', 'system-ui', 'sans-serif'],
        display: ['"Oswald"', '"Pretendard"', 'sans-serif'],
      },
      colors: {
        pitch: {
          500: '#2d7a31',
          600: '#226126',
          700: '#19491c',
        },
        broadcast: {
          dark: '#0a0e17',
          panel: '#111827',
          accent: '#00e5a0',
          gold: '#fbbf24',
        },
      },
    },
  },
  plugins: [],
};

