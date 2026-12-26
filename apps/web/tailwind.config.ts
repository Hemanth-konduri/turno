import path from 'node:path';
import type { Config } from 'tailwindcss';

const config: Config = {
  content: [path.join(__dirname, 'src/**/*.{js,ts,jsx,tsx,mdx}')],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        serif: ['var(--font-serif)', 'Georgia', 'serif'],
        script: ['var(--font-script)', 'cursive'],
        hand: ['var(--font-hand)', 'cursive'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
      },
      colors: {
        cream: '#f7f3ea',
        indigoBrand: {
          DEFAULT: '#3f409e',
          dark: '#2f2f80',
        },
        midnight: '#23214f',
        iris: '#4a52b5',
        violetBrand: '#5849b4',
        cornflower: '#3962a4',
        petal: '#f8e2e5',
        blush: '#f5cbd4',
        roseBrand: '#f0b2c0',
        flamingo: '#f4bdb8',
        coralPink: '#ea9aa8',
        berry: '#a5445c',
        orchid: '#9e4d97',
        forestNight: '#0d302b',
        pine: '#123a33',
        sage: '#a8c3a6',
        wheat: '#e5d7a2',
        spruce: '#245048',
        moss: '#5a7f62',
        // Auth UI & shadcn compatibility tokens
        magnolia: '#f8f4ff',
        ghost: '#f8f8ff',
        alice: '#f0f8ff',
        latte: '#fff8e7',
        isabelline: '#f4f0ec',
        honeydew: '#f0fff0',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        ink: {
          DEFAULT: '#1d1b3a',
          muted: '#474568',
          subtle: '#5d5b7c',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
          50: '#f4f3ff',
          100: '#ebe9fe',
          500: '#3f409e',
          600: '#3f409e',
          700: '#2f2f80',
        },
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 4px)',
        sm: 'calc(var(--radius) - 8px)',
      },
      boxShadow: {
        soft: '0 24px 60px -15px rgba(29, 27, 58, 0.14)',
        card: '0 12px 34px -10px rgba(29, 27, 58, 0.09)',
      },
    },
  },
  plugins: [],
};

export default config;
