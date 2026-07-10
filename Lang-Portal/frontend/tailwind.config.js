/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        'bengali': ['"Noto Sans Bengali"', '"Noto Serif Bengali"', 'system-ui', 'sans-serif'],
      },
      colors: {
        bengal: {
          50: '#f0f9ff',
          100: '#e0f2fe',
          200: '#bae6fd',
          300: '#7dd3fc',
          400: '#38bdf8',
          500: '#0ea5e9',
          600: '#0284c7',
          700: '#0369a1',
          800: '#075985',
          900: '#0c3d66',
        },
        // Warm neutral ramp — the single gray scale for text/background/border
        // across the app, replacing the ad hoc mix of Tailwind's cool `gray`
        // (most pages) and `slate` (admin shell only, kept intentionally distinct).
        ink: {
          50: '#fafaf9',
          100: '#f5f5f4',
          200: '#e7e5e4',
          300: '#d6d3d1',
          400: '#a8a29e',
          500: '#78716c',
          600: '#57534e',
          700: '#44403c',
          800: '#292524',
          900: '#1c1917',
        },
        // Grammar-topic accent colors — same identity already used ad hoc as
        // hardcoded hex in the curriculum map; promoted into the theme so
        // components reference `topic-1`..`topic-4` instead of raw hex.
        topic: {
          1: '#1CB0F6',
          2: '#FF9600',
          3: '#58CC02',
          4: '#CE82FF',
        },
        success: '#16a34a',
        warning: '#d97706',
        danger: '#dc2626',
      },
      keyframes: {
        'score-pop': {
          '0%':   { opacity: '1', transform: 'translateY(0) scale(1)' },
          '60%':  { opacity: '1', transform: 'translateY(-40px) scale(1.3)' },
          '100%': { opacity: '0', transform: 'translateY(-70px) scale(0.8)' },
        },
      },
      animation: {
        'score-pop': 'score-pop 0.9s ease-out forwards',
      },
    },
  },
  plugins: [],
}
