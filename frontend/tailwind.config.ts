import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './hooks/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        jarvis: {
          bg: '#030712',
          navy: '#071126',
          panel: '#0b1630',
          cyan: '#06b6d4',
          glow: '#22d3ee',
          blue: '#3b82f6',
        },
      },
      boxShadow: {
        'cyan-glow': '0 0 25px rgba(34, 211, 238, 0.25)',
        'blue-glow': '0 0 30px rgba(59, 130, 246, 0.22)',
      },
      animation: {
        'spin-slow': 'spin 16s linear infinite',
        'spin-reverse': 'spin 11s linear infinite reverse',
        'pulse-glow': 'pulse 2.4s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
    },
  },
  plugins: [],
};

export default config;
