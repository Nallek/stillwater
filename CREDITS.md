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

## Wild Gardens

The ten fish in Rivers and Jewels use original parametric meshes and painted Canvas textures. The garden foliage, stonework and sketchbook illustrations are generated in Three.js and SVG. No reference photos are shipped in the game.

Visual references include [NIWA’s livebearer guide](https://niwa.co.nz/sites/default/files/sites/default/files/key_to_livebearing_fish_species.pdf), [Marbled Hatchetfish](https://www.fws.gov/sites/default/files/documents/Ecological-Risk-Screening-Summary-Marbled-Hatchetfish.pdf), [German Blue Ram](https://www.aquariumcoop.com/blogs/aquarium/ram-cichlid-care-guide), [Tiger Barb](https://www.seriouslyfish.com/species/puntigrus-tetrazona/), [Tiger Lotus](https://tropica.com/products/nymphaea-lotus) and [Cryptocoryne wendtii](https://tropica.com/products/cryptocoryne-wendtii-tropica-109e).

## Tidal Gardens

The marine meshes, canvas markings and illustrations were drawn procedurally for Stillwater. Visual and natural history references include [Monterey Bay Aquarium’s clownfish](https://www.montereybayaquarium.org/animals-the-ocean/animals-a-to-z/clownfish) and [giant clam](https://www.montereybayaquarium.org/animals-the-ocean/animals-a-to-z/giant-clam), [Waikīkī Aquarium’s bubble-tip anemone](https://www.waikikiaquarium.org/experience/animal-guide/invertebrates/anemones/bubble-tip-anemone/), [Georgia Aquarium’s Banggai cardinalfish](https://www.georgiaaquarium.org/animal/banggai-cardinalfish/) and [Florida Museum’s reef guide](https://www.floridamuseum.ufl.edu/southflorida/habitats/corals/). Salinity, stocking, lighting and current are simplified gameplay systems.

## Little Wonders

The models, eye surfaces, animations and field illustrations are original procedural artwork. The game takes liberties with animal size, cohabitation, movement, feeding and life cycles. Its exhibits are imaginary.

Natural history and visual references include the Aquarium of the Pacific’s [Pacific seahorse](https://www.aquariumofpacific.org/onlinelearningcenter/species/pacific_seahorse), Smithsonian Ocean’s [pygmy seahorse](https://ocean.si.edu/ocean-life/fish/eye-eye-pygmy-seahorse) and [cephalopod pupils](https://ocean.si.edu/ocean-life/invertebrates/octopus-eyes), Georgia Aquarium’s [moon jelly](https://www.georgiaaquarium.org/animal/moon-jelly/) and Monterey Bay Aquarium’s [spotted jelly](https://www.montereybayaquarium.org/animals-the-ocean/animals-a-to-z/spotted-jelly), [black sea nettle](https://www.montereybayaquarium.org/animals-the-ocean/animals-a-to-z/black-sea-nettle), [bat star](https://www.montereybayaquarium.org/animals-the-ocean/animals-a-to-z/bat-star), [flamboyant cuttlefish](https://www.montereybayaquarium.org/animals-the-ocean/animals-a-to-z/flamboyant-cuttlefish) and [peacock mantis shrimp](https://www.montereybayaquarium.org/animals-the-ocean/animals-a-to-z/peacock-mantis-shrimp).

The remaining shoreline studies draw on the Okinawa Churaumi Aquarium’s [blue sea star](https://churaumi.okinawa/sp/en/fishbook/00000002/), Galapagos Conservation Trust’s [Sally Lightfoot crab](https://galapagosconservation.org.uk/species/sally-lightfoot-crab/), Solitary Islands Underwater Research Group’s [boxer crab](https://www.surg.org.au/species/lybia-tessellata-latreille-1812/) and National Geographic Education’s [sea bunny](https://blog.education.nationalgeographic.org/2015/07/27/deep-sea-pokemon/).

## Ocean halls

The articulated meshes, skin patterns, ink studies and exhibits are original procedural artwork. Volumes, compatible residents and swimming ranges are designed for play.

The shark studies use Georgia Aquarium’s [whale shark](https://www.georgiaaquarium.org/animal/whale-shark/) and [blacktip reef shark](https://www.georgiaaquarium.org/animal/blacktip-reef-shark/) references and the Aquarium of the Pacific’s [scalloped hammerhead](https://www.aquariumofpacific.org/press/info/new_scalloped_hammerhead_shark_now_on_view/newsroom). The rays draw on Georgia Aquarium’s [southern stingray](https://www.georgiaaquarium.org/animal/southern-stingray/) and [spotted eagle ray](https://www.georgiaaquarium.org/animal/spotted-eagle-ray/), and Florida Museum’s [bluespotted ribbontail ray](https://www.floridamuseum.ufl.edu/discover-fish/species-profiles/bluespotted-ribbontail-ray/).

The den studies use Monterey Bay Aquarium’s [giant Pacific octopus](https://www.montereybayaquarium.org/wallpaper/giant-pacific-octopus-wallpaper), Aquarium of the Pacific’s [greater blue-ringed octopus](https://www.aquariumofpacific.org/onlinelearningcenter/species/greater_blue_ringed_octopus1), Georgia Aquarium’s [green moray](https://www.georgiaaquarium.org/animal/green-moray-eel/), and Fishes of Australia’s [zebra moray](https://fishesofaustralia.net.au/home/species/4295).

## Behaviour and optics

The new routines compress feeding, rest and swimming into aquarium time. The [Australian Museum](https://australian.museum/learn/animals/fishes/spotted-garden-eel-heteroconger-hassi-klausewitz-eibl-eibesfeldt-1959/) and [Monterey Bay Aquarium](https://www.montereybayaquarium.org/animals-the-ocean/animals-a-to-z/garden-eels) informed the garden eels’ markings, burrows and feeding posture. The morays’ breathing and sheltering draw on the [National Aquarium’s green moray profile](https://aqua.org/explore/animals/green-moray-eel).

The Florida Museum profiles for the [southern stingray](https://www.floridamuseum.ufl.edu/discover-fish/species-profiles/southern-stingray/) and [spotted eagle ray](https://www.floridamuseum.ufl.edu/discover-fish/species-profiles/spotted-eagle-ray/) inspired bottom searches and open-water glides. Aquarium of the Pacific references include [flamboyant cuttlefish](https://www.aquariumofpacific.org/onlinelearningcenter/species/flamboyant_cuttlefish), [lagoon jellies](https://www.aquariumofpacific.org/onlinelearningcenter/species/spotted_lagoon_jelly), [cleaner shrimp](https://www.aquariumofpacific.org/onlinelearningcenter/species/pacific_cleaner_shrimp), [yellow tangs](https://www.aquariumofpacific.org/onlinelearningcenter/species/yellow_tang) and [mandarinfish](https://www.aquariumofpacific.org/onlinelearningcenter/species/mandarin_goby).

The freshwater routines draw on the Seriously Fish profiles for [clown killifish](https://www.seriouslyfish.com/species/epiplatys-annulatus) and [pygmy corys](https://www.seriouslyfish.com/species/gastrodermus-pygmaeus/). For cephalopod eye anatomy see [The Eye of the Common Octopus](https://www.frontiersin.org/journals/physiology/articles/10.3389/fphys.2019.01637/full). All meshes, iris fibres, pigments and animations are procedural.

Additional field notes draw on the Florida Museum’s [scalloped hammerhead](https://www.floridamuseum.ufl.edu/discover-fish/species-profiles/scalloped-hammerhead/), Monterey Bay Aquarium’s [zebra moray](https://www.montereybayaquarium.org/animals-the-ocean/animals-a-to-z/zebra-moray), [blue tang](https://www.montereybayaquarium.org/animals-the-ocean/animals-a-to-z/blue-tang), [clownfish](https://www.montereybayaquarium.org/animals-the-ocean/animals-a-to-z/clownfish) and [giant clam](https://www.montereybayaquarium.org/animals-the-ocean/animals-a-to-z/giant-clam), [NOAA’s coral tutorial](https://oceanservice.noaa.gov/education/tutorial_corals/coral01_intro.html) and Seriously Fish’s profiles of the [ram](https://www.seriouslyfish.com/species/mikrogeophagus-ramirezi), [red-tailed black shark](https://www.seriouslyfish.com/species/epalzeorhynchos-bicolor), [honey gourami](https://www.seriouslyfish.com/species/trichogaster-chuna) and [marbled hatchetfish](https://www.seriouslyfish.com/species/carnegiella-strigata/).
