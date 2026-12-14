/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        // Identité Bokkoo « Le Trait » — mêmes valeurs que
        // niou_dem/lib/core/theme/app_colors.dart. Ne jamais coder une
        // couleur en dur dans un composant : toujours passer par ces tokens
        // (ou par lib/theme.ts pour les cartes et les graphiques).
        primary: {
          // Indigo du logo : boutons, liens, élément choisi.
          DEFAULT: "#27247F",
          // Indigo appuyé : survol et pression.
          hover: "#1C1A5E",
          light: "#5E5BA8",
          // Brume : fond d'un élément choisi, pastille de marque.
          surface: "#E6E5F3",
        },
        // Citron du point du logo : seulement sur l'indigo ou l'encre
        // (1,2:1 sur blanc, illisible sur fond clair).
        citron: "#C9F04B",
        danger: {
          DEFAULT: "#D92D20",
          hover: "#B42318",
          surface: "#FEECEB",
        },
        success: {
          DEFAULT: "#12805C",
          surface: "#E6F6EF",
        },
        warning: {
          DEFAULT: "#B54708",
          surface: "#FFF4E5",
        },
        // Papier : fond de page. Les cartes restent blanches.
        bg: "#F6F6F1",
        surface: "#FFFFFF",
        ink: {
          primary: "#15142C",
          secondary: "#4A4870",
          // 5,5:1 sur le papier : lisible même en petit.
          muted: "#625F86",
        },
        line: {
          DEFAULT: "#E4E3EC",
          strong: "#C9C7DA",
        },
        // Fond d'une pastille neutre (statut sans jugement).
        neutral: {
          surface: "#EFEEF4",
        },
      },
      fontFamily: {
        sans: ["Outfit", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      borderRadius: {
        sm: "8px",
        md: "14px",
        lg: "20px",
      },
      boxShadow: {
        card: "0 1px 2px rgba(21,20,44,0.04), 0 2px 10px rgba(21,20,44,0.04)",
        pop: "0 8px 28px rgba(21,20,44,0.14), 0 1px 3px rgba(21,20,44,0.08)",
      },
    },
  },
  plugins: [],
};
