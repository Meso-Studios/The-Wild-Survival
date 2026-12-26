import json,subprocess,sys
M={m['slug']:m for m in json.load(open('/home/claude/ref/mint_catalog.json'))}
S=sys.argv[1:]
for s in S:
    if s not in M: print('MISSING',s,[k for k in M if any(p in k for p in s.split('-')) and M[k]['category'] in('wild-animals','farm-animals','birds')][:8]); continue
    m=M[s]; r=subprocess.run(['curl','-s','-f','-m','90','-o',s+'.glb',m['glbUrl']]); print(s,r.returncode,m['glbBytes']>>10,'K',m['dimensionsMeters'],m['description'][:150])
