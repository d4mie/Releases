import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#1c1915",
        paper: "#f4f0e6",
        card: "#fffdf8",
        forest: { DEFAULT: "#1e4d3a", deep: "#132e24", soft: "#e6f0ea" },
        brass: "#8d6b34",
        line: "#e3dac8",
        overdue: "#8d2e2e",
        due: "#8a5810",
      },
      fontFamily: {
        serif: ["var(--font-serif)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      boxShadow: {
        file: "0 1px 0 rgba(28, 25, 21, 0.04), 0 12px 32px rgba(28, 25, 21, 0.06)",
      },
    },
  },
  plugins: [],
};

export default config;
