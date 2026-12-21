/**
 * Amman Vision - Rental Management 2027 - Tailwind theme configuration (colors and fonts)
 */

if (typeof tailwind !== 'undefined') {
  tailwind.config = {
    theme: {
      extend: {
        colors: {
          avTeal: '#0B4F6C',
          avPurple: '#4B3F72',
          avBurgundy: '#8B1E4F',
          avBg: '#F4F3F8',
        },
        fontFamily: {
          sans: ['Cairo', 'Inter', 'sans-serif'],
        },
      },
    },
  };
}
