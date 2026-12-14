import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const isOffline = process.env.OFFLINE === "1";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: "./",
  build: {
    rollupOptions: {
      output: isOffline
        ? { inlineDynamicImports: true }
        : {
            manualChunks(id) {
              if (/[\\/]node_modules[\\/](react|react-dom|scheduler|zustand)[\\/]/.test(id)) {
                return "vendor";
              }
              if (/[\\/]src[\\/]engine[\\/]/.test(id)) {
                return "engine";
              }
            },
          },
    },
  },
});
