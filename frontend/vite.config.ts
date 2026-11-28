import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react()],
    // Se inyecta como constante global para que el código no dependa de import.meta
    // (así las pruebas con Jest pueden definirla sin transformar ESM).
    define: {
      __API_URL__: JSON.stringify(env.VITE_API_URL ?? 'http://localhost:3000/api'),
    },
    build: {
      sourcemap: false,
    },
  };
});
