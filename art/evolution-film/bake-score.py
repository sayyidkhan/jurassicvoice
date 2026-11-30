"""Bake stereo score masters on macOS. Only the recorded mix is shipped, not the bank."""
import json, re, subprocess as sp, tempfile
from pathlib import Path

here=Path(__file__).resolve().parent
out=here/'score';out.mkdir(exist_ok=True)
with tempfile.TemporaryDirectory() as tmp:
    player=Path(tmp)/'orchestra';raw=Path(tmp)/'mix.caf'
    sp.run(['swiftc',here/'score.swift','-o',player],check=True)
    for i,name in enumerate(('echo-raptor','rexcaldera','vox-aegis')):
        sp.run([player,str(i),raw],check=True)
        eq='highpass=f=36,afade=t=in:d=0.012,afade=t=out:st=7.72:d=0.28'
        measurement=sp.run(['ffmpeg','-i',raw,'-af',eq+',loudnorm=print_format=json','-f','null','-'],capture_output=True,text=True,check=True)
        stats=json.loads(re.search(r'\{\s*"input_i".*?\}',measurement.stderr,re.S)[0])
        # Keep orchestral dynamics. Aim at -17 LUFS without exceeding -2 dBTP.
        gain=min(-17-float(stats['input_i']),-2-float(stats['input_tp']))
        sp.run(['ffmpeg','-y','-loglevel','error','-i',raw,'-af',eq+f',volume={gain:.2f}dB','-t','8','-sample_fmt','s16',out/f'{name}.flac'],check=True)
