import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          950: "#172b22",
          900: "#172b22",
          800: "#24583f",
          700: "#2d6a4f",
        },
        teal: {
          500: "#2d6a4f",
          600: "#24583f",
        },
        cyan: {
          400: "#52a777",
          500: "#2d6a4f",
        },
      },
    },
  },
  plugins: [],
};
export default config;
