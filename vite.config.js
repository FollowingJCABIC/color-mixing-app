import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        additiveLab: 'additive-lab.html',
        subtractiveMath: 'subtractive-math.html',
        paintQuiz: 'paint-quiz.html',
        soundLab: 'sound-lab.html',
      },
    },
  },
});
