"""Bake the painted key poses as local, seekable 2D motion plates. Pillow + ffmpeg."""
from pathlib import Path
from math import sin, cos, exp, pi, tanh
import array, random, subprocess, wave
from PIL import Image

assets = Path(__file__).parent / 'assets'
fps = 30
# Mesh handles in normalized image coordinates: center, radius, travel (pixels), phase.
# Each pose has different fixed contact points; don't move the whole drawing as one card.
shots = {
 'pip': (1.3, [(0.54,.42,.17,-3,-5,.1),(.53,.71,.13,1,-2,0)]),
 'echo': (2.4, [(.33,.25,.20,-11,-8,.15),(.50,.52,.26,-5,-10,0),(.81,.31,.18,6,12,.55),(.46,.85,.13,-8,4,.3)]),
 'crouch': (1.5, [(.56,.43,.19,9,12,0),(.41,.33,.17,0,-10,.38),(.73,.75,.11,11,9,.45)]),
 'impact': (1.2, [(.52,.37,.19,8,-14,.16),(.26,.64,.16,-11,17,0),(.76,.60,.16,8,11,.23)]),
 'rex': (2.1, [(.67,.46,.18,7,-14,.2),(.68,.67,.13,4,12,0),(.38,.38,.21,1,-8,.48)]),
 'unfold': (1.7, [(.34,.26,.23,-13,-23,.25),(.70,.40,.15,9,-14,.1),(.69,.62,.12,8,-10,.4)]),
 'catch': (1.1, [(.34,.55,.23,-17,-10,.2),(.75,.19,.16,12,-19,.4),(.65,.35,.1,4,-4,0)]),
 'vox': (2.7, [(.75,.25,.19,10,-9,.1),(.27,.28,.14,-9,-7,.3),(.39,.34,.12,-2,-4,.1),(.73,.73,.20,-4,-4,0)]),
}

def paint(name, seconds, handles):
    im=Image.open(assets/f'{name}.png').convert('RGB'); w,h=im.size
    # Include exact image edges in the grid and pin them in place.
    xs=[*range(0,w,26),w]; ys=[*range(0,h,26),h]; influences={}
    for x in xs:
        for y in ys:
            pin=min(1,x/25,y/25,(w-x)/25,(h-y)/25)
            influences[x,y]=[pin*exp(-3*((x/w-cx)**2+(y/h-cy)**2)/r**2) for cx,cy,r,*_ in handles]
    cells=[(x,y,u,v) for x,u in zip(xs,xs[1:]) for y,v in zip(ys,ys[1:])]
    with subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{w}x{h}','-r',str(fps),'-i','-','-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-c:v','libx264','-preset','fast','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart',assets/f'{name}.mp4'],stdin=subprocess.PIPE) as proc:
        for n in range(round(seconds*fps)):
            t=n/(seconds*fps-1)
            # Crouch, drive, then settle with diminishing follow-through.
            def act(offset):
                q=max(0,min(1,(t-offset*.32)/(1-offset*.32)))
                return .25*sin(q*2*pi) - (1-cos(pi*q))*.52 - .18*sin(q*4*pi)*sin(q*pi)
            mx=[dx*act(ph) for _,_,_,dx,dy,ph in handles]; my=[dy*act(ph) for _,_,_,dx,dy,ph in handles]
            pt={(x,y):(x+sum(a*b for a,b in zip(weights,mx)),y+sum(a*b for a,b in zip(weights,my))) for (x,y),weights in influences.items()}
            mesh=[((x,y,u,v),pt[x,y]+pt[x,v]+pt[u,v]+pt[u,y]) for x,y,u,v in cells]
            proc.stdin.write(im.transform(im.size,Image.Transform.MESH,mesh,Image.Resampling.BICUBIC).tobytes())
        proc.stdin.close()
        if proc.wait(): raise RuntimeError(name)

def score():
    sr=24000; mix=[0.]*(14*sr); rng=random.Random(42)
    def note(at,dur,f,end,amp,metal=0,noise=0):
        ph=lp=0.; length=int(sr*dur)
        for i in range(length):
            k=int(at*sr)+i
            if k>=len(mix): break
            u=i/length; ph+=2*pi*f*(end/f)**u/sr
            lp=.87*lp+.13*rng.uniform(-1,1)
            env=min(1,i/(sr*.014))*exp(-u*2.8)*min(1,(1-u)*12)
            mix[k]+=amp*env*(sin(ph)+metal*.45*sin(2.71*ph)+noise*lp)
    # Pip's two-note call is heard in each body: chirp, low furnace, metal harmonic.
    for at,base,amp in [(.24,620,.14),(1.47,310,.12),(3.76,155,.15),(6.46,77.5,.21),(11.48,310,.15)]:
        for off,mul in [(0,1),(.24,1.5)]: note(at+off,.55,base*mul,base*mul*1.06,amp,.45)
    for at in (3.7,5.2,6.4,8.5): note(at,1.1,105,32,.35,.32,2.8)
    for at in (8.76,8.98,9.18,10.2): note(at,.58,420,210,.14,1.7,1.8)
    for f in (155,232.5,310,387.5):note(11.3,2.65,f,f,.10,.6)
    with wave.open(str(assets/'resonance.wav'),'wb') as out:
        out.setparams((1,2,sr,0,'NONE','not compressed'));out.writeframes(array.array('h',(int(28000*tanh(s)) for s in mix)).tobytes())

if __name__=='__main__':
    for name,(duration,handles) in shots.items():paint(name,duration,handles)
    score()
