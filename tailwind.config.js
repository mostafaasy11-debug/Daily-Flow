/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'Cairo', 'system-ui', '-apple-system', 'sans-serif'],
        arabic: ['Cairo', 'Inter', 'Tahoma', 'system-ui', 'sans-serif'],
      },
      colors: {
        surface: {
          950: '#070b14',
          900: '#0b1120',
          850: '#10182b',
          800: '#162033',
          700: '#1e293b',
        },
      },
      boxShadow: {
        soft: '0 4px 20px -4px rgba(0, 0, 0, 0.25)',
        glow: '0 0 24px -4px rgba(59, 130, 246, 0.35)',
      },
    },
  },
  plugins: [],
};
