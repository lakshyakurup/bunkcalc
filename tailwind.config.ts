import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        bg: "#0b0b0c",
        card: "#141417",
        fg: "#f4f4f6",
        muted: "#9a9aa3",
        line: "#26262c",
        accent: "#e8e8ed",
        danger: "#f87171",
        ok: "#4ade80",
      },
      fontFamily: {
        sans: ["ui-sans-serif", "system-ui", "-apple-system", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
