module.exports = {
  content: ["./index.html", "./js/**/*.js"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        serif: ['Playfair Display', 'Georgia', 'serif'],
      },
      colors: {
        ivory: '#FAF7F2',
        sand: '#F2ECE3',
        obsidian: '#181512',
        gold: {
          400: '#D4AF6A',
          500: '#B68D40',
          600: '#9A7430',
        },
      },
    },
  },
};
