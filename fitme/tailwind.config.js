/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        forest: { 50: "#EEF5F0", 100: "#DCEBE1", 200: "#B5D5C0", 300: "#86B99A", 400: "#5B9A75", 500: "#3F7F5C", 600: "#2F6B4F", 700: "#25553F", 800: "#1D4432", 900: "#143024" },
        cream: { 50: "#FBFAF6", 100: "#F6F3EA", 200: "#ECE6D6", 300: "#DDD5C0" },
      },
      fontFamily: { sans: ['"PingFang TC"', '"Noto Sans TC"', '"Microsoft JhengHei"', "system-ui", "sans-serif"] },
    },
  },
  plugins: [],
};
