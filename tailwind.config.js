/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        /* Forest green — the skillTree brand ramp. */
        brand: {
          50: '#eefbf3',
          100: '#d5f5e2',
          200: '#aee9c9',
          300: '#78d6a9',
          400: '#41bd85',
          500: '#1ea36c',
          600: '#12855a',
          700: '#0f6b4b',
          800: '#10553d',
          900: '#0f4633',
          950: '#052a1e',
        },
        /* Lime highlight — used sparingly for emphasis, never body text. */
        accent: {
          50: '#f8ffe3',
          100: '#efffc0',
          200: '#e0ff85',
          300: '#d4ff4f',
          400: '#c2f11f',
          500: '#a8d40a',
          600: '#86ab04',
          700: '#648109',
          800: '#4f650d',
          900: '#425610',
          950: '#223004',
        },
        /* Warm ink — dark surfaces and headings. */
        ink: {
          50: '#f5f7f6',
          100: '#e6ece9',
          200: '#ccd9d3',
          300: '#a4b8ae',
          400: '#769083',
          500: '#567366',
          600: '#40594e',
          700: '#34483f',
          800: '#25352e',
          900: '#15211c',
          950: '#08120e',
        },
        canvas: {
          DEFAULT: '#f6f4ec',
          soft: '#fbfaf5',
        },
        /* Legacy slate utilities resolve to the warm ink ramp so older screens
           inherit the new palette without a class-by-class rewrite. */
        slate: {
          50: '#f5f7f6',
          100: '#e6ece9',
          200: '#ccd9d3',
          300: '#a4b8ae',
          400: '#769083',
          500: '#567366',
          600: '#40594e',
          700: '#34483f',
          800: '#25352e',
          900: '#15211c',
          950: '#08120e',
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['"Bricolage Grotesque"', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px 0 rgb(8 18 14 / 0.04), 0 12px 32px -16px rgb(8 18 14 / 0.16)',
        soft: '0 2px 8px -4px rgb(8 18 14 / 0.10), 0 24px 60px -32px rgb(8 18 14 / 0.24)',
        lift: '0 8px 20px -12px rgb(8 18 14 / 0.28), 0 36px 80px -40px rgb(8 18 14 / 0.30)',
        nav: '0 1px 0 0 rgb(8 18 14 / 0.04), 0 18px 40px -28px rgb(8 18 14 / 0.35)',
      },
      borderRadius: {
        '4xl': '2rem',
      },
      keyframes: {
        'fade-in': {
          from: { opacity: '0', transform: 'translateY(4px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        marquee: {
          from: { transform: 'translateX(0)' },
          to: { transform: 'translateX(-50%)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 180ms ease-out',
      },
    },
  },
  plugins: [],
};
