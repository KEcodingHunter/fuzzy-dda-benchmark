import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './src/app/**/*.{ts,tsx}',
    './src/components/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        canvas: 'var(--bg-canvas)',
        panel: 'var(--bg-panel)',
        elevated: 'var(--bg-elevated)',
        recess: 'var(--bg-recess)',
        line: 'var(--border-line)',
        'line-strong': 'var(--border-strong)',
        ink: 'var(--ink-primary)',
        'ink-secondary': 'var(--ink-secondary)',
        'ink-muted': 'var(--ink-muted)',
        accent: 'var(--accent-action)',
        'accent-soft': 'var(--accent-soft)',
        'accent-ink': 'var(--accent-ink)',
        mamdani: 'var(--method-mamdani)',
        tsukamoto: 'var(--method-tsukamoto)',
        sugeno: 'var(--method-sugeno)',
        'zone-easy': 'var(--zone-easy)',
        'zone-flow': 'var(--zone-flow)',
        'zone-hard': 'var(--zone-hard)',
      },
      fontFamily: {
        display: ['var(--font-display)', 'var(--font-sans)', 'system-ui', 'sans-serif'],
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
      },
      borderRadius: {
        panel: '14px',
        card: '10px',
        control: '8px',
      },
      boxShadow: {
        instrument: 'var(--shadow-instrument)',
        insetWell: 'var(--shadow-well)',
      },
    },
  },
  plugins: [],
}

export default config
