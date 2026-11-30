"""Render independent in-game evolution ceremonies (Python, numpy, opencv, Pillow, FFmpeg).

Each FORM owns one turnaround. Every clip finishes on the identical character drawing,
angle, scale and footline on which the following clip begins. No network at build time.
"""
import math, subprocess, sys
from pathlib import Path
import cv2 as cv
import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE=Path(__file__).resolve().parent
OUT=HERE.parents[1]/'dist/assets/evolution'
W,H,FPS=960,540,30
# Reviewed atlas indices in angular order: front, right-front, right, right-rear,
# back, left-rear, left, left-front. Only symmetric creatures can use mirrored views.
FORMS={
 'pip':('Pip',.80,[0,1,2,5,4,3,2,1],{2,7}),
 'echo':('Echo Raptor',1.00,[0,1,2,5,4,3,2,1],{1,2}),
 'rex':('Rexcaldera',1.05,[0,1,2,3,4,3,2,1],{1,2,3}),
 'vox':('Vox Aegis',1.08,[0,1,2,5,4,3,2,1],{1,2}),
}
STEPS={
 'echo-raptor':('pip','echo',(52,146,155)),
 'rexcaldera':('echo','rex',(163,61,43)),
 'vox-aegis':('rex','vox',(117,108,170)),
}
DURATION=8.0
def ease(x):
    x=np.clip(x,0,1);return x*x*(3-2*x)
def ramp(t,a,b):return ease((t-a)/(b-a))

def poses(form):
    _,scale,order,flipped=FORMS[form]
    sheet=cv.imread(str(HERE/'turnarounds'/f'{form}.png'),cv.IMREAD_UNCHANGED)
    b,g,r=sheet[:,:,:3].astype('float32').transpose(2,0,1)
    matte=np.clip((34-(np.minimum(r,b)-g))/24,0,1)*sheet[:,:,3]/255
    _,regions,stats,_=cv.connectedComponentsWithStats((matte>.16).astype('uint8'))
    objects=[(i,*s[:4]) for i,s in enumerate(stats[1:],1) if s[4]>1300 and s[2]<sheet.shape[1]*.4]
    objects.sort(key=lambda z:z[2]+z[4]/2)
    ordered=[]
    for j in range(0,len(objects),4):ordered+=sorted(objects[j:j+4],key=lambda z:z[1])
    assert len(ordered)==8,f'Unexpected {form} atlas: {len(ordered)} bodies'
    result=[]
    for angle,idx in enumerate(order):
        region,x,y,w,h=ordered[idx]; win=np.s_[y:y+h,x:x+w]
        fg=sheet[win][:,:,:3][:,:,::-1].copy();alpha=matte[win]*(regions[win]==region)
        # Remove residual magenta spill on feather tips before premultiplication.
        spill=np.maximum(0,np.minimum(fg[:,:,0],fg[:,:,2]).astype(float)-fg[:,:,1]-12)*.85
        for ch in [0,2]:fg[:,:,ch]=np.clip(fg[:,:,ch]-spill,0,255)
        rgba=np.dstack((fg*alpha[:,:,None],255*alpha)).astype('uint8')
        if angle in flipped:rgba=cv.flip(rgba,1)
        s=scale*300/h;cw,ch=round(w*s),round(h*s)
        resized=cv.resize(rgba,(cw,ch),interpolation=cv.INTER_CUBIC)
        # Rotate about the mass of the torso rather than the midpoint of a long tail.
        moments=cv.moments(resized[:,:,3]);left=int(320-moments['m10']/moments['m00']);left=max(0,min(640-cw,left))
        cel=np.zeros((386,640,4),np.uint8);cel[363-ch:363,left:left+cw]=resized
        result.append(cel)
    return result

def field(img):return cv.addWeighted(cv.cvtColor(img[:,:,:3],cv.COLOR_RGB2GRAY),.75,img[:,:,3],.25,0)
def sample(cels,flows,pos,grid):
    i=min(len(cels)-2,int(pos));u=float(pos-i)
    # Bidirectional tracking keeps claws and feather tips moving through redraws.
    f,b=flows[i];a=cv.remap(cels[i],grid-u*f,None,cv.INTER_LINEAR);z=cv.remap(cels[i+1],grid-(1-u)*b,None,cv.INTER_LINEAR)
    return cv.addWeighted(a,1-u,z,u,0)

def font(size):
    for name in ['/System/Library/Fonts/Supplemental/Georgia Bold Italic.ttf','DejaVuSerif-BoldItalic.ttf']:
        try:return ImageFont.truetype(name,size)
        except OSError:pass
    return ImageFont.load_default(size=size)

def title(name,detail):
    layer=Image.new('RGBA',(W,118));pen=ImageDraw.Draw(layer)
    pen.text((W//2,19),detail,anchor='mm',font=font(16),fill='#ffda8a',stroke_width=1,stroke_fill='#192733')
    pen.text((W//2,65),name.upper(),anchor='mm',font=font(53),fill='#fff5dd',stroke_width=2,stroke_fill='#1b242e')
    return np.asarray(layer)

def silhouette(cel):
    mask=np.uint8(cel[:,:,3]>110)
    return cv.distanceTransform(mask,cv.DIST_L2,5)-cv.distanceTransform(1-mask,cv.DIST_L2,5)

def render(slug):
    before,after,tint=STEPS[slug];dur=DURATION;stage=list(STEPS).index(slug)
    old,new=FORMS[before][0],FORMS[after][0];gold=(255,209,125)
    cels=poses(before);cels.append(cels[0]);destination=poses(after)[1]
    flow=cv.DISOpticalFlow_create(cv.DISOPTICAL_FLOW_PRESET_MEDIUM)
    gray=list(map(field,cels));flows=[(flow.calc(a,b,None),flow.calc(b,a,None)) for a,b in zip(gray,gray[1:])]
    src_sdf,dst_sdf=silhouette(cels[1]),silhouette(destination)
    grid=np.indices(cels[0].shape[:2],dtype='float32')[::-1].transpose(1,2,0).copy()
    yy,xx=np.mgrid[0:H,0:W];rad=np.hypot((xx-490)/560,(yy-270)/340);ang=np.arctan2(yy-270,xx-490)
    lightfield=(np.exp(-rad**2*2)*.34)[:,:,None];oldTint=((144,105,54),STEPS['echo-raptor'][2],STEPS['rexcaldera'][2])[stage]
    rng=np.random.default_rng(73);stars=rng.uniform(0,1,(120,4));hero=title(new,'R A P T O R   Z E R O');opening=title(old,'R A P T O R   Z E R O')
    cx,cy=np.meshgrid(np.arange(640),np.arange(386)); tau=math.tau
    with (HERE/'score'/f'{slug}.flac').open('rb') as score:
        cmd=['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-i',score.name,'-c:v','libx264','-preset','fast','-crf','18','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart',str(OUT/f'{slug}.mp4')]
        with subprocess.Popen(cmd,stdin=subprocess.PIPE) as pipe:
            for n in range(round(FPS*dur)):
                t=n/FPS;q=n/(round(FPS*dur)-1)
                orbit=float(ramp(q,.055,.49));pull=float(ramp(q,.33,.54));push=float(ramp(q,.638,.795));settle=float(ramp(q,.805,.945))
                zoom=1-.55*pull+1.22*push-.67*settle
                charge=float(ramp(q,.38,.56)*(1-ramp(q,.66,.82)));morph=float(ramp(q,.55,.665));lightup=float(ramp(q,.49,.555)*(1-ramp(q,.664,.741)))
                # Start and finish at exactly the same framing. Stage, glyphs and stars
                # move with the camera, not with the sprite's bounding rectangle.
                spin=orbit*tau;pos=(1+orbit*8)%8
                # Track the chest during the push-in so the face stays in frame.
                foot=408+(zoom-1)*(285 if zoom>1 else 120);centerY=foot-155*zoom
                color=(1-morph)*np.array(oldTint)+morph*np.array(tint);base=np.array([4,7,17])+lightfield*color
                rays=np.maximum(0,np.cos(ang*31+spin+np.sin(ang*9)*1.7))**7
                disc=((xx-480)/(190*zoom))**2+((yy-foot)/(23*zoom))**2
                pool=(np.exp(-disc*1.8)*(.45+.45*charge)+np.exp(-disc*.23)*.10)
                bg=np.clip(base+(pool[:,:,None]*np.array([188,215,231]))+(rays*rad*(.035+.18*charge))[:,:,None]*color,0,255).astype('uint8')
                for a,z,off,sz in stars:
                    theta=tau*a-spin;dep=1.3+.45*math.cos(theta);dx=math.sin(theta)*(390+420*z)*zoom/dep;dy=(off-.5)*950*zoom/dep
                    cv.circle(bg,(round(480+dx),round(252+dy)),1+int(sz>.87),tuple(int(v*(.19+.48*sz)) for v in gold),-1,cv.LINE_AA)
                # Text lives on two cylindrical orbits, like the rotating data field
                # in the reference. Strong depth/parallax makes the actual back view readable.
                for row in (0,1):
                    for j in range(11):
                        theta=tau*j/11-spin+row*.31;z=math.cos(theta)
                        if z<-.08:continue
                        dep=1.07+.52*z; tx=round(480+math.sin(theta)*730*zoom/dep);ty=round(254+(-216 if not row else 142)*zoom/dep)
                        label=(new if morph>.5 else old).upper();scale=(.43+.31*(1-z))*zoom
                        tw=cv.getTextSize(label,cv.FONT_HERSHEY_DUPLEX,scale,1)[0][0]
                        cv.putText(bg,label,(tx-tw//2,ty),cv.FONT_HERSHEY_DUPLEX,scale,tuple(int((v+90)*(.23+.12*(1-z))) for v in color),1,cv.LINE_AA)
                if q<.55:cel=cels[1] if orbit in (0.,1.) else sample(cels,flows,pos,grid)
                elif q>.665:cel=destination
                else:
                    # Morph the exterior mesh in light rather than cross-dissolving two
                    # painted bodies. Lead with feet for armor, shoulders for the knight.
                    lead=((cy/386-.48)*(.54 if stage==1 else -.34)+(cx/640-.5)*.10)
                    local=np.clip(morph+lead*math.sin(math.pi*morph),0,1)
                    mask=np.clip(src_sdf*(1-local)+dst_sdf*local+.5,0,1)*255
                    cel=np.empty_like(destination);cel[:,:,:3]=mask[:,:,None];cel[:,:,3]=mask
                fg=cv.warpAffine(cel,np.float32([[zoom,0,480-320*zoom],[0,zoom,foot-363*zoom]]),(W,H));alpha=fg[:,:,3:4].astype('float32')/255
                aura=cv.GaussianBlur(alpha[:,:,0],(0,0),12)[:,:,None]*(.07+lightup*.9)
                light=np.clip(bg.astype('float32')+aura*np.array(gold),0,255)
                rgb=fg[:,:,:3]*(1-lightup)+alpha*np.array([255,244,202])*lightup
                im=np.clip(light*(1-alpha)+rgb,0,255).astype('uint8')
                if charge>.01:
                    # Converging sparks first, then a single expanding pulse as the new
                    # silhouette locks. Keep the center readable and avoid repeated flashes.
                    for a,z,off,sz in stars[::2]:
                        phase=(off+t*.65)%1;radius=(1-phase)*(290+90*z)*zoom;theta=tau*a+phase*.55
                        dx=radius*math.cos(theta);dy=radius*math.sin(theta)
                        cv.line(im,(int(480+dx),int(centerY+dy)),(int(480+dx*1.12),int(centerY+dy*1.12)),tuple(int(v*charge*phase*.85) for v in gold),1,cv.LINE_AA)
                if q<.17 or q>.815:
                    tag=opening if q<.17 else hero;v=float(1-ramp(q,.08,.17)) if q<.17 else float(ramp(q,.815,.87))
                    y0=415+int((1-v)*14);aa=v*tag[:,:,3:4]/255;roi=im[y0:y0+118];l=len(roi);roi[:]=roi*(1-aa[:l])+tag[:l,:,:3]*aa[:l]
                pipe.stdin.write(im.tobytes())
                if n==round(FPS*dur*.91):cv.imwrite(str(OUT/f'{slug}.jpg'),cv.cvtColor(im,cv.COLOR_RGB2BGR))
            pipe.stdin.close()
            if pipe.wait():raise RuntimeError(slug)

if __name__=='__main__':
    cv.setNumThreads(2);OUT.mkdir(exist_ok=True)
    for key in sys.argv[1:] or STEPS:render(key)
