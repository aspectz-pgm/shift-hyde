/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        obsidian: '#0A0D12',
        cockpit: '#10151E',
        cyan: {
          DEFAULT: '#00E5FF',
          dim: 'rgba(0, 229, 255, 0.18)'
        },
        amber: {
          DEFAULT: '#FFB020'
        },
        crimson: {
          DEFAULT: '#FF3B30'
        },
        violet: {
          DEFAULT: '#A855F7'
        },
        emerald: {
          DEFAULT: '#10B981'
        }
      }
    }
  },
  plugins: []
};
