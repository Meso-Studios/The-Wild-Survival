#!/bin/bash
# colour + normal/roughness to KTX2; run two at a time
B=/tmp/basisu/bin/basisu; I=/home/claude/build/atex; O=/home/claude/game/public/animals; mkdir -p $O
one(){ s=$1; $B -ktx2 -mipmap -q 210 -comp_level 1 -no_multithreading $I/${s}_a.png -output_file $O/$s.a.ktx2 >/dev/null; $B -ktx2 -mipmap -linear -q 200 -comp_level 1 -no_multithreading $I/${s}_n.png -output_file $O/$s.n.ktx2 >/dev/null; }
export -f one; export B I O
L="$@"; [ -z "$L" ] && L=$(ls $I/*_n.png | xargs -n1 basename | sed 's/_n.png//'); echo $L | tr ' ' '\n' | xargs -P2 -I{} bash -c 'one {}'; du -sh $O
