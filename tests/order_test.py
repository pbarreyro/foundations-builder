import random, json
from playwright.sync_api import sync_playwright
LAYOUT="""()=>{const P=(id,r,c,side)=>__cf.place(id,{r,c,side}),G=8,T=['cobble01','streetS01','streetCorner','streetX','planks01','cobbleStar','streetT','cobble03'];
 for(let r=0;r<G;r++)for(let c=0;c<G;c++){ if((r==3||r==4)&&(c==3||c==4)&&!(r==4&&c==4))continue; P((r*7+c*3)%11==0?'riserBoard':'riser4',r,c);}
 for(let r=0;r<G;r++)for(let c=0;c<G;c++){ if((r+c)%5==0)continue; P(T[(r*3+c)%T.length],r,c);}
 P('cornerOuter',0,0,'NW');P('cornerOuter',0,G-1,'NE');P('cornerOuter',G-1,0,'SW');P('wall02',0,2,'Nba');P('wallStair',G-1,2,'Sba');P('wall01',2,0,'Wba');P('wall04',2,G-1,'Eba');P('cornerInner',3,3,'NW');P('cornerInner',3,4,'NE');P('cornerInner',4,3,'SW');P('cornerOuter',G-1,G-1,'SE');P('cornerOuter',4,4,'NW');
 for(let i=0;i<G;i++){P('wall0'+(1+i%5),0,i,'N');P('wall0'+(1+(i+2)%5),G-1,i,'S');P(i%3?'wall03':'wallStair',i,0,'W');P(i%2?'wall04':'wallDrain',i,G-1,'E');}
 for(const [r,c,s] of [[2,3,'S'],[3,2,'E'],[2,4,'S'],[3,5,'W'],[5,3,'N'],[4,2,'E'],[5,4,'N'],[4,5,'W']])P('wall01',r,c,s);}"""
CHECK="""([yaw,pitch,pts])=>{
 __cf.setView(yaw,pitch);
 const cam=__cf.camInfo(),boxes=__cf.boxes(),svg=document.getElementById('board'),vb=svg.viewBox.baseVal,r=svg.getBoundingClientRect();
 const scale=Math.min(r.width/vb.width,r.height/vb.height),ox=r.left+(r.width-vb.width*scale)/2,oy=r.top+(r.height-vb.height*scale)/2;
 const G2=cam.GRID/2; let bad=0,tot=0,skipped=0,ex=[];
 for(const [sx,sy] of pts){
   // analytic nearest box along the view ray (orthographic)
   const a=(sx-cam.OX)/(cam.KS*cam.U),v=(sy-cam.OY)/(cam.KS*cam.U);
   let best=-1,bo=-1e9;
   boxes.forEach((bx,i)=>{ if(bx.ghost)return;
     // x(b)=1.5+a*cs+b*sn ; y(b)=1.5-a*sn+b*cs ; z(b)=(b*sp-v)/cp
     let lo=-1e9,hi=1e9,ok=true;
     const lin=(c0,k,mn,mx)=>{ // c0 + k*b in [mn,mx]
       if(Math.abs(k)<1e-9){ if(c0<mn||c0>mx)ok=false; return; }
       let b1=(mn-c0)/k,b2=(mx-c0)/k; if(b1>b2)[b1,b2]=[b2,b1]; lo=Math.max(lo,b1);hi=Math.min(hi,b2); };
     lin(G2+a*cam.cs,cam.sn,bx.x0,bx.x1); lin(G2-a*cam.sn,cam.cs,bx.y0,bx.y1); lin(-v/cam.cp,cam.sp/cam.cp,bx.z0,bx.z1);
     if(ok&&lo<=hi&&hi>bo){bo=hi;best=i;}
   });
   const truth=(sx2,sy2)=>{const a2=(sx2-cam.OX)/(cam.KS*cam.U),v2=(sy2-cam.OY)/(cam.KS*cam.U);let bb=-1,bo2=-1e9;
     boxes.forEach((bx,i)=>{if(bx.ghost)return;let lo=-1e9,hi=1e9,ok=true;
       const lin=(c0,k,mn,mx)=>{if(Math.abs(k)<1e-9){if(c0<mn||c0>mx)ok=false;return;}let b1=(mn-c0)/k,b2=(mx-c0)/k;if(b1>b2)[b1,b2]=[b2,b1];lo=Math.max(lo,b1);hi=Math.min(hi,b2);};
       lin(G2+a2*cam.cs,cam.sn,bx.x0,bx.x1);lin(G2-a2*cam.sn,cam.cs,bx.y0,bx.y1);lin(-v2/cam.cp,cam.sp/cam.cp,bx.z0,bx.z1);
       if(ok&&lo<=hi&&hi>bo2){bo2=hi;bb=i;}});return bb;};
   const interior=[[4,0],[-4,0],[0,4],[0,-4]].every(([dx,dy])=>truth(sx+dx,sy+dy)===best);
   if(!interior){skipped++;continue;}
   const px=ox+sx*scale,py=oy+sy*scale;
   const els=document.elementsFromPoint(px,py);
   let top=-1; for(const e of els){const g=e.closest&&e.closest('[data-b]'); if(g){top=+g.dataset.b;break;} }
   if(best<0&&top<0){skipped++;continue;}
   tot++; if(best!==top){bad++; if(ex.length<4)ex.push([yaw,pitch,Math.round(sx),Math.round(sy),best,top]);}
 }
 return {tot,bad,ex};}"""
random.seed(7)
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1400,'height':1000}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','dist','map-builder.html'))); pg.evaluate("localStorage.clear()"); pg.reload()
    pg.evaluate(LAYOUT)
    pg.evaluate("document.getElementById('board').style.pointerEvents='auto'")
    T=B=0; worst=[]
    angles=[(45,35.264),(135,35.264),(225,35.264),(315,35.264),(0,35),(90,35),(180,35),(270,35),(10,20),(77,55),(200,50),(330,25)]+[(random.uniform(0,360),random.uniform(20,55)) for _ in range(28)]
    for yaw,pitch in angles:
        pts=[[random.uniform(40,600),random.uniform(30,540)] for _ in range(700)]
        r=pg.evaluate(CHECK,[yaw,pitch,pts]); T+=r['tot']; B+=r['bad']
        if r['bad']/max(1,r['tot'])>0.01: worst.append((round(yaw),round(pitch),r['bad'],r['tot'],r['ex'][:2]))
    print(f'angles tested: {len(angles)}  samples on geometry: {T}  mismatched: {B}  ({100*B/T:.2f}%)')
    print('angles with >1% mismatch:',worst or 'none')
    b.close()
print('ERRORS:',errs)
