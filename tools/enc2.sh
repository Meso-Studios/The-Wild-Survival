cd /home/claude/game; tools/enc_animals.sh > /tmp/enc_an.log 2>&1
B=/tmp/basisu/bin/basisu; I=/home/claude/build/tex; O=/home/claude/game/public/tex; cd $I; l(){ for i in $(seq 0 $2); do printf -- "-file %s%d_%s.png " $1 $i $3; done; }
$B -ktx2 -tex_type 2darray -mipmap -linear -q 235 -comp_level 2 $(l g 7 n) -output_file $O/ground_n.ktx2 >/dev/null; $B -ktx2 -tex_type 2darray -mipmap -linear -q 90 -comp_level 2 $(l p 24 n) -output_file $O/plant_n.ktx2 >/dev/null
echo alldone >> /tmp/enc_an.log
