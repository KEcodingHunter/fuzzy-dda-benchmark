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
        'accent-ink': 'var(--accent-ink)',
        mamdani: 'var(--method-mamdani)',
        tsukamoto: 'var(--method-tsukamoto)',
        sugeno: 'var(--method-sugeno)',
        'zone-easy': 'var(--zone-easy)',
        'zone-flow': 'var(--zone-flow)',
        'zone-hard': 'var(--zone-hard)',
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
      },
      borderRadius: {
        panel: '10px',
        control: '6px',
      },
    },
  },
  plugins: [],
}

export default config
