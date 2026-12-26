# The Wild Survival

An open-world animal survival game that runs in the browser. Pick one of 40 real animals, on foot or on the wing, live with your pack, herd or flock, eat, fight and grow through three stages.

**Play:** https://meso-studios.github.io/The-Wild-Survival/

![Wolves closing on an elk](public/cover.jpg)

| | |
|---|---|
| ![Golden eagles over a river](docs/eagle.jpg) | ![Flamingos at an oasis](docs/flamingo.jpg) |
| ![Leopards in a cave pool](docs/cave.jpg) | ![Scarlet macaws in the canopy](docs/jungle.jpg) |
| ![Apex lion in the Sahara](docs/sahara.jpg) | ![Elk herd in the Forest](docs/forest.jpg) |

All pictures are taken in the game.

## The rules of the wild

- **Two kinds of life.** 20 predators and 20 prey across four lands and the caves under them. Another 38 species live around you and cannot be played.
- **A land that lives without you.** About 480 packs, herds and flocks roam the whole map, hunt and have young while you are elsewhere. The round map in the corner shows who is near; the big map shows them all.
- **Wings.** Birds fly on lift, drag and weight. Climb, glide, bank, and drop on prey from above.
- **Caves.** Twelve caves cut into the hills, with halls, pools, dripstone and their own animals. Big bodies do not fit.
- **Packs and herds.** You start with your own. Call them and they fight what you fight. If you die, you can live on as one of them.
- **Who may fight.** Predators may fight anything. Prey may not hurt prey, unless they are at least 1.45 times its size or were attacked first. Predators of equal size attack each other inside 11 feet.
- **Three stages.** Young is the base form. Prime is larger, stronger and a little faster. Apex is 1.8 times the size, 1.6 times the speed, with 1.45 times the health.
- **Bodies matter.** Blows carry weight and speed: a heavy hit staggers or knocks down, jaws hold on until shaken off. Wounds stay on the hide, bleed, leave trails and slow you down. A hurt leg limps. Bodies fall as ragdolls and can be fed on.

| | Predators | Prey | Others |
|---|---|---|---|
| **Forest** | Gray Wolf, Grizzly Bear, Mountain Lion, Iberian Lynx, Golden Eagle | Elk, Moose, American Bison, Wild Boar | Red Fox, European Badger, Coyote, Roe Deer, White-tailed Deer, Raccoon, Brown Hare, Common Raven, Barn Swallow |
| **Snowbound** | Polar Bear, Snow Leopard, Arctic Wolf, Siberian Tiger, Snowy Owl | Musk Ox, Reindeer, Dall Sheep, Mountain Goat | Canada Lynx, Wolverine, Stoat, Wild Yak, Saiga, Argali, Arctic Hare, Canada Goose |
| **Jungle** | Bengal Tiger, Jaguar, Black Caiman, Dhole | Malayan Tapir, Gaur, Mountain Gorilla, Axis Deer, Scarlet Macaw | Ocelot, Komodo Dragon, Clouded Leopard, Giant Anteater, Okapi, Muntjac, Harpy Eagle, Toco Toucan |
| **Sahara** | African Lion, Cheetah, Spotted Hyena, African Wild Dog | African Elephant, Black Rhinoceros, Scimitar Oryx, Dromedary Camel, Greater Flamingo | Fennec Fox, Golden Jackal, Caracal, Warthog, Giraffe, Plains Zebra, Thomson's Gazelle, Griffon Vulture |
| **Caves** | Leopard, Striped Hyena | Porcupine, Barbary Sheep | Black Bear, European Wildcat, Chamois, Fire Salamander, Brown Bat |

## Controls

| | Keyboard and mouse | Controller | Touch |
|---|---|---|---|
| Move / look | WASD / mouse | Sticks | Drag left / right side |
| Run | Shift | Press left stick | Push the stick far, or the arrows |
| Stalk (in the air: tuck and dive) | C | B | Eye |
| Jump (birds: take wing, hold to climb) | Space | A | Up arrow |
| Quick, heavy, signature strike | Left click, right click, R | RT, RB, LT | Claw, jaw, star |
| Eat, drink, graze | Hold E | Hold X | Hold Eat |
| Call the pack | F | Y | Horn |
| Lock on / sense | Q / V | Press right stick / LB | Ring / drop |
| Map / instincts / pause | M / Tab / Esc | View / D-pad up / Menu | Top right |

**Flying.** Press jump to take off. You fly where you look: look up to climb, down to dive. Let go of the stick low over the ground to land. If something bites and holds you, press jump or strike to shake free.

**On a Mac.** Two fingers on the trackpad turn the view and a pinch zooms. A two-finger click is the heavy strike. The menu page *Mac app* puts the game in the Dock with its own window (Chrome and Edge: *Add to the Dock*; Safari: *File, Add to Dock*) and can keep all files on the Mac, so it also plays with no internet. It is the same browser game: nothing to unpack, nothing to sign.

On an iPhone, use *Share, Add to Home Screen* to play without the browser bars.

## How it is made

- **World.** 4 km across, built on your device at load: noise, simulated rain erosion, rivers and lakes that follow the slope, then four climates and caves carved as real 3D rock. Ground is a distance-based mesh; grass grows on the GPU; trees drop to baked cards far away.
- **Light.** Own HDR pipeline on three.js and WebGL 2: physical sky, volume clouds painted a small tile per frame, cascaded shadows, soft light through leaves, bloom, sun shafts, depth of field, ambient occlusion, filmic tone.
- **Animals.** Each model was cleaned, given a 36-bone skeleton, three detail levels, fur shells, a real mouth with teeth, muscle growth per stage and painted coats. Stride rate and gait changes follow measured laws for body weight, speed builds up from push-off force, and feet lock to the ground. Birds have feathered wings built feather by feather. All 78 strikes are keyed by hand. Death is a physics ragdoll.
- **Sound.** Every call, step, bite and gust is made in code from a throat model (vocal folds and vocal tract, scaled by body weight) and small physical models. No animal recordings are used. The music was written for the game and rendered from orchestral samples.
- **Speed.** Render scale moves to hold frame rate, art does not change. Phones aim for 40 fps on Ultra. Macs aim for 50 and treat 40 as the floor: packed HDR, a ceiling on pixels, and a second gear that thins far detail only when the render scale is not enough. Textures leave main memory once they are on the graphics chip, and species you left behind are unloaded, so memory stays level in a long life. You can turn on a frame counter in Settings.

## Run it yourself

```bash
npm install
npm run dev      # http://127.0.0.1:5173
npm run build    # writes dist/
```

`?q=low|medium|high|ultra` forces a graphics level and `?seed=123` builds a different land. `?mac` turns on the Mac mode on any desktop.

`tools/` holds the asset pipeline (rigging, coats, tree building, texture packing, music). It expects the raw source files, which are not in this repository.

## Credits

See [CREDITS.md](CREDITS.md). Code is under the [MIT License](LICENSE).
