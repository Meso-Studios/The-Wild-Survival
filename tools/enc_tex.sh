#!/bin/bash
# KTX2 arrays: colour ETC1S, ground normals UASTC
B=/tmp/basisu/bin/basisu; I=/home/claude/build/tex; O=/home/claude/game/public/tex; mkdir -p $O; cd $I
l(){ for i in $(seq 0 $2); do printf -- "-file %s%d_%s.png " $1 $i $3; done; }
$B -ktx2 -tex_type 2darray -mipmap -q 235 -comp_level 2 $(l g 7 a) -output_file $O/ground_a.ktx2 >/dev/null && 
$B -ktx2 -tex_type 2darray -mipmap -linear -uastc -uastc_level 1 -uastc_rdo_l 2.0 $(l g 7 n) -output_file $O/ground_n.ktx2 >/dev/null &&
$B -ktx2 -tex_type 2darray -mipmap -q 200 -comp_level 2 $(l p 24 a) -output_file $O/plant_a.ktx2 >/dev/null &&
$B -ktx2 -tex_type 2darray -mipmap -linear -q 160 -comp_level 2 $(l p 24 n) -output_file $O/plant_n.ktx2 >/dev/null
ls -la $O
