# Source acknowledgements

The Spring St diorama in [Spring Street After Dark / New York in miniature](https://spring-street-after-dark.matthewberman.chatgpt.site/) is the basis for this project. The procedural art, motion paths, night lighting, shaders, textures and HDR map for that location were adapted from the public, browser-delivered scene. The scene picker, the other nine neighborhoods and the hosting provider's scripts are excluded.

The renderer, HDRLoader, Reflector and geometry utilities use Three.js r186. The Three.js license is included in the deployed site at [three-license.txt](public/three-license.txt). Its terms concern Three.js. This repository does not grant separate rights to third-party art.

Studio controls use Lucide icons. The ISC notices and upstream icon credits are included at [lucide-license.txt](public/lucide-license.txt).

The offline trajectory bake uses [Rapier](https://github.com/dimforge/rapier.js) through `@dimforge/rapier3d-compat` under Apache 2.0. The viewer reads the saved poses and impacts. The kit includes the poses and its own Three.js reader.

The score and sound design were sequenced for this film. The orchestral parts include recordings from [VSCO 2 Community Edition](https://versilian-studios.com/vsco-community/), released under [CC0](https://github.com/sgossner/VSCO-2-CE). The [instrument manifest](scripts/score/samples.json) records the source commit, note and Git blob hash of each of the [145 unmodified recordings](film/audio/vsco2). They live outside the web build and the GPU image.

The four early concept sheets were made with ImageGen. [The prompts](docs/visual-prompts.md) document that stage. The storyboard labels those illustrations separately from its 36 frames drawn by the production renderer.
