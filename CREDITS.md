# Stillwater — Asset Credits & Licenses

- **Potato (High-Detail Rigged Orange-and-White Tabby Cat — `public/models/potato_cat.glb`)**:
  - **"Bicolor Cat"** (`https://skfb.ly/oRFuJ`) by **kenchoo**, rebuilt & animated from **"3d modelling my cat: Fripouille"** (`https://skfb.ly/6TKqH`) by **Guillaume Bolis**, licensed under **Creative Commons Attribution 4.0 (CC BY 4.0)**, sourced via the MIT-licensed `dragonforge-dev/game-rick-o-shea` repository.
- The watercolor catalog illustrations in `public/textures/plate.jpg` were created for Stillwater using OpenAI image generation.
- The Shoals and Showpieces fish, their skin patterns and their catalog illustrations are generated in `src/scene/freshwater.ts` using Three.js and Canvas 2D.
- The four original fish bodies were modeled in Blender. To rebuild the body meshes and editable Blender scene, run `blender --background --factory-startup --python sculpt.py -- src/scene` from the project root. The game uses `fishSculpts.ts`. Fins, eyes, invertebrates, plants, hardscape and room geometry use Three.js and GLSL.

## Specimen references

The following photographs guided the original models. They are linked for visual comparison and are not included in the game.

- [Ember Tetra](https://my-fish.org/my-fishothek/hyphessobrycon-amandae-feuertetra/)
- [Pearl Danio](https://aquadiction.world/species-spotlight/pearl-danio/)
- [Pygmy Corydoras](https://fanfishka.ru/akvariumnye-stati/akvariumnye_rybki/1614-koridoras-pigmey.html)
- [Honey Gourami](https://blog.tetra.net/en-en/honey-gourami-trichogaster-chuna/)
- [Ruby Cherry Shrimp](https://www.theshrimpfarm.com/posts/8-beautiful-red-aquarium-shrimp/)
- [Blue Velvet Shrimp](https://www.horizonaquatics.co.uk/products/blue-velvet-shrimp)
- [Honey Ramshorn Snail](https://www.garnelen-guemmer.de/rote-posthornschnecke-planorbella-duryi)
- [Vallisneria](https://www.modernaquarium.com/italian-vallisneria-spiralis-set-of-2-plants/)
- [Java Fern](https://aquariumauxrequins.fr/la-fougere-de-java-microsorum-pteropus/)
- [Anubias Nana](https://fitzfishponds.com/anubias-barteri-nana/)
- [Red Ludwigia](https://www.tropika.it/sommerse.html)
- [Amazon Frogbit](https://www.carousell.ph/p/amazon-frogbit-limnobium-laevigatum-1322123478/)
- [Java Moss](https://www.plantsrescue.com/posts/taxiphyllum-barbieri)

Visual references for the freshwater expansion include [Aquarium Co-Op’s clown killifish guide](https://www.aquariumcoop.com/blogs/aquarium/clown-killifish), [Home of the Rainbowfish’s threadfin profile](https://rainbowfish.angfa.org.au/rainbowfish_species/iriatherina/iriatherina_werneri.html) and [Seriously Fish’s rummy-nose tetra profile](https://www.seriouslyfish.com/species/petitella-bleheri/).
