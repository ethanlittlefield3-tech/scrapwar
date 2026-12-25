#!/bin/bash
# Inline three.js, PeerJS and the game into one self-contained index.html
cd "$(dirname "$0")/.."
# a "//" typed into the middle of a line turns the statements after it into words: stop when one is found (tools/remarks.mjs)
node tools/remarks.mjs src tests tools || exit 1
python3 - <<'PY'
s=open('src/shell.html').read()
three=open('node_modules/three/build/three.min.js').read()
peer=open('node_modules/peerjs/dist/peerjs.min.js').read()
# three r128 post-processing (legacy non-module builds that hang off the THREE global)
ex='node_modules/three/examples/js/'
post='\n'.join(open(ex+f).read() for f in ['shaders/CopyShader.js','shaders/LuminosityHighPassShader.js','postprocessing/EffectComposer.js','postprocessing/RenderPass.js','postprocessing/ShaderPass.js','postprocessing/UnrealBloomPass.js'])
game='\n'.join(open('src/'+f).read() for f in ['data.js','audio.js','net.js','world.js','maps.js','mech.js','fx.js','post.js','game.js','spec.js','pad.js','nozoom.js','touch.js','host.js','versus.js','drone.js','draft.js','king.js','hack.js','ui.js'])
game='{\n'+game+'\n}' if False else game
s=s.replace('<script>/*THREE*/</script>','<script>'+three.replace('</script','<\\/script')+'</script>')
s=s.replace('<script>/*POST*/</script>','<script>'+post.replace('</script','<\\/script')+'</script>')
s=s.replace('<script>/*PEER*/</script>','<script>'+peer.replace('</script','<\\/script')+'</script>')
s=s.replace('/*GAME*/',game)
open("index.html","w").write(s)
print(len(s))
PY
