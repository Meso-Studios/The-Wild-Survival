#!/bin/bash
# KTX2 arrays. Colour is ETC1S (small). Normals are UASTC: ETC1S keeps x and y tied together inside a block, which showed as squares on snow, sand and rock.
B=/tmp/basisu/bin/basisu; I=/home/claude/build/tex; O=/home/claude/game/public/tex; mkdir -p $O; cd $I
l(){ for i in $(seq 0 $2); do printf -- "-file %s%d_%s.png " $1 $i $3; done; }
$B -ktx2 -tex_type 2darray -mipmap -q 235 -comp_level 2 $(l g 7 a) -output_file $O/ground_a.ktx2 >/dev/null &&
$B -ktx2 -tex_type 2darray -mipmap -linear -uastc -uastc_level 1 -uastc_rdo_l 2.5 $(l g 7 n) -output_file $O/ground_n.ktx2 >/dev/null &&
$B -ktx2 -tex_type 2darray -mipmap -q 200 -comp_level 2 $(l p 24 a) -output_file $O/plant_a.ktx2 >/dev/null
# plant normals: half size, a quarter of the memory, still sharper than before
H=$(mktemp -d); python3 -c "
import cv2,sys
for i in range(25): cv2.imwrite(f'{sys.argv[1]}/p{i}_n.png',cv2.resize(cv2.imread(f'p{i}_n.png',-1),(512,512),interpolation=cv2.INTER_AREA))" $H; cd $H
$B -ktx2 -tex_type 2darray -mipmap -linear -uastc -uastc_level 1 -uastc_rdo_l 2.5 $(l p 24 n) -output_file $O/plant_n.ktx2 >/dev/null; rm -r $H
ls -la $O
