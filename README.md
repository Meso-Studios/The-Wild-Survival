# The Wild Survival

An open-world animal survival game that runs in the browser. Pick one of 32 real animals, live with your pack or herd, eat, fight and grow through three stages.

**Play:** https://meso-studios.github.io/The-Wild-Survival/

![Wolves closing on an elk](public/cover.jpg)

| | |
|---|---|
| ![Apex lion in the Sahara](docs/sahara.jpg) | ![Jaguar in the Jungle](docs/jungle.jpg) |
| ![Snow leopard in the Snowbound](docs/snowbound.jpg) | ![Elk herd in the Forest](docs/forest.jpg) |

All pictures are taken in the game.

## The rules of the wild

- **Two kinds of life.** 16 predators and 16 prey, four of each in every land. Another 25 species live around you and cannot be played.
- **Packs and herds.** You start with your own. Call them and they fight what you fight. If you die, you can live on as one of them.
- **Who may fight.** Predators may fight anything. Prey may not hurt prey, unless they are at least 1.45 times its size or were attacked first. Predators of equal size attack each other inside 11 feet.
- **Three stages.** Young is the base form. Prime is larger, stronger and a little faster. Apex is 1.8 times the size, 1.6 times the speed, with 1.45 times the health.
- **Bodies matter.** Wounds stay on the hide, bleed, leave trails and slow you down. A hurt leg limps. Bodies fall as ragdolls and can be fed on.

| | Predators | Prey | Others |
|---|---|---|---|
| **Forest** | Gray Wolf, Grizzly Bear, Mountain Lion, Iberian Lynx | Elk, Moose, American Bison, Wild Boar | Red Fox, European Badger, Coyote, Roe Deer, White-tailed Deer, Raccoon |
| **Snowbound** | Polar Bear, Snow Leopard, Arctic Wolf, Siberian Tiger | Musk Ox, Reindeer, Dall Sheep, Mountain Goat | Canada Lynx, Wolverine, Stoat, Wild Yak, Saiga, Argali |
| **Jungle** | Bengal Tiger, Jaguar, Black Caiman, Dhole | Malayan Tapir, Gaur, Mountain Gorilla, Axis Deer | Ocelot, Komodo Dragon, Clouded Leopard, Giant Anteater, Okapi, Muntjac |
| **Sahara** | African Lion, Cheetah, Spotted Hyena, African Wild Dog | African Elephant, Black Rhinoceros, Scimitar Oryx, Dromedary Camel | Fennec Fox, Golden Jackal, Caracal, Warthog, Giraffe, Plains Zebra, Thomson's Gazelle |

## Controls

| | Keyboard and mouse | Controller | Touch |
|---|---|---|---|
| Move / look | WASD / mouse | Sticks | Drag left / right side |
| Run | Shift | Press left stick | Push the stick far, or the arrows |
| Stalk | C | B | Eye |
| Jump | Space | A | Up arrow |
| Quick, heavy, signature strike | Left click, right click, R | RT, RB, LT | Claw, jaw, star |
| Eat, drink, graze | Hold E | Hold X | Hold Eat |
| Call the pack | F | Y | Horn |
| Lock on / sense | Q / V | Press right stick / LB | Ring / drop |
| Map / instincts / pause | M / Tab / Esc | View / D-pad up / Menu | Top right |

On an iPhone, use *Share, Add to Home Screen* to play without the browser bars.

## How it is made

- **World.** 4 km across, built on your device at load: noise, simulated rain erosion, rivers and lakes that follow the slope, then four climates. Ground is a distance-based mesh; grass grows on the GPU; trees drop to baked cards far away.
- **Light.** Own HDR pipeline on three.js and WebGL 2: physical sky, cascaded shadows, soft light through leaves, bloom, sun shafts, depth of field, ambient occlusion, filmic tone.
- **Animals.** Each model was cleaned, given a 36-bone skeleton, three detail levels, fur shells, a real mouth with teeth, muscle growth per stage and painted coats. Gaits lock feet to the ground. All 67 strikes are keyed by hand. Death is a physics ragdoll.
- **Sound.** Every call, step, bite and gust is made in code from a throat model (vocal folds and vocal tract, scaled by body weight) and small physical models. No animal recordings are used. The music was written for the game and rendered from orchestral samples.
- **Speed.** Render scale moves to hold frame rate, art does not change. Phones aim for 40 fps on Ultra. You can turn on a frame counter in Settings.

## Run it yourself

```bash
npm install
npm run dev      # http://127.0.0.1:5173
npm run build    # writes dist/
```

`?q=low|medium|high|ultra` forces a graphics level and `?seed=123` builds a different land.

`tools/` holds the asset pipeline (rigging, coats, tree building, texture packing, music). It expects the raw source files, which are not in this repository.

## Credits

See [CREDITS.md](CREDITS.md). Code is under the [MIT License](LICENSE).
