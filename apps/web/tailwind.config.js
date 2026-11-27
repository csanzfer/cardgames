/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{html,ts}'],
  theme: {
    extend: {
      colors: {
        felt: {
          950: '#06261a',
          900: '#0b3b28',
          800: '#105037',
          700: '#176949',
        },
        gold: {
          400: '#f4c542',
          500: '#e0a91f',
          600: '#b8830d',
        },
      },
      boxShadow: {
        card: '0 4px 10px rgba(0, 0, 0, 0.35)',
        'card-playable': '0 0 0 2px #f4c542, 0 8px 18px rgba(244, 197, 66, 0.35)',
      },
    },
  },
  plugins: [],
};
