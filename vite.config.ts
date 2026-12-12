import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    target: 'es2022',
    rolldownOptions: {
      input: { main:'index.html', story:'story/index.html', fight:'fight/index.html', cast:'cast/index.html', watch:'watch/index.html', pressure:'pressure/index.html' },
      output: {
        codeSplitting: {
          groups: [
            { name:'geometry',test:/node_modules\/three\/build\/three\.core\.js/, priority:20 },
            { name:'webgl',test:/node_modules\/three\//,priority:10 },
            { name:'spring-st',test:/src\/diorama\/.*\.js$/ },
          ],
        },
      },
    },
  },
})
