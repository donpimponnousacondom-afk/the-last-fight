# The Last Fight

## Render host

Our development server has no GPU. Every agent working here should use Modal for WebGL and Three.js rendering, including single frames, visual debugging, production browser checks, thumbnails and storyboard refreshes. Do not start a local Chromium or SwiftShader render. If the cloud renderer is unavailable, report it and keep working on code or numerical tests.

Use the real-gpu-bisect-kit preload with Modal. The reviewer must verify NVIDIA WebGL 2 before drawing. Work at 1920 × 1080 with the 60 Hz timeline. Check desktop capture conditions. Phone and general browser optimization are outside this review.

- Run `npm run review -- --frames 2177,2517,2541,2594` to print the GPU plan. Actual small reviews take `--submit --budget-usd <amount>`. Never run more than ten concurrent GPU workers across the project. Have the lead coordinate all submissions.
- Use `npm run vehicles` locally for deterministic dynamics, `npm test` for numerical checks, and `npm run build` for type checking and bundling.
- Keep the 118-second video render on hold pending the user's approval. The review consists of isolated stills and the browser build.
- Pass these instructions to new agents. Keep credentials and local captures out of cloud inputs and deployment.
