/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        primary: {
          50: "#E3F2FD",
          100: "#BBDEFB",
          500: "#2196F3",
          600: "#1E88E5",
          700: "#1976D2",
          900: "#0D47A1",
        },
      },
    },
  },
  plugins: [],
};
