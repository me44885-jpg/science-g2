import cairocffi as cairo, math
from PIL import Image
import numpy as np
src=Image.open('assets/img/agave_clean.jpg').convert('RGB'); W,H=src.size
surf=cairo.ImageSurface(cairo.FORMAT_ARGB32,W,H); ctx=cairo.Context(surf)
S=2  # coords given in 724x543 scale
def arrow(p0,c,p1,col=(0.10,0.71,0.95)):
    (x0,y0),(cx,cy),(x1,y1)=[(a*S,b*S) for a,b in (p0,c,p1)]
    ang=math.atan2(y1-cy,x1-cx); hl=30; hw=17
    bx,by=x1-hl*math.cos(ang),y1-hl*math.sin(ang)
    def path():
        ctx.move_to(x0,y0); ctx.curve_to(x0+(cx-x0)*2/3,y0+(cy-y0)*2/3, bx+(cx-bx)*2/3,by+(cy-by)*2/3, bx,by)
    def head():
        ctx.move_to(x1,y1); ctx.line_to(bx+hw*math.sin(ang),by-hw*math.cos(ang)); ctx.line_to(bx-hw*math.sin(ang),by+hw*math.cos(ang)); ctx.close_path()
    ctx.set_line_cap(cairo.LINE_CAP_ROUND); ctx.set_line_join(cairo.LINE_JOIN_ROUND)
    ctx.set_source_rgba(1,1,1,1); ctx.set_line_width(16); path(); ctx.stroke(); head(); ctx.set_line_width(6); ctx.stroke_preserve(); ctx.fill()
    ctx.set_source_rgb(*col); ctx.set_line_width(10); path(); ctx.stroke(); head(); ctx.fill()
# rain onto leaves and down to the ground
arrow((60,200),(80,240),(118,262))
arrow((200,282),(215,330),(255,352))
arrow((695,150),(690,190),(655,222))
arrow((605,268),(590,320),(545,345))
# water in the soil moves to the roots
arrow((25,398),(90,385),(160,385))
arrow((40,470),(110,462),(185,462))
arrow((700,395),(640,382),(580,385))
arrow((690,470),(625,462),(555,465))
# water goes up from the roots into the plant
arrow((372,470),(372,430),(372,385))
arrow((372,330),(372,280),(372,215))
arrow((352,312),(335,275),(300,238))
arrow((392,312),(410,275),(445,238))
a=np.frombuffer(surf.get_data(),np.uint8).reshape(H,W,4).astype(float)
alpha=a[...,3:4]/255; rgb=a[...,[2,1,0]]
out=(np.asarray(src).astype(float)*(1-alpha)+rgb).clip(0,255).astype('uint8')
im=Image.fromarray(out); im.save('assets/img/agave.jpg',quality=92)
im.resize((724,543)).save('/tmp/ag_new.jpg')
for k,(cx,cy) in {'leaves':(740,510),'roots':(1120,830)}.items():
    im.crop((cx-210,cy-210,cx+210,cy+210)).save(f'assets/img/zoom_{k}.jpg',quality=92)
