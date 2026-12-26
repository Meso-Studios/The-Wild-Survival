#!/bin/bash
# sharper colour for the animals you can be (loaded for you alone, on strong devices)
B=/tmp/basisu/bin/basisu; I=/home/claude/build/atex; O=/home/claude/game/public/animals
one(){ $B -ktx2 -mipmap -q 170 -comp_level 1 -no_multithreading $I/${1}_a2k.png -output_file $O/$1.a2.ktx2 >/dev/null; }; export -f one; export B I O
node -e "import('/home/claude/game/src/animals/species.js').then(({SPECIES:S})=>console.log(S.filter(s=>s.play).map(s=>s.id).join('\n')))" | xargs -P2 -I{} bash -c 'one {}'; echo done2k > /tmp/enc2k.log
