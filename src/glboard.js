// ===== WebGL board =====
// Draws the isometric board with the graphics card, from the same list of boxes as the SVG version (boardBoxes()). The SVG version stays as
// the fallback: render() returns false when WebGL can't be used, and renderIso() then draws as before. READING GUIDE, in file order:
//   1. record    run a wall's drawing from thumbs.js once, catching its 3D points instead of a flat picture
//   2. solids    turn boxes, round tiles and rings into triangles and outlines
//   3. buffers   lists of numbers in the graphics card's memory
//   4. shaders   small programs that run on the graphics card
//   5. scene     what stands on the board (rebuilt when the layout changes) and the targets and labels over it (rebuilt when those change)
//   6. draw      per frame: work out the camera, send about ten numbers, ask for the drawing
//   7. pick      which tile or wall target is under the pointer: the camera sums in reverse
// Turning, tilting and zooming only run 6. Three.js or another library is not needed for any of this.
const GLB=(()=>{
let gl=null,cv=null,failed='',lost=false,prog={},world=null,over=null,walls=new Map(),live=[],art=null,words=null,worldKey='',overKey='',marks=new Map(),point=null,stats={builds:0,overs:0},themeNo=0,css=null;
const FORCE=/[?&]gl=1\b/.test(location.search);   // tests: accept a browser that has no graphics card
const rgb=h=>{const n=parseInt(h.slice(1),16);return [n>>16,(n>>8)&255,n&255];};
const theme=()=>{if(css)return css;const s=getComputedStyle(document.documentElement),v=k=>rgb(s.getPropertyValue(k).trim());return css={mute:v('--mute'),accent:v('--accent'),ok:v('--ok'),bad:v('--bad')};};

// ---- 1. record
// With a catcher, modeller() stores each 3D point and returns its number, so the finished SVG text holds point numbers instead of positions.
function record(p){
  const points=[],M=modeller(false,1,0,0,0,0,BOARD_HIGH,points);M.exact=M.board=true;modelPart(M,p);
  const tris=[],edges=[];
  for(const svg of M.each()){const first=tris.length;
    const flat=new Map();   // art on one face is stacked: mortar, stones, arch, door. The stacking number keeps that order in 3D.
    for(const tag of svg.match(/<path [^>]*>/g)||[]){
      const at=k=>(tag.match(new RegExp(' '+k+'="([^"]*)"'))||[])[1],fill=at('fill'),stroke=at('stroke'),used=new Set();
      for(const sub of at('d').split('M').slice(1)){
        const pts=(sub.match(/\d+ 0/g)||[]).map(v=>points[parseInt(v,10)]),closed=/Z/.test(sub);
        for(const [q,key] of pts.length<3?[]:pts.every(v=>v.bend)?unbend(pts):[[pts,'']]){const n=normal(q);if(!n)continue;
          const pl=plane(flat,key||planeKey(n,q[0]));used.add(pl);if(fill&&fill!=='none')tris.push({pts:q,n,col:rgb(fill),lay:pl.lay});}
        if(stroke&&stroke!=='none'&&!(p.round&&stroke===fill))for(let i=0;i<pts.length-(closed?0:1);i++)edges.push([pts[i],pts[(i+1)%pts.length],stroke[0]==='#'?[...rgb(stroke),255]:[0,0,0,+(stroke.match(/[\d.]+(?=\))/)||[.4])[0]*255],.62]);
      }
      used.forEach(q=>q.lay++);
    }
    if(!p.round)outward(tris.slice(first));}
  return {tris,edges};
}
function normal(p){let x=0,y=0,z=0;for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];x+=(a[1]-b[1])*(a[2]+b[2]);y+=(a[2]-b[2])*(a[0]+b[0]);z+=(a[0]-b[0])*(a[1]+b[1]);}const l=Math.hypot(x,y,z);return l<1e-9?null:[x/l,y/l,z/l];}
// Turn every face of one solid to point away from its middle, so the graphics card can skip the ones on the far side (draw(), CULL_FACE).
// Curved walls and stairs are left out (oneSided): some of their faces look towards the middle.
function outward(ts){const a=ts.flatMap(t=>t.pts),lo=[0,1,2].map(i=>Math.min(...a.map(p=>p[i]))),hi=[0,1,2].map(i=>Math.max(...a.map(p=>p[i])));
  for(const t of ts){let d=0;for(let i=0;i<3;i++)d+=t.n[i]*(t.pts.reduce((q,p)=>q+p[i],0)/t.pts.length-(lo[i]+hi[i])/2);if(d<0){t.pts=t.pts.slice().reverse();t.n=t.n.map(v=>-v);}}}
// The surface a shape lies on, with how many shapes are stacked on it so far
const planeKey=(n,p)=>{const s=n.find(v=>Math.abs(v)>1e-4)<0?-1:1;return n.map(v=>Math.round(v*s*200)).join()+'|'+Math.round((n[0]*p[0]+n[1]*p[1]+n[2]*p[2])*s*2000);};
const plane=(flat,k)=>{let q=flat.get(k);if(!q)flat.set(k,q={lay:0});return q;};
// The Round Corner Wall's curve becomes narrow flat strips. A shape on it is cut at the same places, so all its layers lie in the same strips.
function unbend(pts){
  const W=.04,us=pts.map(p=>p.u),out=[],bend=pts[0].bend;
  for(let k=Math.floor(Math.min(...us)/W+1e-6);k*W<Math.max(...us)-1e-6;k++){const c=clipConvex(pts.map(p=>[p.u,p.v]),square(k*W,-9,(k+1)*W,9));if(!c||c.length<3)continue;
    const a=bend(k*W),b=bend((k+1)*W);out.push([c.map(([u,v])=>{const t=u/W-k;return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,v*BOARD_HIGH];}),'strip '+k]);}
  return out;
}

// ---- 2. solids, in board units: x = column, y = row, z = up
const UP=[0,0,1];
const newShape=()=>({tris:[],edges:[],stickers:[]});
const DARK=[0,0,0,97];
// An upright solid from a plan outline, with an optional hole: {pts, floor, wall(normal), depth} for a riser, or {pts} alone for a ring that is open all the way.
function solid(o,poly,z0,z1,fill,lid,hole){
  const side=rgb(shade(fill,.72)),top=rgb(shade(fill,lid)),n=poly.length,at=(q,z)=>[q[0],q[1],z],len=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
  for(let i=0;i<n;i++){const a=poly[i],b=poly[(i+1)%n],l=len(a,b);if(l<1e-6)continue;
    o.tris.push({pts:[at(a,z0),at(b,z0),at(b,z1),at(a,z1)],n:[(b[1]-a[1])/l,-(b[0]-a[0])/l,0],col:side,lay:0});o.edges.push([at(a,z1),at(b,z1),DARK,.9],[at(a,z0),at(b,z0),DARK,.9]);
    const p=poly[(i+n-1)%n],m=len(p,a);if(m<1e-6||((a[0]-p[0])*(b[0]-a[0])+(a[1]-p[1])*(b[1]-a[1]))/m/l<.8)o.edges.push([at(a,z0),at(a,z1),DARK,.9]);}   // a line at real corners, not at every facet of a curve
  if(!hole){o.tris.push({pts:poly.map(q=>at(q,z1)),n:UP,col:top,lay:0});return;}
  const h=hole.pts;for(let i=0;i<n;i++){const j=(i+1)%n;o.tris.push({pts:[at(poly[i],z1),at(poly[j],z1),at(h[j],z1),at(h[i],z1)],n:UP,col:top,lay:0});
    if(len(h[i],h[j])<1e-6)continue;o.edges.push([at(h[i],z1),at(h[j],z1),DARK,.9]);
    const zb=hole.depth?z1-hole.depth:z0,l=len(h[i],h[j]),nx=Math.abs(h[j][1]-h[i][1])/l;o.tris.push({pts:[at(h[i],zb),at(h[j],zb),at(h[j],z1),at(h[i],z1)],n:UP,col:rgb(shade(fill,nx>.707?.5:.68)),lay:0});}
  if(hole.depth)o.tris.push({pts:h.map(q=>at(q,z1-hole.depth)),n:UP,col:rgb('#2b2e33'),lay:0});
}
const square=(x0,y0,x1,y1)=>[[x0,y0],[x1,y0],[x1,y1],[x0,y1]];
// One entry of boardBoxes() as triangles. Placed walls are drawn from their 3D models instead (see scene()).
function boxShape(o,b){
  const {x0,y0,x1,y1,z0,z1}=b,s=b.shape;
  if(s){solid(o,s.poly,z0,z1,b.fill,s.ring?1.18:1.12,s.hole?{pts:s.hole,depth:s.ring?0:s.depth}:null);
    if(s.span)o.tris.push({pts:s.span.map(q=>[q[0],q[1],z1]),n:UP,col:rgb(s.spanFill),lay:2});
    if(s.glyph)o.stickers.push({a:s.glyph,z:z1,pts:s.poly});return;}
  const m=b.ring||b.hole&&b.hole.m;
  solid(o,square(x0,y0,x1,y1),z0,z1,b.fill,b.ring?1.18:1.12,m?{pts:square(x0+m,y0+m,x1-m,y1-m),depth:b.hole?b.hole.d:0}:null);
  if(b.art)o.stickers.push({a:b.art,z:z1,pts:square(x0,y0,x1,y1)});
}

// ---- 3. buffers
const buffer=(data,old)=>{const b=old||gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,data,old?gl.DYNAMIC_DRAW:gl.STATIC_DRAW);return b;};
function attribs(b,list,stride,each){gl.bindBuffer(gl.ARRAY_BUFFER,b);let o=0;for(const [i,n] of list){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,stride*4,o*4);if(each)gl.vertexAttribDivisor(i,1);o+=n;}}
function bytes(b,i){gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.UNSIGNED_BYTE,true,0,0);}
// A batch = one buffer of numbers, one of colours and how to read them. set() refills it.
function batch(list,stride,inst){const v=gl.createVertexArray(),f=buffer(new Float32Array(0)),c=buffer(new Uint8Array(0));gl.bindVertexArray(v);attribs(f,list,stride);bytes(c,3);if(inst)attribs(inst,[[4,4]],4,true);gl.bindVertexArray(null);
  return {v,n:0,set(a,k){buffer(new Float32Array(a),f);buffer(new Uint8Array(k),c);this.n=a.length/stride;return this;},free(){gl.deleteVertexArray(v);gl.deleteBuffer(f);gl.deleteBuffer(c);}};}
const surfaceBatch=inst=>batch([[0,3],[1,3],[2,1]],7,inst),edgeBatch=inst=>batch([[0,3],[1,3],[2,3]],9,inst);
function fillSurface(b,tris){const f=[],c=[];for(const t of tris)for(let i=1;i+1<t.pts.length;i++)for(const p of [t.pts[0],t.pts[i],t.pts[i+1]]){f.push(p[0],p[1],p[2],t.n[0],t.n[1],t.n[2],t.lay);c.push(t.col[0],t.col[1],t.col[2],t.alpha==null?255:t.alpha*255);}return b.set(f,c);}
// Every outline is a thin rectangle that the shader widens on screen: 6 corners.
const ENDS=[[0,-1],[0,1],[1,1],[0,-1],[1,1],[1,-1]];
function fillEdges(b,edges){const f=[],c=[];for(const l of edges)for(const e of ENDS){f.push(l[0][0],l[0][1],l[0][2],l[1][0],l[1][1],l[1][2],e[0],e[1],l[3]);c.push(l[2][0],l[2][1],l[2][2],l[2][3]);}return b.set(f,c);}

// ---- 4. shaders. The camera is orthographic, the same sums as proj(): turn by yaw, squash by pitch, lift by height.
const CAM=`#version 300 es
precision highp float;
uniform vec4 uTurn;      // cos yaw, sin yaw, sin pitch, cos pitch
uniform vec4 uFit;       // scale x, scale y, centre x, centre y: board units to the canvas's -1..1 square
uniform float uHalf;     // half the board, so it turns about its middle
layout(location=4) in vec4 iPlace;   // a wall's position and quarter turns
const float STEP=2.5e-4;             // how far one stacking layer is pulled towards the viewer
vec2 quarter(vec2 p){int q=int(iPlace.w+.5);return q==0?p:q==1?vec2(-p.y,p.x):q==2?-p:vec2(p.y,-p.x);}
vec3 world(vec3 p){return vec3(quarter(p.xy)+iPlace.xy,p.z+iPlace.z);}
vec4 see(vec3 w,float layer){
  vec2 d=w.xy-uHalf;float across=d.x*uTurn.x-d.y*uTurn.y,near=d.x*uTurn.y+d.y*uTurn.x;
  float down=near*uTurn.z-w.z*uTurn.w,depth=near*uTurn.w+w.z*uTurn.z+layer*STEP;
  return vec4(across*uFit.x+uFit.z,-down*uFit.y+uFit.w,-depth/24.,1.);}
`;
const SURFACE=CAM+`layout(location=0) in vec3 aPos;layout(location=1) in vec3 aNormal;layout(location=2) in float aLayer;layout(location=3) in vec4 aColor;
out vec4 vColor;
void main(){
  vec3 n=vec3(quarter(aNormal.xy),aNormal.z);
  if(dot(n.xy,uTurn.yx)*uTurn.w+n.z*uTurn.z<0.)n=-n;                 // the side we can see
  float a=n.x*uTurn.x-n.y*uTurn.y,side=(.73-.11*clamp(a*2.3,-1.,1.))/.73; // light from the left of the screen, as in the drawings
  vColor=vec4(aColor.rgb*mix(side,1.,step(.95,abs(n.z))),aColor.a);
  gl_Position=see(world(aPos),aLayer);}`;
const FLAT=`#version 300 es
precision mediump float;in vec4 vColor;out vec4 o;void main(){o=vec4(vColor.rgb*vColor.a,vColor.a);}`;
const OUTLINE=CAM+`layout(location=0) in vec3 aFrom;layout(location=1) in vec3 aTo;layout(location=2) in vec3 aEnd;layout(location=3) in vec4 aColor;
uniform vec3 uPixel;     // canvas width and height, and how many of its pixels one drawing unit takes
out vec4 vColor;
void main(){float up=aEnd.z<0.?376.:16.;vec4 a=see(world(aFrom),up),b=see(world(aTo),up);   // a negative width marks an outline that goes with a pulled-forward target
  vec2 d=(b.xy-a.xy)*uPixel.xy;float l=length(d);
  vec2 s=l<1e-4?vec2(0.):vec2(-d.y,d.x)/l*max(1.,uPixel.z*abs(aEnd.z))*aEnd.y/uPixel.xy;vColor=aColor;gl_Position=mix(a,b,aEnd.x);gl_Position.xy+=s;}`;
const STICKER=CAM+`layout(location=0) in vec3 aPos;layout(location=1) in vec3 aUv;out vec3 vUv;void main(){vUv=aUv;gl_Position=see(world(aPos),4.);}`;
const PICTURE=`#version 300 es
precision mediump float;precision mediump sampler2DArray;uniform sampler2DArray uArt;in vec3 vUv;out vec4 o;void main(){o=texture(uArt,vUv);}`;
const WORD=CAM+`layout(location=0) in vec3 aPos;layout(location=1) in vec3 aOff;layout(location=2) in vec2 aUv;   // aOff.z: 1 = a cell name, which moves to the cell's near corner
uniform vec2 uUnit,uNear;out vec2 vUv;void main(){vUv=aUv;gl_Position=see(vec3(aPos.xy+uNear*aOff.z,aPos.z),0.);gl_Position.xy+=aOff.xy*uUnit;}`;
const WORD_F=`#version 300 es
precision mediump float;uniform sampler2D uArt;in vec2 vUv;out vec4 o;void main(){o=texture(uArt,vUv,-.5);}`;
function program(v,f){const p=gl.createProgram();for(const [t,s] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){const h=gl.createShader(t);gl.shaderSource(h,s);gl.compileShader(h);if(!gl.getShaderParameter(h,gl.COMPILE_STATUS))throw new Error('Shader: '+gl.getShaderInfoLog(h));gl.attachShader(p,h);}
  gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error('Link: '+gl.getProgramInfoLog(p));const u={};for(const n of ['uTurn','uFit','uHalf','uPixel','uArt','uUnit','uNear'])u[n]=gl.getUniformLocation(p,n);return {p,u};}

// ---- 5. scene
function scene(boxes){
  const o=newShape(),stand=new Map();
  for(const b of boxes){if(b.ghost)continue;
    if(b.wall){if(b.wall.first){const w=b.wall,[x,y,q]=wallPlace(w.p,w.c,w.r,w.side);if(!stand.has(w.p.id))stand.set(w.p.id,[]);stand.get(w.p.id).push(x,y,0,q/90);}continue;}
    boxShape(o,b);}
  fillSurface(world.surface,o.tris);fillEdges(world.edges,o.edges);stickers(o.stickers);
  live=[];stand.forEach((inst,id)=>{let m=walls.get(id);   // each kind of wall is built once and kept; only the list of places changes
    if(!m){const r=record(CATALOG[id]),i=buffer(new Float32Array(0));m={inst:i,oneSided:!CATALOG[id].round&&!/^wallStair/.test(id),surface:fillSurface(surfaceBatch(i),r.tris),edges:fillEdges(edgeBatch(i),r.edges)};walls.set(id,m);}
    buffer(new Float32Array(inst),m.inst);m.count=inst.length/4;live.push(m);});
  stats.builds++;
}
// Topper art stays the approved SVG: each design is painted once into its own layer of one stack of pictures, then laid on its tile like a sticker.
const ART=256,TOPS=Object.values(CATALOG).filter(p=>p.kind==='topper');
function stickers(list){
  const f=[];
  for(const {a,z,pts} of list){const layer=TOPS.indexOf(a.part);
    if(!art.asked.has(layer)){art.asked.add(layer);paint(a.part,layer);}
    const uv=pts.map(q=>{let u=(q[0]-a.x0)/(a.x1-a.x0)-.5,v=(q[1]-a.y0)/(a.y1-a.y0)-.5;for(let i=0;i<(a.rot||0)%4;i++)[u,v]=[v,-u];return [u+.5,v+.5];});
    for(let i=1;i+1<pts.length;i++)for(const k of [0,i,i+1])f.push(pts[k][0],pts[k][1],z,uv[k][0],uv[k][1],layer);}
  buffer(new Float32Array(f),art.buf);art.n=f.length/6;
}
function paint(p,layer){
  const own=art,im=new Image();own.waiting++;
  const done=ok=>{if(own!==art||lost)return;own.waiting--;if(ok){const c=document.createElement('canvas');c.width=c.height=ART;c.getContext('2d').drawImage(im,0,0,ART,ART);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY,art.tex);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,layer,ART,ART,1,gl.RGBA,gl.UNSIGNED_BYTE,c);}
    if(!own.waiting){gl.bindTexture(gl.TEXTURE_2D_ARRAY,art.tex);gl.generateMipmap(gl.TEXTURE_2D_ARRAY);redraw();}};
  im.onload=()=>done(true);im.onerror=()=>done(false);
  im.src='data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${ART}" height="${ART}">${glyphCached(p,0)}</svg>`);
}
// Targets, highlights and selection. Same colours and strengths as the .tgt and .etgt styles of the SVG board.
const GHOST={valid:['#7fe0a0','#2f8f57','#46b374'],invalid:['#f09a91','#b3392f','#d65c50']};
function overlay(boxes){
  const t=theme(),tint=[],grid=[],ghost=[],ghostE=[],top=[],topE=[],lv=state.levels[L],armedWall=armed&&CATALOG[armed].kind==='wall',same=(b,p)=>p&&p.r===b.r&&p.c===b.c&&(p.side||'')===(b.side||'');
  for(let r=0;r<GRID;r++)for(let c=0;c<GRID;c++){const cell=lv.cells[r][c],q=square(c,r,c+1,r+1).map(p=>[p[0],p[1],-.002]),a=cell.riser?.3:.55;
    if(!cell.riser)tint.push({pts:q,n:UP,col:t.mute,alpha:.07,lay:0});
    q.forEach((p,i)=>grid.push([p,q[(i+1)%4],[...t.mute,a*255],1.1]));
    const z=cellTopZ(cell),d=q.map(p=>[p[0],p[1],z]),fill=(col,alpha)=>top.push({pts:d,n:UP,col,alpha,lay:0}),line=(col,w,alpha,dash)=>d.forEach((p,i)=>{const e=d[(i+1)%4];if(!dash){topE.push([p,e,[...col,alpha*255],w]);return;}
      for(let k=0;k<dash;k++){const s=k/dash,u=(k+.56)/dash,m=f=>p.map((v,j)=>v+(e[j]-v)*f);topE.push([m(s),m(u),[...col,alpha*255],w]);}});
    const mark=marks.get(r+','+c),here=same({r,c},point);
    if(mark==='sweep'){fill(t.accent,.38);line(t.accent,2.5,1);}
    else if(mark==='skipped')line(t.mute,1.5,.7,7);
    else if(mark==='selpick'){fill(t.accent,.3);line(t.accent,2,1);}
    else if(armed&&!armedWall){if(valid({L,r,c}).ok){fill(t.ok,here?.42:.16);line(t.ok,2,1);}else{fill(t.bad,.1);line(t.bad,1.5,1,5);}}
    else if(!armed&&here)fill(t.accent,.14);
    if(isSel(r,c))line(t.accent,3,1);}
  for(const b of boxes){if(!b.ghost)continue;const k=GHOST[b.ghost].map(rgb),here=b.ghost==='valid'&&same(b,point);
    const put=(x0,y0,x1,y1,alpha,lay)=>{const g=newShape();solid(g,square(x0,y0,x1,y1),b.z0,b.z1,'#808080',1);
      g.tris.forEach(q=>ghost.push({pts:q.pts,n:UP,lay,alpha,col:q.n===UP?k[0]:Math.abs(q.n[0])>.5?k[1]:k[2]}));g.edges.forEach(e=>ghostE.push([e[0],e[1],[0,0,0,97*alpha],lay>300?-.9:.9]));};
    const over=boxes.some(w=>w.wall&&w.x0<b.x1-.01&&w.x1>b.x0+.01&&w.y0<b.y1-.01&&w.y1>b.y0+.01)?360:0;   // a target on a placed wall is pulled in front of its pillars
    if(here&&b.span)put(...b.span,.75,over+2);
    put(b.x0,b.y0,b.x1,b.y1,b.ghost==='invalid'?.3:here?.95:.55,over+3);}
  fillSurface(over.tint,tint);fillEdges(over.grid,grid);fillSurface(over.ghost,ghost);fillEdges(over.ghostE,ghostE);fillSurface(over.top,top);fillEdges(over.topE,topE);writeWords(lv);stats.overs++;
}
// Cell names and the letters and numbers along the edges: painted once into one picture, then placed as small upright cards.
const WS=5,WW=24,WH=16,WC=10;   // picture pixels per drawing unit; one card in drawing units; cards per row
function wordPicture(){
  const c=document.createElement('canvas'),n=2*GRID*GRID+2*GRID,x=c.getContext('2d'),font=getComputedStyle(document.body).fontFamily;c.width=WC*WW*WS;c.height=Math.ceil(n/WC)*WH*WS;x.scale(WS,WS);x.textAlign='center';x.lineJoin='round';
  const put=(i,s,px,base,col,edge)=>{const X=(i%WC+.5)*WW,Y=(Math.floor(i/WC)+.5)*WH+base;x.font=px+'px '+font;if(edge){x.strokeStyle='rgba(0,0,0,.65)';x.lineWidth=edge;x.strokeText(s,X,Y);}x.fillStyle=col;x.fillText(s,X,Y);},mute='rgb('+theme().mute.join()+')';
  for(let i=0;i<GRID*GRID;i++)put(i,cellName(Math.floor(i/GRID),i%GRID),9,3,'#fff',2.5);
  for(let i=0;i<GRID*GRID;i++)put(GRID*GRID+2*GRID+i,cellName(Math.floor(i/GRID),i%GRID),9,3,mute);   // plain names for empty cells
  for(let i=0;i<GRID;i++){put(GRID*GRID+i,String(i+1),12,4,mute);put(GRID*GRID+GRID+i,String.fromCharCode(65+i),12,4,mute);}
  gl.bindTexture(gl.TEXTURE_2D,words.tex);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  words.rows=Math.ceil(n/WC);words.theme=themeNo;
}
function writeWords(lv){
  if(words.theme!==themeNo)wordPicture();const f=[];
  const card=(i,x,y,z,cell)=>{for(const [a,b] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]])f.push(x,y,z,(a-.5)*WW,(.5-b)*WH,cell,(i%WC+a)/WC,(Math.floor(i/WC)+b)/words.rows);};
  if(showHeaders)for(let i=0;i<GRID;i++){card(GRID*GRID+i,i+.5,-.6,0,0);card(GRID*GRID+GRID+i,-.6,i+.5,0,0);}
  let bare=0;   // names of empty cells come first: like the letters along the edge, they lie behind walls and risers
  for(const full of [false,true])if(showLabels)for(let r=0;r<GRID;r++)for(let c=0;c<GRID;c++){const cell=lv.cells[r][c];if(!!cell.riser!==full)continue;
    card(r*GRID+c+(full?0:GRID*GRID+2*GRID),c,r,cellTopZ(cell),1);if(!full)bare+=6;}
  buffer(new Float32Array(f),words.buf);words.n=f.length/8;words.heads=showHeaders?GRID*12:0;words.bare=bare;
}

// ---- 6. draw
function start(){
  const svg=$('board');
  if(!cv){cv=document.createElement('canvas');cv.id='glboard';cv.setAttribute('aria-hidden','true');cv.hidden=true;svg.before(cv);
    cv.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;renderBoard();});   // the card dropped its data: the SVG board takes over until it is back
    cv.addEventListener('webglcontextrestored',()=>{lost=false;gl=null;renderBoard();});
    if(window.ResizeObserver)new ResizeObserver(()=>{measured=false;redraw();}).observe(svg);window.addEventListener('resize',()=>{measured=false;redraw();});
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{css=null;themeNo++;redraw(true);});}
  gl=cv.getContext('webgl2',{antialias:true,alpha:true,powerPreference:'high-performance',failIfMajorPerformanceCaveat:!FORCE});if(!gl)throw new Error('This browser has no WebGL 2 with a graphics card');
  const info=gl.getExtension('WEBGL_debug_renderer_info'),card=info?String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)):'';
  if(!FORCE&&/swiftshader|llvmpipe|software|basic render/i.test(card))throw new Error('WebGL runs without a graphics card here');   // the processor would have to do the drawing, slower than SVG
  prog={surface:program(SURFACE,FLAT),line:program(OUTLINE,FLAT),sticker:program(STICKER,PICTURE),word:program(WORD,WORD_F)};
  world={surface:surfaceBatch(),edges:edgeBatch()};over={tint:surfaceBatch(),grid:edgeBatch(),ghost:surfaceBatch(),ghostE:edgeBatch(),top:surfaceBatch(),topE:edgeBatch()};walls=new Map();live=[];worldKey=overKey='';
  const list=(l,s)=>{const v=gl.createVertexArray(),b=buffer(new Float32Array(0));gl.bindVertexArray(v);attribs(b,l,s);gl.bindVertexArray(null);return {v,buf:b,n:0,tex:gl.createTexture()};};
  art=Object.assign(list([[0,3],[1,3]],6),{asked:new Set(),waiting:0});words=Object.assign(list([[0,3],[1,3],[2,2]],8),{theme:-1});
  gl.bindTexture(gl.TEXTURE_2D_ARRAY,art.tex);gl.texStorage3D(gl.TEXTURE_2D_ARRAY,9,gl.RGBA8,ART,ART,TOPS.length);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  const an=gl.getExtension('EXT_texture_filter_anisotropic');if(an)gl.texParameteri(gl.TEXTURE_2D_ARRAY,an.TEXTURE_MAX_ANISOTROPY_EXT,4);
}
let measured=false,size=[0,0];
function measure(){const s=$('board'),w=s.clientWidth,h=s.clientHeight,r=Math.max(2,Math.min(2.5,window.devicePixelRatio||1)),W=Math.round(w*r),H=Math.round(h*r);   // at least 2 canvas pixels per page pixel, which keeps fine stonework calm
  if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H;}
  const a=s.getBoundingClientRect(),p=s.parentNode,b=p.getBoundingClientRect();cv.style.cssText=`left:${a.left-b.left-p.clientLeft}px;top:${a.top-b.top-p.clientTop}px;width:${w}px;height:${h}px`;size=[w,h];measured=w>0;}
function draw(){
  if(!measured)measure();const [w,h]=size;if(!w||!h)return;
  const vb=$('board').viewBox.baseVal,k=Math.min(w/vb.width,h/vb.height),left=(w-k*vb.width)/2,top=(h-k*vb.height)/2,s=KS*U*k,r=cv.width/w;
  const fit=[2*s/w,2*s/h,(left+(OX-vb.x)*k)/w*2-1,1-(top+(OY-vb.y)*k)/h*2];
  const use=q=>{gl.useProgram(q.p);gl.uniform4f(q.u.uTurn,cam.cs,cam.sn,cam.sp,cam.cp);gl.uniform4f(q.u.uFit,...fit);gl.uniform1f(q.u.uHalf,GRID/2);if(q.u.uPixel)gl.uniform3f(q.u.uPixel,cv.width,cv.height,k*r);};
  const one=b=>{if(b.n){gl.bindVertexArray(b.v);gl.vertexAttrib4f(4,0,0,0,0);gl.drawArrays(gl.TRIANGLES,0,b.n);}},many=(k,skip)=>{for(const m of live){if(skip&&m.oneSided)gl.enable(gl.CULL_FACE);else gl.disable(gl.CULL_FACE);gl.bindVertexArray(m[k].v);gl.drawArraysInstanced(gl.TRIANGLES,0,m[k].n,m.count);}gl.disable(gl.CULL_FACE);};   // skip: leave out faces on the far side of a wall
  gl.viewport(0,0,cv.width,cv.height);gl.clearColor(0,0,0,0);gl.depthMask(true);gl.colorMask(true,true,true,true);gl.frontFace(gl.CW);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT|gl.STENCIL_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  gl.disable(gl.BLEND);use(prog.surface);one(world.surface);many('surface',true);
  gl.enable(gl.BLEND);use(prog.sticker);gl.bindTexture(gl.TEXTURE_2D_ARRAY,art.tex);one(art);
  gl.depthMask(false);use(prog.surface);one(over.tint);use(prog.line);one(over.grid);one(world.edges);many('edges');
  if(over.ghost.n){use(prog.surface);gl.depthMask(true);gl.colorMask(false,false,false,false);one(over.ghost);gl.colorMask(true,true,true,true);gl.depthMask(false);one(over.ghost);use(prog.line);one(over.ghostE);}   // depth first, so only the nearest target shows
  gl.disable(gl.DEPTH_TEST);use(prog.surface);one(over.top);use(prog.line);one(over.topE);
  if(words.n){use(prog.word);gl.uniform2f(prog.word.u.uUnit,2*k/w,2*k/h);gl.uniform2f(prog.word.u.uNear,cam.dwx>0?.72:.28,cam.dwy>0?.72:.28);gl.bindTexture(gl.TEXTURE_2D,words.tex);gl.bindVertexArray(words.v);gl.vertexAttrib4f(4,0,0,0,0);
    const names=k*9>=6,behind=words.heads+(names?words.bare:0),first=words.heads+words.bare;   // cell names too small to read are left out
    if(behind){gl.enable(gl.DEPTH_TEST);gl.drawArrays(gl.TRIANGLES,0,behind);gl.disable(gl.DEPTH_TEST);}   // walls and risers stand in front of these
    if(names&&words.n>first)gl.drawArrays(gl.TRIANGLES,first,words.n-first);}
  gl.bindVertexArray(null);
}
const shown=()=>!!(gl&&cv&&!cv.hidden&&!lost);
let boxes=[];
function refresh(){   // rebuild only what changed since the last frame
  const a=curKey,b=[curKey,armed,armedRot,JSON.stringify(sels),[...marks].join(';'),point?[point.r,point.c,point.side].join():'',showLabels,showHeaders,themeNo].join('|');if(a===worldKey&&b===overKey)return;
  boxes=boardBoxes();lastBoxes=boxes;if(a!==worldKey){scene(boxes);worldKey=a;}overlay(boxes);overKey=b;
}
function redraw(all){if(shown()){if(all)refresh();draw();}}

// ---- 7. pick
// A screen point is a line of sight through the board: at height z it passes over one spot. Walk up that line to find what is nearest.
function sight(e){const m=$('board').getScreenCTM();if(!m)return null;const across=((e.clientX-m.e)/m.a-OX)/(KS*U),down=((e.clientY-m.f)/m.d-OY)/(KS*U);
  return z=>{const near=(down+z*cam.cp)/cam.sp;return [GRID/2+across*cam.cs+near*cam.sn,GRID/2-across*cam.sn+near*cam.cs];};}
// The highest point of the line inside a box, which is where the viewer sees it; -1 = missed
function meets(at,b){const p=at(0),q=at(1);let lo=b.z0,hi=b.z1;
  for(const [i,a,c] of [[0,b.x0,b.x1],[1,b.y0,b.y1]]){const v=q[i]-p[i];if(Math.abs(v)<1e-9){if(p[i]<a||p[i]>c)return -1;continue;}const s=(a-p[i])/v,t=(c-p[i])/v;lo=Math.max(lo,Math.min(s,t));hi=Math.min(hi,Math.max(s,t));}
  return hi>=lo?hi:-1;}
function pick(e){
  const at=sight(e);if(!at)return null;refresh();
  if(armed&&CATALOG[armed].kind==='wall'){let best=null,top=-1;
    for(const b of boxes){const z=meets(at,b.wall&&b.z1>FLOOR_Z?Object.assign({},b,{z1:FLOOR_Z}):b)+(b.ghost?1e-3:0);if(z>=0&&z>top){top=z;best=b;}}   // where a target shares its place with a wall, the target wins
    return best&&best.ghost?{r:best.r,c:best.c,side:best.side,ok:best.ghost==='valid'}:null;}
  let best=null,top=-1;const cells=state.levels[L].cells;
  for(let r=0;r<GRID;r++)for(let c=0;c<GRID;c++){const z=cellTopZ(cells[r][c]);if(z<=top)continue;const p=at(z);if(p[0]>=c&&p[0]<c+1&&p[1]>=r&&p[1]<r+1){top=z;best={r,c};}}
  if(best)best.ok=!armed||valid({L,r:best.r,c:best.c}).ok;return best;
}
return {
  // Called by renderIso() after setCam(). false = WebGL can't be used, so the SVG board is drawn instead. applyVB() then asks for the drawing.
  render(){if(!useGl||failed||lost){this.hide();return false;}
    try{if(!gl)start();if(cv.hidden){cv.hidden=false;measured=false;}refresh();return true;}catch(e){failed=String(e.message||e);gl=null;this.hide();return false;}},
  hide(){if(cv&&!cv.hidden){cv.hidden=true;point=null;marks.clear();$('board').style.cursor='';}},
  draw(){if(shown())draw();},get on(){return shown();},pick,
  // Highlights: the target under the pointer, and the cells of a drag in progress
  hover(t){if(!shown())return;const k=q=>q?[q.r,q.c,q.side].join():'';$('board').style.cursor=t?(armed&&!t.ok?'not-allowed':selMode&&!armed?'crosshair':'pointer'):'';if(k(t)!==k(point)){point=t;redraw(true);}},
  mark(m){marks=m;redraw(true);},
  get error(){return failed;},get stats(){return stats;},get busy(){return !!(art&&art.waiting);},lose(){return gl&&gl.getExtension('WEBGL_lose_context');},
};
})();
