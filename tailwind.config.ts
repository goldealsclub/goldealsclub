import type { Config } from "tailwindcss";

export default {
  darkMode: ["class"],
  content: ["./pages/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      fontFamily: {
        // Polices hébergées par le site (@fontsource-variable, main.tsx) : plus d'appel à Google Fonts.
        display: ["Syne Variable", "Syne", "sans-serif"],
        body: ["Sora Variable", "Sora", "sans-serif"],
      },
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        ivoire: "hsl(var(--ivoire))",
        taupe: "hsl(var(--taupe))",
        sable: "hsl(var(--sable))",
        noir: "hsl(var(--noir))",
        photo: "hsl(var(--photo-surface))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          primary: "hsl(var(--sidebar-primary))",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
          accent: "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        "fade-in": {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        shimmer: {
          "0%": { transform: "translateX(-100%)" },
          "100%": { transform: "translateX(100%)" },
        },
        flicker: {
          "0%": { transform: "scale(0.85) rotate(0deg)", opacity: "0.6", filter: "brightness(0.8)" },
          "10%": { transform: "scale(1.1) rotate(-4deg)", opacity: "1", filter: "brightness(1.3)" },
          "20%": { transform: "scale(0.95) rotate(3deg)", opacity: "0.85", filter: "brightness(1)" },
          "35%": { transform: "scale(1.18) rotate(-2deg)", opacity: "1", filter: "brightness(1.4)" },
          "50%": { transform: "scale(0.9) rotate(1deg)", opacity: "0.75", filter: "brightness(0.9)" },
          "65%": { transform: "scale(1.12) rotate(-3deg)", opacity: "1", filter: "brightness(1.35)" },
          "80%": { transform: "scale(0.92) rotate(2deg)", opacity: "0.8", filter: "brightness(1.1)" },
          "100%": { transform: "scale(0.85) rotate(0deg)", opacity: "0.6", filter: "brightness(0.8)" },
        },
        sparkle: {
          "0%, 100%": { transform: "scale(0) translate(0,0)", opacity: "0" },
          "20%": { transform: "scale(1.2) translate(2px,-3px)", opacity: "1" },
          "50%": { transform: "scale(0.8) translate(-1px,-5px)", opacity: "0.7" },
          "80%": { transform: "scale(1) translate(1px,-2px)", opacity: "0.9" },
        },
        "slide-up": {
          from: { transform: "translateY(100%)" },
          to: { transform: "translateY(0)" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "fade-in": "fade-in 0.5s ease-out forwards",
        "slide-up": "slide-up 0.3s ease-out forwards",
        shimmer: "shimmer 1.6s ease-in-out infinite",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
} satisfies Config;
