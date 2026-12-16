import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#0a0a0a',
        paper: '#ffffff',
        stone: { 50: '#f7f6f4', 100: '#efedea', 200: '#e2dfda', 300: '#c9c5be', 400: '#9a968f', 500: '#6f6b65', 600: '#4a4743' },
        accent: '#8a6d3b',
        danger: '#b42318',
        success: '#067647',
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'Helvetica Neue', 'Arial', 'sans-serif'],
        display: ['var(--font-display)', 'Didot', 'Times New Roman', 'serif'],
      },
      letterSpacing: { wider2: '0.12em', widest2: '0.24em' },
      maxWidth: { page: '1680px' },
      keyframes: {
        fadeUp: { '0%': { opacity: '0', transform: 'translateY(12px)' }, '100%': { opacity: '1', transform: 'none' } },
        slideIn: { '0%': { transform: 'translateX(100%)' }, '100%': { transform: 'none' } },
        slideLeft: { '0%': { transform: 'translateX(-100%)' }, '100%': { transform: 'none' } },
        marquee: { '0%': { transform: 'translateX(0)' }, '100%': { transform: 'translateX(-50%)' } },
        pulseDot: { '0%,100%': { opacity: '.3' }, '50%': { opacity: '1' } },
      },
      animation: {
        'fade-up': 'fadeUp .7s cubic-bezier(.2,.7,.2,1) both',
        'slide-in': 'slideIn .35s cubic-bezier(.2,.7,.2,1) both',
        'slide-left': 'slideLeft .35s cubic-bezier(.2,.7,.2,1) both',
        marquee: 'marquee 40s linear infinite',
        'pulse-dot': 'pulseDot 1.2s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
export default config;
