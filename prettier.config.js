/** @type {import("prettier").Config} */
export default {
  arrowParens: 'avoid',
  plugins: ['prettier-plugin-tailwindcss'],
  printWidth: 100,
  semi: true,
  singleQuote: true,
  // Tailwind plugin reads from `src/styles/global.css` (Tailwind v4 entry).
  tailwindStylesheet: './src/styles/global.css',
  trailingComma: 'all',
};
