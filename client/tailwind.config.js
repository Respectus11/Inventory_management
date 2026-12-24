/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: '#143058',
        teal: {
          DEFAULT: '#0F766E',
          700: '#0F766E',
          800: '#115E59',
        },
      },
    },
  },
  plugins: [],
};
