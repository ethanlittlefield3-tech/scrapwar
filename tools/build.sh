#!/bin/bash
# Inline three.js, PeerJS and the game into one self-contained index.html
cd "$(dirname "$0")/.."
python3 - <<'PY'
s=open('src/shell.html').read()
three=open('node_modules/three/build/three.min.js').read()
peer=open('node_modules/peerjs/dist/peerjs.min.js').read()
game='\n'.join(open('src/'+f).read() for f in ['data.js','audio.js','net.js','world.js','mech.js','fx.js','game.js','host.js','ui.js'])
game='{\n'+game+'\n}' if False else game
s=s.replace('<script>/*THREE*/</script>','<script>'+three.replace('</script','<\\/script')+'</script>')
s=s.replace('<script>/*PEER*/</script>','<script>'+peer.replace('</script','<\\/script')+'</script>')
s=s.replace('/*GAME*/',game)
open("index.html","w").write(s)
print(len(s))
PY
