'use strict';
// ---------- Bulwark's own WebGL2 engine for the 3D look ----------
// Everything solid is an instance of a few shapes, so a whole battlefield is about a dozen draw calls.
// Frame: shadow map -> colour + normals/ids (cel shading) -> ambient occlusion -> ink outlines -> effects -> bloom -> grade -> FXAA
const M4 = {
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; },
  persp(f, asp, n, fr) { const t = 1 / Math.tan(f / 2), o = new Float32Array(16); o[0] = t / asp; o[5] = t; o[10] = (fr + n) / (n - fr); o[11] = -1; o[14] = 2 * fr * n / (n - fr); return o; },
  ortho(r, n, f) { const o = new Float32Array(16); o[0] = o[5] = 1 / r; o[10] = -2 / (f - n); o[14] = -(f + n) / (f - n); o[15] = 1; return o; },
  look(e, t) {
    let fx = t[0] - e[0], fy = t[1] - e[1], fz = t[2] - e[2]; let l = Math.hypot(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l;
    let rx = -fz, rz = fx; l = Math.hypot(rx, rz) || 1; rx /= l; rz /= l; // right = f x up
    const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;
    return { m: new Float32Array([rx, ux, -fx, 0, 0, uy, -fy, 0, rz, uz, -fz, 0, -(rx * e[0] + rz * e[2]), -(ux * e[0] + uy * e[1] + uz * e[2]), fx * e[0] + fy * e[1] + fz * e[2], 1]), r: [rx, 0, rz], u: [ux, uy, uz], f: [fx, fy, fz] };
  },
  inv(m) {
    const o = new Float32Array(16), a = m; const b = [];
    b[0] = a[0] * a[5] - a[1] * a[4]; b[1] = a[0] * a[6] - a[2] * a[4]; b[2] = a[0] * a[7] - a[3] * a[4]; b[3] = a[1] * a[6] - a[2] * a[5]; b[4] = a[1] * a[7] - a[3] * a[5]; b[5] = a[2] * a[7] - a[3] * a[6];
    b[6] = a[8] * a[13] - a[9] * a[12]; b[7] = a[8] * a[14] - a[10] * a[12]; b[8] = a[8] * a[15] - a[11] * a[12]; b[9] = a[9] * a[14] - a[10] * a[13]; b[10] = a[9] * a[15] - a[11] * a[13]; b[11] = a[10] * a[15] - a[11] * a[14];
    const d = 1 / (b[0] * b[11] - b[1] * b[10] + b[2] * b[9] + b[3] * b[8] - b[4] * b[7] + b[5] * b[6]);
    o[0] = (a[5] * b[11] - a[6] * b[10] + a[7] * b[9]) * d; o[1] = (a[2] * b[10] - a[1] * b[11] - a[3] * b[9]) * d; o[2] = (a[13] * b[5] - a[14] * b[4] + a[15] * b[3]) * d; o[3] = (a[10] * b[4] - a[9] * b[5] - a[11] * b[3]) * d;
    o[4] = (a[6] * b[8] - a[4] * b[11] - a[7] * b[7]) * d; o[5] = (a[0] * b[11] - a[2] * b[8] + a[3] * b[7]) * d; o[6] = (a[14] * b[2] - a[12] * b[5] - a[15] * b[1]) * d; o[7] = (a[8] * b[5] - a[10] * b[2] + a[11] * b[1]) * d;
    o[8] = (a[4] * b[10] - a[5] * b[8] + a[7] * b[6]) * d; o[9] = (a[1] * b[8] - a[0] * b[10] - a[3] * b[6]) * d; o[10] = (a[12] * b[4] - a[13] * b[2] + a[15] * b[0]) * d; o[11] = (a[9] * b[2] - a[8] * b[4] - a[11] * b[0]) * d;
    o[12] = (a[5] * b[7] - a[4] * b[9] - a[6] * b[6]) * d; o[13] = (a[0] * b[9] - a[1] * b[7] + a[2] * b[6]) * d; o[14] = (a[13] * b[1] - a[12] * b[3] - a[14] * b[0]) * d; o[15] = (a[8] * b[3] - a[9] * b[1] + a[10] * b[0]) * d;
    return o;
  },
};

// ----- shapes (all fit in -1..1) -----
const PRIM = { BOX: 0, SPH: 1, CYL: 2, CONE: 3, FRU: 4, TOR: 5, CRY: 6, ROCK: 7, LEAF: 8, DOME: 9, TUFT: 10 };
let NPR = 11; // figure.js adds the sculpted shapes
const G3Geo = {
  make() {
    const out = []; const T = Math.PI * 2;
    const mesh = () => ({ v: [], i: [], add(c, o, n) { this.v.push(...c, ...o, ...n); return this.v.length / 9 - 1; }, tri(a, b, c) { this.i.push(a, b, c); } });
    const Z = [0, 0, 0]; const nrm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
    // box with a constant-width rounded edge, whatever its proportions
    { const m = mesh();
      for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) { const g = [];
        for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const u = (ax + 1) % 3, w = (ax + 2) % 3; const c = [0, 0, 0], o = [0, 0, 0]; c[ax] = s; c[u] = i < 2 ? -1 : 1; c[w] = j < 2 ? -1 : 1; o[ax] = s; if (i === 0 || i === 3) o[u] = c[u]; if (j === 0 || j === 3) o[w] = c[w]; const n = nrm(o); g.push(m.add(c, n, n)); }
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const a = g[i * 4 + j], b = g[i * 4 + j + 1], c = g[i * 4 + 4 + j], d = g[i * 4 + 5 + j]; m.tri(a, b, d); m.tri(a, d, c); } }
      out.push(m); }
    const rev = (prof, seg, lump) => { const m = mesh(); // surface of revolution; prof = [r, y, nr, ny]
      for (const [r, y, nr, ny] of prof) for (let k = 0; k <= seg; k++) { const a = k / seg * T, L = lump ? lump(a, y) : 1; m.add([Math.cos(a) * r * L, y * L, Math.sin(a) * r * L], Z, nrm([Math.cos(a) * nr, ny, Math.sin(a) * nr])); }
      for (let p = 0; p < prof.length - 1; p++) { if (prof[p].cut) continue; for (let k = 0; k < seg; k++) { const a = p * (seg + 1) + k, b = a + seg + 1; m.tri(a, b, b + 1); m.tri(a, b + 1, a + 1); } } return m; };
    const cut = a => { a.cut = 1; return a; };
    const sph = []; for (let i = 0; i <= 9; i++) { const a = -Math.PI / 2 + i / 9 * Math.PI; sph.push([Math.cos(a), Math.sin(a), Math.cos(a), Math.sin(a)]); }
    out.push(rev(sph, 14));
    const tube = (r0, r1) => { const n = (r0 - r1) / 2; return [[0, -1, 0, -1], cut([r0, -1, 0, -1]), [r0, -1, 1, n], cut([r1, 1, 1, n]), [r1, 1, 0, 1], [0, 1, 0, 1]]; };
    out.push(rev(tube(1, 1), 14)); out.push(rev(tube(1, 0.02), 12)); out.push(rev(tube(1, 0.6), 12));
    { const m = mesh(), A = 24, C = 6, q = 0.085; for (let i = 0; i <= A; i++) for (let j = 0; j <= C; j++) { const a = i / A * T, b = j / C * T; const n = [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)]; m.add([Math.cos(a) * (1 - q + q * Math.cos(b)), Math.sin(b) * q, Math.sin(a) * (1 - q + q * Math.cos(b))], Z, n); }
      for (let i = 0; i < A; i++) for (let j = 0; j < C; j++) { const a = i * (C + 1) + j, b = a + C + 1; m.tri(a, b, b + 1); m.tri(a, b + 1, a + 1); } out.push(m); }
    const flat = tris => { const m = mesh(); for (const t of tris) { const [a, b, c] = t; const u = b.map((x, i) => x - a[i]), w = c.map((x, i) => x - a[i]); let n = nrm([u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]); const mid = a.map((x, i) => x + b[i] + c[i]); if (n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2] < 0) n = n.map(x => -x); m.tri(m.add(a, Z, n), m.add(b, Z, n), m.add(c, Z, n)); } return m; };
    { const t = [], R = (y, r, o) => Array.from({ length: 6 }, (_, k) => [Math.cos((k + o) / 6 * T) * r, y, Math.sin((k + o) / 6 * T) * r]); const a = R(-1, 0.62, 0), b = R(0.35, 1, 0), top = [0.12, 1, 0.05], bot = [0, -1, 0];
      for (let k = 0; k < 6; k++) { const n = (k + 1) % 6; t.push([a[k], a[n], b[n]], [a[k], b[n], b[k]], [b[k], b[n], top], [a[k], a[n], bot]); } out.push(flat(t)); }
    // icosphere for rocks (flat facets) and leaves (lumpy, soft)
    const ico = sub => { const p = (1 + Math.sqrt(5)) / 2; let V = [[-1, p, 0], [1, p, 0], [-1, -p, 0], [1, -p, 0], [0, -1, p], [0, 1, p], [0, -1, -p], [0, 1, -p], [p, 0, -1], [p, 0, 1], [-p, 0, -1], [-p, 0, 1]].map(nrm);
      let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]].map(f => f.map(i => V[i]));
      for (let s = 0; s < sub; s++) F = F.flatMap(([a, b, c]) => { const ab = nrm(a.map((x, i) => x + b[i])), bc = nrm(b.map((x, i) => x + c[i])), ca = nrm(c.map((x, i) => x + a[i])); return [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]]; }); return F; };
    const jit = (v, f, am) => { const s = Math.sin(v[0] * 7.1 * f + v[1] * 3.7 * f) + Math.sin(v[1] * 6.3 * f - v[2] * 5.9 * f) + Math.sin(v[2] * 8.3 * f + v[0] * 2.9 * f); const k = 1 - am + s / 3 * am; return v.map(x => x * k); };
    out.push(flat(ico(1).map(f => f.map(v => jit(v, 0.7, 0.2)))));
    { const m = mesh(); for (const f of ico(2)) { const id = f.map(v => { const q = jit(v, 1.05, 0.15); return m.add(q, Z, nrm(v.map((x, i) => x * 0.6 + q[i] * 0.5))); }); m.tri(...id); } out.push(m); }
    { const d = []; for (let i = 0; i <= 5; i++) { const a = i / 5 * Math.PI / 2; d.push([Math.cos(a), Math.sin(a), Math.cos(a), Math.sin(a)]); } out.push(rev([[0, 0, 0, -1], cut([1, 0, 0, -1]), ...d], 14)); }
    { const m = mesh(); for (let b = 0; b < 5; b++) { const a = b / 5 * T + 0.4, r = 0.35, lx = Math.cos(a), lz = Math.sin(a), w = 0.2, h = 0.7 + (b * 37 % 10) / 32; const n = nrm([lx * 0.25, 1, lz * 0.25]); const p0 = m.add([lx * r - lz * w, 0, lz * r + lx * w], Z, n), p1 = m.add([lx * r + lz * w, 0, lz * r - lx * w], Z, n), p2 = m.add([lx * (r + 0.55), h, lz * (r + 0.55)], Z, n); m.tri(p0, p1, p2); m.tri(p0, p2, p1); } m.two = 1; out.push(m); }
    // face every triangle outward
    for (const m of out) { if (m.two) continue; for (let i = 0; i < m.i.length; i += 3) { const P = k => { const o = m.i[i + k] * 9; return [m.v[o] + m.v[o + 3] * 0.3, m.v[o + 1] + m.v[o + 4] * 0.3, m.v[o + 2] + m.v[o + 5] * 0.3]; }; const N = [0, 1, 2].map(k => { const s = [0, 1, 2].map(j => m.v[m.i[i + j] * 9 + 6 + k]); return s[0] + s[1] + s[2]; }); const a = P(0), b = P(1), c = P(2); const u = b.map((x, k) => x - a[k]), w = c.map((x, k) => x - a[k]); if ((u[1] * w[2] - u[2] * w[1]) * N[0] + (u[2] * w[0] - u[0] * w[2]) * N[1] + (u[0] * w[1] - u[1] * w[0]) * N[2] < 0) { const t = m.i[i + 1]; m.i[i + 1] = m.i[i + 2]; m.i[i + 2] = t; } } }
    return out;
  },
};

// ----- shaders -----
const GLSL = {};
GLSL.head = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
// pow() of a negative number is undefined, and iPhone chips return "not a number" for it: sq() squares any number, pw() never sees one below zero
float sq(float x){ return x*x; } float pw(float a,float b){ return pow(max(a,0.),b); } vec3 pw(vec3 a,vec3 b){ return pow(max(a,vec3(0.)),b); }
`;
GLSL.noise = `
float h21(vec2 p){ p=fract(p*vec2(123.34,345.45)); p+=dot(p,p+34.345); return fract(p.x*p.y); }
vec2 h22(vec2 p){ float n=h21(p); return vec2(n,h21(p+n+7.1)); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ return vn(p)*.55+vn(p*2.03+9.7)*.3+vn(p*4.1+3.3)*.15; }
vec3 voro(vec2 p){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.,id=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 o=h22(i+g); float d=length(g+o-f); if(d<a){b=a;a=d;id=h21(i+g+3.);} else if(d<b)b=d; } return vec3(a,b,id); }
`;
GLSL.vsInst = `
layout(location=0) in vec3 aC; layout(location=1) in vec3 aO; layout(location=2) in vec3 aN;
layout(location=3) in vec4 iA; layout(location=4) in vec4 iB; layout(location=5) in vec4 iC;
layout(location=6) in vec4 iCol; layout(location=7) in vec4 iP; layout(location=8) in vec4 iQ;
uniform mat4 uVP; uniform float uTime; uniform float uHull; uniform vec2 uView;
out vec3 vP; out vec3 vN; out vec3 vL; out vec3 vS; flat out vec4 vCol; flat out vec4 vPar; flat out vec4 vQ;
void main(){
  vec3 c0=vec3(iA.x,iB.x,iC.x),c1=vec3(iA.y,iB.y,iC.y),c2=vec3(iA.z,iB.z,iC.z);
  vec3 s=max(vec3(length(c0),length(c1),length(c2)),1e-5); mat3 R=mat3(c0/s.x,c1/s.y,c2/s.z);
  float bx=step(.01,dot(aO,aO)); float b=min(iQ.x,min(s.x,min(s.y,s.z)))*bx;
  vec3 l=aC*(s-b)+aO*b; vec3 n=normalize(mix(aN/s,aN,bx));
  vec3 w=R*l+vec3(iA.w,iB.w,iC.w); n=R*n;
  if(iQ.w>0.&&iQ.y<19.5){ float hh=max(0.,aC.y*.5+.5); float g=sin(uTime*1.7+w.x*.8+w.z*.6)+.5*sin(uTime*3.9+w.x*2.1); w.xz+=vec2(.8,.45)*g*iQ.w*hh; }
  vP=w; vN=n; vL=l; vS=s; vCol=iCol; vPar=iP; vQ=iQ;
  gl_Position=uVP*vec4(w,1.);
  if(uHull>0.){ vec2 cn=(uVP*vec4(n,0.)).xy; cn*=uView; cn=normalize(cn+1e-6); gl_Position.xy+=cn*uHull*2./uView*gl_Position.w; }
}`;
GLSL.light = `
uniform vec3 uSun,uSunC,uSky,uGnd,uEye,uFogC; uniform mat4 uLVP; uniform highp sampler2DShadow uSh; uniform float uShR; uniform sampler2D uVis; uniform vec2 uMap; uniform float uTime,uCloud,uFogD;
uniform int uPN; uniform vec4 uPL[12]; uniform vec3 uPC[12];
float shadowAt(vec3 P,vec3 N){
  vec4 q=uLVP*vec4(P+N*uShR*2.6,1.); vec3 c=q.xyz*.5+.5; if(c.x<0.||c.y<0.||c.x>1.||c.y>1.||c.z>1.) return 1.;
  c.z-=.0007; float t=1./float(textureSize(uSh,0).x),s=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++) s+=texture(uSh,vec3(c.xy+vec2(x,y)*t*.9,c.z));
  return smoothstep(.12,.88,s/9.);
}
// three-step cel ramp, coloured shade, stepped point lights, stylised rim
vec3 shade(vec3 A,vec3 N,vec3 P,float rim,float gloss,float recv){
  vec3 V=normalize(uEye-P); float nl=dot(N,uSun);
  float band=mix(smoothstep(.0,.08,nl)*.62+smoothstep(.40,.50,nl)*.38,smoothstep(-.04,.85,nl),.62);
  float sh=shadowAt(P,N); float cl=1.; if(uCloud>0.) cl=1.-uCloud*smoothstep(.52,.6,fb(P.xz*.09+vec2(uTime*.035,uTime*.02)));
  float lit=band*sh*cl;
  vec3 amb=mix(uGnd,uSky,smoothstep(-.8,.9,N.y));
  vec3 c=A*(amb+uSunC*lit);
  vec3 H=normalize(uSun+V); float sp=pw(max(dot(N,H),0.),60.); c+=uSunC*smoothstep(.35,.45,sp)*gloss*lit;
  float fr=1.-max(dot(N,V),0.); c+=(A*.6+.08)*(uSky*.8+uSunC*.6*smoothstep(-.2,.5,nl)*sh)*smoothstep(.55,.95,fr)*rim;
  vec3 pl=vec3(0.); for(int i=0;i<uPN;i++){ vec3 d=uPL[i].xyz-P; float r=length(d)/uPL[i].w; if(r>1.) continue; float k=mix(smoothstep(1.,.94,r)*.22+smoothstep(.68,.62,r)*.33+smoothstep(.36,.3,r)*.45,(1.-r)*(1.-r)*1.25,.75)*(.35+.65*smoothstep(-.2,.6,dot(N,normalize(d)))); pl+=uPC[i]*k; }
  c+=(A+.03)*pl/(1.+.75*max(pl.r,max(pl.g,pl.b)));
  return c;
}
// people and creatures: a softer, painted light with warm terminators, real highlights and a strong rim
vec3 shadeC(vec3 A,vec3 N,vec3 P,float gloss,float sharp,float skin,float rim){
  vec3 V=normalize(uEye-P); float nl=dot(N,uSun),nv=max(dot(N,V),0.); float sh=shadowAt(P,N);
  float soft=smoothstep(mix(-.12,-.38,skin),.95,nl); float cel=smoothstep(.02,.2,nl)*.66+smoothstep(.5,.68,nl)*.34; float lit=mix(soft,cel,.5)*sh;
  vec3 amb=mix(uGnd*1.05,uSky,smoothstep(-.9,.9,N.y)); vec3 c=A*(amb+uSunC*lit);
  c+=A*vec3(.55,.13,.06)*uSunC*skin*exp(-sq((nl-.06)*4.2))*.34;
  vec3 H=normalize(uSun+V); float nh=max(dot(N,H),0.); c+=uSunC*gloss*(pw(nh,sharp)*.9+pw(nh,sharp*.25)*.16)*(.25+.75*sh);
  float fr=pw(1.-nv,3.2); c+=(A*.55+.10)*fr*rim*(uSky*1.5+uSunC*1.1*smoothstep(-.5,.6,nl)*sh);
  vec3 pl=vec3(0.),ps=vec3(0.); for(int i=0;i<uPN;i++){ vec3 d=uPL[i].xyz-P; float r=length(d)/uPL[i].w; if(r>1.) continue; vec3 L=normalize(d); float k=(1.-r)*(1.-r)*1.5*smoothstep(mix(-.1,-.35,skin),.9,dot(N,L)); pl+=uPC[i]*k; ps+=uPC[i]*(1.-r)*(pw(max(dot(N,normalize(L+V)),0.),sharp*.7)*gloss+fr*.10*rim*smoothstep(-.2,.6,dot(N,L))); }
  c+=(A+.02)*pl/(1.+.4*max(pl.r,max(pl.g,pl.b)))+ps*.6; return c;
}
// fog of war: soft edges from a filtered map, cool and desaturated where the squad can't see right now
vec3 war(vec3 c,vec3 P){
  vec2 v=texture(uVis,(P.xz+.5)/uMap).rg; float seen=smoothstep(.06,.42,v.r), now=smoothstep(.56,.9,v.r);
  float g=dot(c,vec3(.3,.55,.15)); float m=fb(P.xz*.6+vec2(uTime*.06,-uTime*.04));
  vec3 un=(vec3(g)*vec3(.30,.38,.52)+vec3(.012,.018,.03))*(.62+.35*m), old=mix(vec3(g)*vec3(.62,.74,.95),c,.45)*.5;
  c=mix(mix(un,old,seen),c,now); return c*(1.-.55*v.g);
}
vec3 haze(vec3 c,vec3 P){ float d=length(uEye-P); return mix(c,uFogC,1.-exp(-max(0.,d-uFogD)*.035)); }
`;
GLSL.fsInst = `
layout(location=0) out vec4 oC; layout(location=1) out vec4 oN;
in vec3 vP; in vec3 vN; in vec3 vL; in vec3 vS; flat in vec4 vCol; flat in vec4 vPar; flat in vec4 vQ;
` + GLSL.noise + GLSL.light + `
uniform float uHullOn;
vec3 unp(float f){ return pw(vec3(floor(f/65536.),mod(floor(f/256.),256.),mod(f,256.))/255.,vec3(2.2)); }
float bit(inout float f,float n){ float v=mod(f,n); f=floor(f/n); return v; }
float seg(vec2 p,vec2 a,vec2 b){ vec2 d=b-a; return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.)); }
// a face painted straight onto the sculpted head: eyes, lids, brows, lips, stubble, scars and paint
vec3 face(vec3 A,vec3 h,vec3 hair,float pk,out float wet){
  float ei=bit(pk,8.),la=bit(pk,2.),mk=bit(pk,16.),be=bit(pk,8.),ex=bit(pk,8.),bl=bit(pk,8.)/7.,ac=bit(pk,8.); wet=0.; if(h.z<.02) return A;
  float px=max(fwidth(h.x),fwidth(h.y)); float sx=sign(h.x); vec2 p=vec2(abs(h.x),h.y); vec3 blood=A*vec3(1.05,.62,.56);
  A=mix(A,blood,.22*exp(-pw(length((p-vec2(.36,-.27))*vec2(1.,1.3))/.17,2.))); A=mix(A,blood,.28*exp(-pw(length((h.xy-vec2(0.,-.31))*vec2(1.,1.2))/.11,2.)));
  A*=1.-.30*exp(-pw(length((p-vec2(.27,.045))*vec2(1.,1.7))/.13,2.)); // socket
  A=mix(A,A*vec3(.72,.62,.6),.55*exp(-pw(length((p-vec2(.075,-.372))*vec2(1.,1.9))/.032,2.))); // nostril
  A*=1.-.20*exp(-pw(length((p-vec2(.47,-.50))*vec2(1.1,.8))/.17,2.)); A*=1.-.16*exp(-pw(length((p-vec2(.14,-.14))*vec2(1.6,.7))/.09,2.)); A*=1.+.13*exp(-pw(length((h.xy-vec2(0.,.42))*vec2(.8,1.3))/.2,2.)); A*=1.+.16*exp(-pw(length((p-vec2(.38,-.12))*vec2(.9,1.6))/.10,2.)); A*=1.-.26*exp(-pw(length((h.xy-vec2(0.,-.70))*vec2(.8,2.))/.09,2.)); A*=1.-.22*smoothstep(.40,.60,p.x)*smoothstep(.0,.35,h.y); A*=.93+.14*vn(h.xy*34.);
  if(mk>6.5&&mk<7.5){ vec2 q=h.xy*17.; float r=h21(floor(q)); A*=1.-.3*step(.62,r)*smoothstep(.34,.2,length(fract(q)-.5))*smoothstep(.42,.2,abs(h.y+.24)*1.6)*step(abs(h.x),.5); }
  if(be>.5&&be<5.5){ float jaw=smoothstep(-.34,-.5,h.y-.30*smoothstep(.25,.62,p.x))+smoothstep(.05,.0,abs(h.y+.455)-.03)*step(p.x,.24); jaw=min(jaw,1.)*(1.-smoothstep(.17,.12,p.x)*smoothstep(.09,.05,abs(h.y+.575))); float n=vn(h.xy*46.); A=mix(A,mix(A,hair,.75),jaw*(be<1.5?.34+.22*n:.8)); }
  // brows
  float bt=ex<1.5?0.:ex<2.5?-.03:ex<3.5?.05:ex<4.5?.085:ex<5.5?-.075:-.04, bh=ex>5.5?.07:ex>4.5?.02:ex>2.5?-.03:ex>1.5?.02:0.; float bx=(p.x-.10)/.31; float by=.165+bh+.055*sin(clamp(bx,0.,1.)*2.3)+bt*(bx-.45); float th=mix(.047,.014,smoothstep(.1,1.,bx))*(la>.5?.62:1.); float bd=abs(h.y-by)-th; float bm=smoothstep(px,-px,bd)*step(0.,bx)*step(bx,1.); bm*=.72+.28*vn(vec2(p.x*70.+h.y*50.,h.y*18.)); A=mix(A,hair*.42,bm*.92);
  // eyes
  vec2 e=p-vec2(.262,.0); e.y-=e.x*.13; float w=.148,t=e.x/w; float op=(la>.5?.080:.060)*(ex>5.5?1.25:ex>2.5&&ex<4.5?.8:ex>1.5&&ex<2.5?.82:1.)*(1.-bl); float up=op*(1.-t*t)*(1.+.25*t), lo=-.040*(1.-bl*.9)*(1.-t*t)*(1.-.2*t); float inn=smoothstep(px,-px,max(e.y-up,lo-e.y))*step(abs(t),1.);
  vec3 ec=ei<.5?vec3(.20,.09,.04):ei<1.5?vec3(.07,.035,.02):ei<2.5?vec3(.10,.24,.10):ei<3.5?vec3(.08,.30,.55):ei<4.5?vec3(.42,.22,.06):ei<5.5?vec3(.24,.32,.38):ei<6.5?vec3(.35,.16,.62):vec3(.10,.55,.95);
  vec2 ic=vec2(h.x-sx*.262+(-.004),h.y-.012); float r=length(ic); vec3 ey=vec3(.80,.79,.76)*(.62+.38*smoothstep(up,up-.05,e.y))*(1.-.35*smoothstep(.5,1.,abs(t))); float iris=smoothstep(.074+px,.074-px,r); vec3 ir=ec*(.55+1.5*smoothstep(.03,-.06,ic.y))*(.8+.4*vn(vec2(atan(ic.y,ic.x)*7.,3.))); ir*=.45+.55*smoothstep(.074,.056,r); ir*=smoothstep(.022,.034,r); ey=mix(ey,ir,iris); ey*=.55+.45*smoothstep(0.,.045,up-e.y); ey+=vec3(1.5)*smoothstep(.018+px,.018-px,length(ic-vec2(.026,.030)))+vec3(.4)*smoothstep(.012+px,.012-px,length(ic+vec2(.026,.026)));
  A=mix(A,ey,inn); wet=inn; float lw=(la>.5?.026:.016)*(.55+.6*smoothstep(-1.,.8,t)); float ll=abs(e.y-up-lw*.4)-lw; float lid=smoothstep(px,-px,ll)*step(abs(t),la>.5?1.16:1.03); A=mix(A,vec3(.018,.012,.012),lid*.95);
  A*=1.-.36*smoothstep(.012+px,.0,abs(e.y-up-.048))*step(abs(t),.95); A*=1.-.32*smoothstep(.010+px,.0,abs(e.y-lo+.006))*step(abs(t),.9); if(ex>2.5&&ex<4.5) A*=1.-.25*smoothstep(.012+px,.0,seg(p,vec2(.05,.14),vec2(.065,.23)));
  // mouth
  float mw=ex>1.5&&ex<2.5?.215:.175, mt=p.x/mw, mc=(ex>1.5&&ex<2.5?.055:ex>2.5&&ex<5.5?-.035:.006)*mt*mt; float my=h.y+.572-mc; float lipU=.036*(1.-mt*mt)*(1.-.35*smoothstep(.05,.0,p.x))*(la>.5?1.25:.8), lipL=.055*(1.-mt*mt)*(la>.5?1.15:.85); vec3 lc=mix(A,la>.5?vec3(.42,.08,.08):A*vec3(.86,.52,.48),la>.5?.55:.6); float lm=smoothstep(px,-px,max(my-lipU,-lipL-my))*step(mt,1.); A=mix(A,lc*(my>0.?.78:1.08),lm); wet=max(wet,lm*.35*step(my,0.));
  float op2=ex>5.5?.05:ex>3.5&&ex<4.5?.022:ex>1.5&&ex<2.5?.016:0.; if(op2>0.){ float mo=smoothstep(px,-px,abs(my)-op2*(1.-mt*mt))*step(mt,.93); A=mix(A,ex<5.5?vec3(.62,.60,.56):vec3(.06,.01,.01),mo); }
  A=mix(A,vec3(.07,.02,.02),smoothstep(.009+px,.002,abs(my-op2*(1.-mt*mt)))*step(mt,1.03)*.85); A*=1.-.22*smoothstep(.03,.0,abs(h.y+.668))*smoothstep(.12,.03,p.x);
  if(ex>1.5&&ex<2.5) A*=1.-.22*smoothstep(.014+px,0.,seg(p,vec2(.17,-.40),vec2(.255,-.56)));
  if(be>4.5) for(int i=0;i<3;i++){ A*=1.-.17*smoothstep(.011+px,0.,abs(h.y-.40-float(i)*.075-.012*sin(h.x*9.)))*smoothstep(.36,.2,p.x); } if(be>4.5){ A*=1.-.24*smoothstep(.016+px,0.,seg(p,vec2(.13,-.33),vec2(.235,-.55))); A*=1.-.2*smoothstep(.012+px,0.,seg(p,vec2(.16,-.085),vec2(.35,-.115))); for(int i=0;i<3;i++) A*=1.-.2*smoothstep(.009+px,0.,seg(p,vec2(.42,.0),vec2(.51,.05-float(i)*.055))); }
  vec3 pc=ac<.5?vec3(.80,.76,.66):ac<1.5?vec3(.75,.16,.06):ac<2.5?vec3(.85,.52,.10):ac<3.5?vec3(.06,.50,.45):ac<4.5?vec3(.10,.30,.62):ac<5.5?vec3(.16,.62,.34):ac<6.5?vec3(.80,.72,.20):vec3(.5,.2,.7); float ch=.8+.2*vn(h.xy*30.);
  if(mk>3.5&&mk<4.5){ float d=min(seg(h.xy,vec2(.31,.30),vec2(.40,.09)),seg(h.xy,vec2(.41,-.10),vec2(.33,-.42))); A=mix(A,A*vec3(1.12,.70,.66)+.02,smoothstep(.020+px,.006,d)*.85); A*=1.-.3*smoothstep(.010,.0,abs(d-.02)); }
  if(mk>4.5&&mk<5.5){ float m=smoothstep(px,-px,abs(h.y-.0)-.085-.05*smoothstep(.3,.6,p.x))*(1.-inn); A=mix(A,pc*ch,m*.72*(1.-lid)); }
  if(mk>5.5&&mk<6.5){ for(int i=0;i<2;i++) A=mix(A,pc*ch,smoothstep(px,-px,seg(p,vec2(.30,-.19-float(i)*.085),vec2(.50,-.13-float(i)*.085))-.018)*.9); }
  if(mk>8.5&&mk<9.5){ A=mix(A,pc*ch,smoothstep(px,-px,abs(h.x)-.017)*step(h.y,-.63)*.9); A=mix(A,pc*ch,smoothstep(px,-px,length(p-vec2(.262,-.115))-.016)*.9); A=mix(A,pc*ch,smoothstep(px,-px,abs(h.x)-.015)*step(.26,h.y)*step(h.y,.44)*.9); }
  return A;
}
vec3 bump(vec3 N,vec3 P,float h,float k){ vec3 a=dFdx(P),b=dFdy(P); float hx=clamp(dFdx(h),-.4,.4),hy=clamp(dFdy(h),-.4,.4); vec3 r1=cross(b,N),r2=cross(N,a); float d=dot(a,r1); return normalize(abs(d)*N-sign(d)*(hx*r1+hy*r2)*k); }
float bayer(vec2 p){ ivec2 q=ivec2(p)&3; int m[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[q.y*4+q.x])+.5)/16.; }
void main(){
  if(vPar.w<.99&&bayer(gl_FragCoord.xy)>vPar.w) discard;
  vec3 N=normalize(vN); vec3 A=vCol.rgb; float em=vCol.a, gloss=0., mat=vQ.y; vec3 glow=vec3(0.);
  if(vPar.z>0.){ float n=vn(vP.xz*7.+vP.y*9.)*.6+vn(vP.xy*15.+vP.z*11.)*.4; float k=vPar.z*1.15-.05; if(n<k) discard; if(uHullOn<.5&&vPar.x<254.&&n<k+.09) glow=mix(A,vec3(1.,.55,.9),.4)*3.; }
  if(uHullOn>.5){ oC=vec4(haze(war(A*.1+vec3(.004,.004,.008),vP),vP),1.); oN=vec4(N*.5+.5,vPar.x/255.); return; }
  vec3 an=abs(N); vec2 uv=an.y>.7?vP.xz:(an.x>an.z?vP.zy:vP.xy);
  bool side=an.y<=.7;
  if(mat>.5&&mat<1.5){ if(side){ vec2 q=uv*vec2(3.,7.); q.x+=mod(floor(q.y),2.)*.5; vec2 f=fract(q); float r=h21(floor(q)); float gap=step(f.x,.05)+step(f.y,.11); A*=mix(.88+.26*r,.6,min(gap,1.)); } }
  else if(mat>1.5&&mat<2.5){ float q=uv.x*5.; if(!side) q=uv.x*5.; float r=h21(vec2(floor(q),1.)); A*=.86+.26*r; A*=mix(1.,.55,step(fract(q),.08)); A*=.94+.12*step(.55,vn(vec2(q*3.,uv.y*1.5))); }
  else if(mat>2.5&&mat<3.5){ if(side){ float w=abs(fract(uv.x*6.)-.5); A*=.78+.34*smoothstep(.18,.24,w); } gloss=.12; }
  else if(mat>3.5&&mat<4.5){ float n=vn(uv*6.+vP.y*3.); A*=.86+.3*step(.56,n)+.12*step(.78,n); }
  else if(mat>4.5&&mat<5.5){ float s=fract((uv.x+uv.y)*3.2); if(side) A=mix(A,vec3(.95,.55,.05),smoothstep(.47,.5,s)*step(abs(vL.y/vS.y-.3),.42)); }
  else if(mat>5.5&&mat<6.5){ vec2 q=side?vec2(fract(uv.x*2.),fract(uv.y*1.05)):fract(uv); vec2 e=min(q,1.-q); A*=mix(1.,.62,step(min(e.x,e.y),.05)); A*=.95+.1*step(.6,vn(uv*9.)); }
  else if(mat>6.5&&mat<7.5){ float n=fb(uv*3.); A*=.84+.26*step(.5,n); if(N.y>.55) A*=1.12; }
  else if(mat>7.5&&mat<8.5){ float fr=1.-max(dot(N,normalize(uEye-vP)),0.); em+=.18+.5*smoothstep(.55,.6,fr); A*=.85+.5*smoothstep(-1.,1.,vL.y/vS.y); gloss=.9; }
  else if(mat>8.5&&mat<9.5){ gloss=.55; A*=.96+.08*step(.6,vn(uv*8.)); }
  else if(mat>9.5&&mat<10.5){ A*=.72+.5*smoothstep(0.,1.,vL.y/vS.y); }
  if(mat>19.5){ vec3 h=vL/vS; float gl=0.,shp=40.,skin=0.,cav=1.,wet=0.; vec2 lv=vL.xy; float up=vL.y;
    if(mat<20.5){ A=face(A,h,unp(vQ.x),vQ.w,wet); skin=1.-wet*.8; gl=.10+wet*1.1; shp=wet>.3?120.:26.; A*=1.-.45*smoothstep(-.72,-1.,h.y); }
    else if(mat<21.5){ skin=1.; gl=.09; shp=24.; }
    else if(mat<22.5){ // cloth: broad folds and a faint weave
      vec2 q0=vec2(vL.x*9.+vL.z*6.+h.y*1.2,vL.y*13.-vL.x*5.)+vCol.rg*9.; float f=vn(q0)*.6+vn(q0*2.1+5.)*.4; float g2=vn(vec2(q0.x*.7+q0.y*.5,q0.y*1.6)+3.); N=bump(N,vP,f*.6+smoothstep(.3,.7,g2)*.6,.017); A*=.70+.46*smoothstep(.25,.75,f)*(.75+.25*g2); A*=1.-.25*smoothstep(.02,.0,abs(abs(h.x)-.52))*step(.3,h.z); vec2 w=fract(vec2(vL.x+vL.z,vL.y)*110.); float fw=fwidth(vL.y)*110.; A*=1.-.12*step(.5,abs(w.x-w.y))*smoothstep(.9,.3,fw); A*=.86+.2*smoothstep(-1.,.6,h.y); gl=.03; shp=10.; }
    else if(mat<23.5){ // plate: worn edges, panel seams, scratches
      float n=vn(vL.xy*60.+vL.z*40.),m=vn(vL.zy*17.+vL.x*23.); float ed=smoothstep(.55,.95,length(fwidth(N))/max(fwidth(vL.x)+fwidth(vL.y)+fwidth(vL.z),1e-5)*.030); A=mix(A,A*1.7+.05,ed*.55*step(.35,n)); float gr=min(abs(h.y+.42),min(abs(abs(h.x)-.60)+step(h.y,-.42),abs(h.y-.55)+step(abs(h.x),.6))); float gv=smoothstep(.022,.006,gr); N=bump(N,vP,-gv*.8+m*.35,.012); A*=1.-.55*gv; A*=.80+.32*m; A*=1.-.30*step(.78,n)*step(.52,m); A=mix(A,A*vec3(.62,.52,.44),smoothstep(.55,.85,vn(vL.xy*9.+vL.z*7.))*.55); A*=.80+.28*smoothstep(-1.,.7,h.y); gl=.55; shp=46.; }
    else if(mat<24.5){ float n=vn(vL.xy*44.+vL.z*31.); float c2=vn(vL.zy*15.+vL.x*12.); N=bump(N,vP,n*.35+c2,.010); A*=.66+.30*n+.26*c2; A*=1.-.4*smoothstep(.030,.012,abs(abs(h.x)-.84))*step(.0,h.z); gl=.24; shp=20.; }
    else if(mat<25.5){ // hair: strands and a broken highlight band
      float st=vn(vec2(atan(h.z,h.x)*24.,h.y*1.7+vQ.x)); A*=.58+.75*st; A*=.72+.4*smoothstep(-1.,.8,h.y); vec3 V=normalize(uEye-vP); float an=dot(normalize(vec3(0.,1.,0.)+N*(st-.5)*.7),normalize(uSun+V)); float hb=pw(sqrt(max(0.,1.-an*an)),42.); gl=.05; A+=(A*1.4+.03)*hb*smoothstep(.2,.8,st)*.8*max(0.,dot(N,uSun)+.3); shp=16.; }
    else if(mat<26.5){ // ribbed undersuit
      float rb=fract(vL.y*42.); float fw=fwidth(vL.y)*42.; float ri=smoothstep(0.,.3,rb)*smoothstep(1.,.7,rb); N=bump(N,vP,ri*smoothstep(1.,.35,fw),.004); A*=mix(1.,.55+.6*ri,smoothstep(1.,.35,fw)); A*=.72+.4*vn(vL.xy*11.+vL.z*9.); gl=.22; shp=20.; }
    else if(mat<27.5){ // chitin and glass-grown Choir shell
      float fr=1.-max(dot(N,normalize(uEye-vP)),0.); float vein=smoothstep(.06,.0,abs(vn(vL.xy*13.+vL.z*11.)-.5)); A*=.72+.5*vn(vL.yz*9.+vL.x*7.); A+=vec3(.20,.04,.30)*pw(fr,2.5)*.9; em+=vein*.10; gl=.8; shp=60.; }
    vec3 cc=shadeC(A,N,vP,gl,shp,skin,1.+vQ.z*.35); cc=mix(cc,A,clamp(em,0.,1.))+A*max(0.,em)*1.6; cc+=glow; cc=mix(cc,vec3(2.2),vPar.y); cc=war(cc,vP); oC=vec4(haze(cc,vP),1.); oN=vec4(N*.5+.5,vPar.x/255.); return; }
  if(em<.05&&mat<19.5){ float g1=fb(uv*2.3+vCol.rg*7.),g2=vn(uv*17.+vCol.gb*5.); A*=.80+.30*g1+.10*(g2-.5); if(side){ float st=vn(vec2(uv.x*9.,uv.y*.7+3.)); A*=1.-.22*smoothstep(.55,.85,st)*smoothstep(1.,-.6,vL.y/max(vS.y,.001)); A*=.80+.20*smoothstep(0.,.35,vP.y); } vec3 eD=vS-abs(vL); float e1=min(max(eD.x,eD.y),min(max(eD.y,eD.z),max(eD.x,eD.z))); float ch=smoothstep(.020,.004,e1)*step(.02,min(vS.x,min(vS.y,vS.z)))*smoothstep(.42,.62,g2+g1*.4-.12); A=mix(A,A*1.35+.03,ch*.7); N=bump(N,vP,g2*.6+g1,.012); }
  vec3 c=shade(A,N,vP,vQ.z,gloss,1.); c=mix(c,A,clamp(em,0.,1.))+A*max(0.,em-.0)*1.6; c+=glow; c=mix(c,vec3(2.2),vPar.y);
  c=war(c,vP); oC=vec4(haze(c,vP),1.); oN=vec4(N*.5+.5,vPar.x/255.);
}`;
GLSL.vsGround = `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; uniform mat4 uVP; out vec3 vP; out vec3 vN;
void main(){ vP=aP; vN=aN; gl_Position=uVP*vec4(aP,1.); }`;
GLSL.fsGround = `
layout(location=0) out vec4 oC; layout(location=1) out vec4 oN; in vec3 vP; in vec3 vN;
` + GLSL.noise + GLSL.light + `
uniform sampler2D uTile,uOvA,uOvB; uniform vec3 uFl[10]; uniform vec3 uFp[10]; uniform float uOvOn;
vec4 td(ivec2 t){ return texelFetch(uTile,clamp(t,ivec2(0),ivec2(uMap)-1),0)*255.; }
bool org(float f){ return f<2.5||(f>7.5&&f<9.5); }
bool wet(ivec2 t){ vec4 d=td(t); return mod(floor(d.b/8.),2.)>.5; }
float line(float d,float w){ float a=fwidth(d); return 1.-smoothstep(w-a,w+a,d); }
vec4 ov(sampler2D T,ivec2 t,vec2 f,float w){
  vec4 c=texelFetch(T,t,0); if(c.a<.004) return vec4(0.); float e=9.;
  ivec2 S=ivec2(uMap);
  for(int i=0;i<4;i++){ ivec2 o=i==0?ivec2(1,0):i==1?ivec2(-1,0):i==2?ivec2(0,1):ivec2(0,-1); ivec2 q=t+o; vec4 n=(q.x<0||q.y<0||q.x>=S.x||q.y>=S.y)?vec4(0.):texelFetch(T,q,0); if(distance(n,c)>.02) e=min(e,.5-dot(f,vec2(o))); }
  float ln=line(e-.02,w); float gl=smoothstep(.36,0.,e)*.35; vec2 g=.5-abs(f); float inner=line(min(g.x,g.y),.012)*.25;
  return vec4(c.rgb,max(max(c.a*.38+gl,inner*.8),ln));
}
void main(){
  vec3 N=normalize(vN); bool top=N.y>.5; vec2 p=vP.xz; vec2 q=top?p:p-N.xz*.3; ivec2 t=ivec2(floor(q+.5)); vec4 d=td(t); float ft=d.r; float em=0.,gloss=0.; vec3 A;
  bool water=top&&vP.y<-.05;
  if(top&&org(ft)&&!water){ vec2 w=vec2(vn(p*2.3),vn(p*2.3+31.))-.5; ivec2 t2=ivec2(floor(q+.5+w*.75)); vec4 d2=td(t2); if(org(d2.r)&&d2.a==d.a&&mod(floor(d2.b/8.),2.)<.5) { ft=d2.r; } }
  int fi=int(ft+.5); float v=mod(d.g,4.); float mark=mod(floor(d.g/4.),4.); bool inside=mod(floor(d.g/16.),2.)>.5;
  A=mix(uFl[fi],uFp[fi],smoothstep(.56,.62,fb(p*.33+4.)))*(.93+.05*v*(org(ft)?0.:1.));
  if(!top){ float s=vP.y*5.+vn(vec2(p.x+p.y,vP.y)*2.)*.9; A=mix(uFl[fi],vec3(.32,.24,.2),vP.y<-.02?.6:.25)*(.62+.2*step(.5,fract(s))); }
  else if(water){
    vec2 f=q+.5-floor(q+.5)-.5; float e=9.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ if(x==0&&y==0) continue; ivec2 n=t+ivec2(x,y); if(!wet(n)){ vec2 b=max(abs(p-vec2(n))-.5,0.); e=min(e,length(b)); } }
    float wv=vn(p*3.+uTime*.35)*.12; vec3 vo=voro(p*1.7+vec2(uTime*.12,sin(uTime*.3+p.x)*.15)); float ca=smoothstep(.09,.03,vo.y-vo.x);
    A=mix(vec3(.05,.30,.40),vec3(.10,.50,.56),smoothstep(.7,.0,e)); A+=vec3(.10,.24,.24)*ca*.6;
    float fo=step(e+wv,.13)+step(abs(e+wv-.24-.05*sin(uTime*1.1)),.018); A=mix(A,vec3(.82,.95,.95),min(fo,1.)*.9); gloss=.6;
  }
  else if(fi==0){ A*=.92+.16*smoothstep(.5,.53,vn(p*2.4))+.1*smoothstep(.68,.7,vn(p*7.)); }
  else if(fi==1){ A*=.92+.14*smoothstep(.5,.53,fb(p*2.)); vec3 k=voro(p*3.); if(k.z>.72) A*=1.+.3*smoothstep(.2,.17,k.x); }
  else if(fi==2){ float r=sin(p.x*7.+p.y*4.+vn(p*1.5)*7.); A*=.96+.09*smoothstep(.5,.62,r); }
  else if(fi==3){ A*=.93+.1*step(.6,vn(p*14.))+.05*step(.5,vn(p*.8)); float cr=abs(vn(p*1.3)-.5); A*=1.-.3*step(cr,.006)*step(.55,vn(p*.4+8.)); }
  else if(fi==4){ vec2 g=.5-abs(fract(p+.5)-.5); A*=1.-.34*line(min(g.x,g.y),.014); A*=.94+.1*step(.55,vn(p*1.3))+.04*step(.7,vn(p*11.)); }
  else if(fi==5){ vec2 u=d.b>=16.&&mod(floor(d.b/16.),4.)>1.5?p.xy:p.yx; float k=u.x*4.; float r=h21(vec2(floor(k),floor(u.y*.7+h21(vec2(floor(k),2.))*3.))); A*=.82+.32*r; A*=1.-.45*line(min(fract(k),1.-fract(k))*.25,.012); A*=.95+.09*step(.55,vn(vec2(k*3.,u.y*2.))); }
  else if(fi==6){ vec2 c=floor(p*2.+1.); A*=mod(c.x+c.y,2.)>.5?1.06:.88; vec2 g=.5-abs(fract(p*2.)-.5); A*=1.-.25*line(min(g.x,g.y),.03); gloss=.12; }
  else if(fi==7){ vec2 g=.5-abs(fract(p+.5)-.5); A*=1.-.4*line(min(g.x,g.y),.018); vec2 r=abs(fract(p+.5)-.5)-.4; A*=1.+.35*(1.-smoothstep(.025,.035,length(r))); vec2 z=fract(p*5.); if(!inside) A*=1.+.07*step(abs(z.x-z.y),.12); gloss=.18; }
  else if(fi==8){ vec3 k=voro(p*5.); A*=.72+.45*k.z; A*=.7+.3*smoothstep(.02,.07,k.y-k.x); }
  else { vec3 k=voro(p*1.3); float ve=smoothstep(.045,.012,k.y-k.x); A*=.8+.4*k.z; float pu=.55+.45*sin(uTime*1.4-length(p-uMap*.5)*.6); A=mix(A,vec3(.62,.2,.95),ve*pu); em=ve*pu*.22; }
  if(top&&!water){
    vec2 f=q+.5-floor(q+.5)-.5;
    if(mark>.5&&mark<1.5&&abs(f.y)<.05&&abs(f.x)<.36) A=vec3(.86,.72,.36); if(mark>1.5&&mark<2.5&&abs(f.x)<.05&&abs(f.y)<.36) A=vec3(.86,.72,.36);
    float fl=floor(d.b+.5);
    if(mod(floor(fl/64.),2.)>.5){ float s=abs(f.x)>abs(f.y)?f.x:f.y; if(abs(s)>.3&&abs(s)<.46) A=mix(A,vec3(.95,.68,.2),step(.5,fract((p.x+p.y)*4.))); }
    float bl=0.; vec2 w=vec2(vn(p*4.),vn(p*4.+17.))-.5;
    if(mod(fl,2.)>.5){ bl=smoothstep(.62,.5,length(f+w*.4)); A=mix(A,vec3(.035,.03,.03),bl*.8); }
    float sp=mod(floor(fl/2.),4.); if(sp>.5){ vec3 sc=sp<1.5?vec3(.35,.02,.03):sp<2.5?vec3(.42,.08,.62):vec3(.05); vec3 k=voro(p*4.+7.); float b=step(length(f+w*.5),.2)+step(k.x,.22*k.z)*step(length(f),.46); A=mix(A,sc,min(b,1.)*.85); gloss+=min(b,1.)*.7; }
    vec2 ed=.5-abs(f); // light lip on ledges
    if(d.a>.5){ for(int i=0;i<4;i++){ ivec2 o=i==0?ivec2(1,0):i==1?ivec2(-1,0):i==2?ivec2(0,1):ivec2(0,-1); if(td(t+o).a<.5&&.5-dot(f,vec2(o))<.06) A*=1.35; } }
  }
  if(!water){ float g1=fb(p*1.7+3.),g2=vn(p*21.),g3=vn(p*6.3+9.); A*=.82+.26*g1+.10*(g2-.5)+.08*(g3-.5); }
  vec3 c=shade(A,N,vP,0.,gloss,1.); c=mix(c,A,min(em,1.))+A*em*1.5; c=war(c,vP);
  if(top&&uOvOn>.5){ vec2 f=p-vec2(t); vec4 a=ov(uOvA,t,f,.035); c=mix(c,a.rgb*1.3+.02,a.a*.85); vec4 b=ov(uOvB,t,f,.04); if(b.a>0.){ float s=step(.5,fract((p.x+p.y)*2.5-uTime*.7)); c=mix(c,b.rgb*1.25,b.a*(.55+.35*s)); } }
  oC=vec4(haze(c,vP),1.); oN=vec4(N*.5+.5,(top?water?4.:d.a>.5?2.:1.:3.)/255.);
}`;
GLSL.fsNone = `void main(){}`;
GLSL.fsShadow = `in vec3 vP; flat in vec4 vPar; ` + `
float h2(vec2 p){ p=fract(p*vec2(123.34,345.45)); p+=dot(p,p+34.345); return fract(p.x*p.y); }
void main(){ if(vPar.z>.45) discard; }`;
GLSL.vsFull = `out vec2 uv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); uv=p; gl_Position=vec4(p*2.-1.,0.,1.); }`;
GLSL.fsSky = `layout(location=0) out vec4 oC; layout(location=1) out vec4 oN; in vec2 uv; uniform vec3 uTop,uBot,uSunC,uSun; uniform mat4 uIVP; uniform float uTime,uStars; uniform vec3 uEye;
` + GLSL.noise + `
void main(){ vec4 a=uIVP*vec4(uv*2.-1.,1.,1.); vec3 d=normalize(a.xyz/a.w-uEye); float h=d.y; vec3 c=mix(uBot*vec3(.16,.2,.3),mix(uBot,uTop,smoothstep(-.05,.5,h)),smoothstep(-.85,-.02,h));
  float az=atan(d.z,d.x); if(h>-.1){ float m=.03+.07*vn(vec2(az*4.,1.))+.03*vn(vec2(az*13.,4.)); c=mix(c,uBot*.7,step(h,m)); m=.01+.05*vn(vec2(az*6.,9.)); c=mix(c,uBot*.45,step(h,m)); float cl=fb(vec2(az*3.+uTime*.01,h*9.)); c+=uTop*.35*smoothstep(.55,.6,cl)*smoothstep(.06,.2,h); }
  float s=dot(d,uSun); c+=uSunC*(smoothstep(.9965,.997,s)*1.2+.12*smoothstep(.96,1.,s));
  if(uStars>0.){ vec2 g=uv*vec2(90.,50.); vec2 r=h22(floor(g)); float st=step(.93,r.x)*smoothstep(.09,.03,length(fract(g)-.5-(r-.5)*.6)); c+=st*uStars*(.5+.5*sin(uTime*2.+r.y*40.)); }
  oC=vec4(c,1.); oN=vec4(.5,.5,.5,0.); }`;
GLSL.fsAO = `out vec4 o; in vec2 uv; uniform sampler2D uD,uN; uniform mat4 uP; uniform float uPx;
` + GLSL.noise + `
vec3 vp(vec2 u){ float z=texture(uD,u).r*2.-1.; float vz=-uP[3][2]/(z+uP[2][2]); vec2 n=(u*2.-1.); return vec3(n.x*-vz/uP[0][0],n.y*-vz/uP[1][1],vz); }
void main(){ float z=texture(uD,uv).r; if(z>=.99999){ o=vec4(1.); return; } vec3 P=vp(uv); vec3 N=normalize(cross(dFdx(P),dFdy(P))); float a=h21(gl_FragCoord.xy)*6.283, r=.42, oc=0.; float sr=r*uP[1][1]/-P.z*.5; sr=min(sr,.12);
  for(int i=0;i<10;i++){ float k=(float(i)+.5)/10.; float t=a+k*14.; vec2 s=uv+vec2(cos(t)*uP[0][0]/uP[1][1],sin(t))*sr*k; vec3 D=vp(s)-P; float l=length(D); oc+=max(0.,dot(N,D)/(l+1e-4)-.12)*smoothstep(r*1.6,r*.4,l); }
  o=vec4(clamp(1.-oc*.24,0.,1.)); }`;
GLSL.fsInk = `out vec4 o; in vec2 uv; uniform sampler2D uC,uN,uD,uAO; uniform vec2 uTx; uniform float uNear,uFar,uW,uAOon,uFocus,uInk;
float ld(vec2 u){ float z=texture(uD,u).r*2.-1.; return 2.*uNear*uFar/(uFar+uNear-z*(uFar-uNear)); }
void main(){ vec3 c=texture(uC,uv).rgb; vec4 n=texture(uN,uv); float d=ld(uv);
  if(uAOon>.5){ vec2 h=uTx*2.; float a=(texture(uAO,uv+h*vec2(-.75,-.75)).r+texture(uAO,uv+h*vec2(.75,-.75)).r+texture(uAO,uv+h*vec2(-.75,.75)).r+texture(uAO,uv+h*vec2(.75,.75)).r)*.25; a=mix(smoothstep(.35,.85,a),a,.4); c*=mix(vec3(.42,.40,.58),vec3(1.),a); }
  float e=0.; vec2 w=uTx*uW;
  for(int i=0;i<4;i++){ vec2 q=i==0?vec2(1,0):i==1?vec2(-1,0):i==2?vec2(0,1):vec2(0,-1); vec2 u=uv+q*w; vec4 m=texture(uN,u); float dd=ld(u);
    float id=step(.5/255.,abs(m.a-n.a))*step(d,dd+.02); // the nearer surface owns the line
    float dz=smoothstep(.10,.22,(dd-d)); float nn=smoothstep(.5,.75,distance(m.rgb,n.rgb))*step(abs(dd-d),.6)*.6;
    float ground=step(n.a,4.5/255.)*step(m.a,4.5/255.); e=max(e,max(max(id*(1.-ground),dz*(ground>.5?.0:1.)),nn)); }
  if(n.a>199.5/255.) e*=.55; e*=mix(1.,.35,smoothstep(uFocus*1.2,uFocus*2.6,d)); if(n.a<.5/255.) e=0.;
  c=mix(c,c*.22+vec3(.004,.004,.010),e*uInk); o=vec4(c,1.); }`;
GLSL.vsFx = `
layout(location=0) in vec4 aA; layout(location=1) in vec4 aB; layout(location=2) in vec4 aCo; layout(location=3) in vec4 aP;
uniform mat4 uVP; uniform vec3 uR,uU,uEye; out vec2 q; flat out vec4 vA; flat out vec4 vB; flat out vec4 vC; flat out vec4 vPp; out float vLen; out float vT;
void main(){ vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; q=c; vA=aA; vB=aB; vC=aCo; vPp=aP; vec3 w; float t=aA.w; vLen=0.; vT=c.x*.5+.5;
  if(t<.5||(t>3.5&&t<5.5)) w=aA.xyz+(uR*c.x+uU*c.y)*aB.w;
  else if(t>.5&&t<1.5){ vec3 d=aB.xyz-aA.xyz; vLen=length(d); vec3 m=aA.xyz+d*(c.x*.5+.5); vec3 s=normalize(cross(d,uEye-m)); w=m+s*c.y*aB.w; }
  else if(t>2.5&&t<3.5){ vec3 d=aB.xyz-aA.xyz; vLen=length(d.xz); vec3 s=normalize(vec3(-d.z,0.,d.x)); w=aA.xyz+d*(c.x*.5+.5)+s*c.y*aB.w; }
  else w=aA.xyz+vec3(c.x,0.,c.y)*aB.w;
  gl_Position=uVP*vec4(w,1.); if(t>4.5&&t<5.5) gl_Position.z-=.002*gl_Position.w; }`;
GLSL.fsFx = `out vec4 o; in vec2 q; flat in vec4 vA; flat in vec4 vB; flat in vec4 vC; flat in vec4 vPp; in float vLen; in float vT; uniform float uTime;
void main(){ float t=vA.w,a=0.; vec3 c=vC.rgb; float r=length(q);
  if(t<.5){ a=pw(max(0.,1.-r),2.); a+=.7*smoothstep(.22,.16,r)*vPp.y; }
  else if(t<1.5){ float y=abs(q.y); a=smoothstep(1.,.0,y)*.45+smoothstep(.42,.3,y); if(vPp.y>0.) a*=step(.45,fract(vT*vLen*vPp.y-uTime*vPp.z)); a*=mix(1.,vT,vPp.w); }
  else if(t<2.5){ float w=vPp.y; float d=abs(r-(1.-w)); float aa=fwidth(r); a=1.-smoothstep(w*.5-aa,w*.5+aa,d); a+=vPp.w*smoothstep(1.,.2,r)*step(r,1.-w)*.5; if(vPp.z>0.) a*=step(.4,fract(atan(q.y,q.x)/6.2832*vPp.z+uTime*.4)); }
  else if(t<3.5){ float y=abs(q.y); float aa=fwidth(q.y); a=1.-smoothstep(1.-aa*2.,1.,y); if(vPp.y>0.) a*=step(.42,fract(vT*vLen*vPp.y-uTime*vPp.z)); }
  else if(t<4.5){ float an=atan(q.y,q.x)+vPp.y; float s=.35+.65*pw(abs(cos(an*2.5)),6.); a=smoothstep(s,s*.7,r); }
  else if(t<5.5){ vec2 p=q*vec2(1.25,1.1); float w=p.y>-.1?.8:.8*sqrt(max(0.,1.-sq((-.1-p.y)/.85))); float d=max(abs(p.x)-w,max(p.y-.85,-.95-p.y)); if(d>0.) discard; float inn=step(d,-.16); vec3 f=vPp.y>.5?c:(p.y<.05?c:vec3(.03,.05,.07)); c=mix(vec3(.02,.03,.04),f,inn); if(inn>.5&&p.x>0.) c*=.8; a=1.; }
  else { a=pw(max(0.,1.-r),1.6); }
  a=clamp(a,0.,1.5)*vC.a; if(a<.003) discard; o=vec4(c*a,min(a,1.)*(1.-vPp.x)); }`;
GLSL.fsGlass = `out vec4 o; in vec3 vP; in vec3 vN; in vec3 vL; in vec3 vS; flat in vec4 vCol; flat in vec4 vPar; flat in vec4 vQ; uniform vec3 uEye; uniform float uTime;
` + GLSL.noise + `
void main(){ vec3 V=normalize(uEye-vP),N=normalize(vN); float f=1.-abs(dot(N,V)); float a;
  vec3 c=vCol.rgb; if(vQ.y>10.5){ vec3 k=voro(vL.xy*9.+vL.z*5.); a=smoothstep(.45,.95,f)*.85+.35*smoothstep(.08,.02,k.y-k.x)*smoothstep(.2,.8,f)+.06; c*=1.5; }
  else { float s=fract((vP.x+vP.z)*.9+vP.y*1.3); a=.24+.3*step(.62,s)*step(s,.74)+.14*step(.8,s)*step(s,.84)+f*.25; }
  a*=vPar.w; o=vec4(c*a,a*.75); }`;
GLSL.fsXray = `out vec4 o; flat in vec4 vPar; flat in vec4 vCol; uniform sampler2D uN; uniform vec2 uTx; uniform vec3 uTint;
void main(){ float id=texture(uN,gl_FragCoord.xy*uTx).a*255.; if(id>199.5||id<4.5||vPar.w<.9||vPar.z>0.) discard; ivec2 p=ivec2(gl_FragCoord.xy); if(((p.x+p.y)&3)>1) discard; o=vec4(vec3(.35,.75,1.)*(vCol.g>vCol.r?1.:1.)*.8,.8); }`;
GLSL.fsDown = `out vec4 o; in vec2 uv; uniform sampler2D uT; uniform vec2 uTx; uniform float uTh;
void main(){ vec3 c=texture(uT,uv).rgb*4.+texture(uT,uv+uTx*vec2(1,1)).rgb+texture(uT,uv+uTx*vec2(-1,1)).rgb+texture(uT,uv+uTx*vec2(1,-1)).rgb+texture(uT,uv+uTx*vec2(-1,-1)).rgb; c/=8.; if(uTh>0.){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(uTh,uTh+.6,l); c=min(c,vec3(6.)); } o=vec4(c,1.); }`;
GLSL.fsUp = `out vec4 o; in vec2 uv; uniform sampler2D uT; uniform vec2 uTx;
void main(){ vec3 c=texture(uT,uv+uTx*vec2(2,0)).rgb+texture(uT,uv+uTx*vec2(-2,0)).rgb+texture(uT,uv+uTx*vec2(0,2)).rgb+texture(uT,uv+uTx*vec2(0,-2)).rgb+2.*(texture(uT,uv+uTx).rgb+texture(uT,uv-uTx).rgb+texture(uT,uv+uTx*vec2(1,-1)).rgb+texture(uT,uv+uTx*vec2(-1,1)).rgb); o=vec4(c/12.,1.); }`;
GLSL.fsGrade = `out vec4 o; in vec2 uv; uniform sampler2D uT,uB; uniform float uBl,uSat,uVig,uExp,uAb; uniform vec3 uLift,uGain;
void main(){ vec2 d=uv-.5; vec3 c; if(uAb>.0005){ vec2 s=d*uAb; c=vec3(texture(uT,uv+s).r,texture(uT,uv).g,texture(uT,uv-s).b); } else c=texture(uT,uv).rgb;
  c+=texture(uB,uv).rgb*uBl; c*=uExp; float l0=max(c.r,max(c.g,c.b)); float k=l0<=.6?l0:.6+.4*(1.-exp(-(l0-.6)/.55)); c*=k/max(l0,1e-4); c=mix(c,vec3(max(c.r,max(c.g,c.b))),smoothstep(1.4,5.,l0)*.7);
  float l=dot(c,vec3(.25,.6,.15)); c=mix(vec3(l),c,uSat); c=c*uGain+uLift*(1.-l)*(1.-l); c*=1.-uVig*smoothstep(.35,.85,length(d*vec2(1.,.9)));
  c=pw(clamp(c,0.,1.),vec3(1./2.2)); o=vec4(c,dot(c,vec3(.299,.587,.114))); }`;
GLSL.fsFxaa = `out vec4 o; in vec2 uv; uniform sampler2D uT; uniform vec2 uTx;
void main(){ float M=texture(uT,uv).a,a=texture(uT,uv+uTx*vec2(-1,-1)).a,b=texture(uT,uv+uTx*vec2(1,-1)).a,c=texture(uT,uv+uTx*vec2(-1,1)).a,d=texture(uT,uv+uTx*vec2(1,1)).a; float lo=min(M,min(min(a,b),min(c,d))),hi=max(M,max(max(a,b),max(c,d)));
  if(hi-lo<max(.04,hi*.1)){ o=vec4(texture(uT,uv).rgb,1.); return; } vec2 g=vec2(-((a+b)-(c+d)),((a+c)-(b+d))); float r=max((a+b+c+d)*.03125,.0078); g=clamp(g/(min(abs(g.x),abs(g.y))+r),-8.,8.)*uTx;
  vec3 A=.5*(texture(uT,uv+g*(-1./6.)).rgb+texture(uT,uv+g*(1./6.)).rgb); vec3 B2=A*.5+.25*(texture(uT,uv-g*.5).rgb+texture(uT,uv+g*.5).rgb); float l=dot(B2,vec3(.299,.587,.114)); o=vec4(l<lo||l>hi?A:B2,1.); }`;

const IF = 24; // floats per instance
class Batch3 {
  constructor(eng) { this.e = eng; this.n = new Int32Array(NPR); this.a = []; this.buf = []; this.vao = []; this.cap = []; for (let i = 0; i < NPR; i++) { this.a.push(new Float32Array(IF * 32)); const g = eng.gl; const b = g.createBuffer(); this.buf.push(b); this.vao.push(eng.instVao(i, b)); this.cap.push(0); } }
  reset() { this.n.fill(0); }
  slot(p) { let a = this.a[p]; const o = this.n[p]++ * IF; if (o + IF > a.length) { const b = new Float32Array(a.length * 2); b.set(a); this.a[p] = a = b; } this.o = o; return a; }
  upload(st) { const g = this.e.gl; for (let i = 0; i < NPR; i++) { const c = this.n[i] * IF; if (!c) continue; g.bindBuffer(g.ARRAY_BUFFER, this.buf[i]); if (this.cap[i] < c) { g.bufferData(g.ARRAY_BUFFER, this.a[i], st ? g.STATIC_DRAW : g.DYNAMIC_DRAW); this.cap[i] = this.a[i].length; } else g.bufferSubData(g.ARRAY_BUFFER, 0, this.a[i], 0, c); } }
  draw(skip) { const g = this.e.gl; for (let i = 0; i < NPR; i++) { if (!this.n[i] || i === skip) continue; g.bindVertexArray(this.vao[i]); if (i === PRIM.TUFT) g.disable(g.CULL_FACE); g.drawElementsInstanced(g.TRIANGLES, this.e.geo[i].n, g.UNSIGNED_SHORT, 0, this.n[i]); if (i === PRIM.TUFT) g.enable(g.CULL_FACE); this.e.calls++; } }
}

class Engine3 {
  constructor(cv) {
    this.cv = cv; const g = this.gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!g) throw new Error('WebGL2 is not available');
    this.hdr = !!(g.getExtension('EXT_color_buffer_float') || g.getExtension('EXT_color_buffer_half_float')); g.getExtension('OES_texture_float_linear');
    this.geo = G3Geo.all().map(m => { const vb = g.createBuffer(), ib = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, vb); g.bufferData(g.ARRAY_BUFFER, new Float32Array(m.v), g.STATIC_DRAW); g.bindVertexArray(null); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, ib); g.bufferData(g.ELEMENT_ARRAY_BUFFER, new Uint16Array(m.i), g.STATIC_DRAW); return { vb, ib, n: m.i.length }; });
    const P = (v, f) => this.prog(GLSL.head + v, GLSL.head + f);
    this.pInst = P(GLSL.vsInst, GLSL.fsInst); this.pGround = P(GLSL.vsGround, GLSL.fsGround); this.pShI = P(GLSL.vsInst, GLSL.fsShadow); this.pShG = P(GLSL.vsGround, GLSL.fsNone); this.pSky = P(GLSL.vsFull, GLSL.fsSky);
    this.pAO = P(GLSL.vsFull, GLSL.fsAO); this.pInk = P(GLSL.vsFull, GLSL.fsInk); this.pFx = P(GLSL.vsFx, GLSL.fsFx); this.pGlass = P(GLSL.vsInst, GLSL.fsGlass); this.pX = P(GLSL.vsInst, GLSL.fsXray);
    this.pDown = P(GLSL.vsFull, GLSL.fsDown); this.pUp = P(GLSL.vsFull, GLSL.fsUp); this.pGrade = P(GLSL.vsFull, GLSL.fsGrade); this.pFxaa = P(GLSL.vsFull, GLSL.fsFxaa);
    this.empty = g.createVertexArray();
    this.stat = new Batch3(this); this.dyn = new Batch3(this); this.units = new Batch3(this); this.glass = new Batch3(this); this.grass = new Batch3(this);
    this.fxA = new Float32Array(16 * 512); this.fxN = 0; this.fxO = new Float32Array(16 * 256); this.fxON = 0; this.fxBuf = g.createBuffer(); this.fxVao = g.createVertexArray(); g.bindVertexArray(this.fxVao); g.bindBuffer(g.ARRAY_BUFFER, this.fxBuf);
    for (let i = 0; i < 4; i++) { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, 4, g.FLOAT, false, 64, i * 16); g.vertexAttribDivisor(i, 1); } g.bindVertexArray(null);
    this.gvb = g.createBuffer(); this.gvao = g.createVertexArray(); g.bindVertexArray(this.gvao); g.bindBuffer(g.ARRAY_BUFFER, this.gvb); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 3, g.FLOAT, false, 24, 0); g.enableVertexAttribArray(1); g.vertexAttribPointer(1, 3, g.FLOAT, false, 24, 12); g.bindVertexArray(null); this.gn = 0;
    this.tex = {}; this.W = this.H = 0; this.shSize = 0; this.calls = 0; this.pl = []; this.env = {};
  }
  instVao(i, buf) { const g = this.gl, v = g.createVertexArray(), m = this.geo[i]; g.bindVertexArray(v); g.bindBuffer(g.ARRAY_BUFFER, m.vb); for (let k = 0; k < 3; k++) { g.enableVertexAttribArray(k); g.vertexAttribPointer(k, 3, g.FLOAT, false, 36, k * 12); } g.bindBuffer(g.ARRAY_BUFFER, buf); for (let k = 0; k < 6; k++) { g.enableVertexAttribArray(3 + k); g.vertexAttribPointer(3 + k, 4, g.FLOAT, false, IF * 4, k * 16); g.vertexAttribDivisor(3 + k, 1); } g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, m.ib); g.bindVertexArray(null); return v; }
  prog(vs, fs) {
    const g = this.gl, p = g.createProgram(); const sh = (t, s) => { const o = g.createShader(t); g.shaderSource(o, s); g.compileShader(o); g.attachShader(p, o); return o; };
    const a = sh(g.VERTEX_SHADER, vs), b = sh(g.FRAGMENT_SHADER, fs); g.linkProgram(p);
    if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error('shader: ' + (g.getShaderInfoLog(a) || '') + (g.getShaderInfoLog(b) || '') + (g.getProgramInfoLog(p) || ''));
    const u = {}; const n = g.getProgramParameter(p, g.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const f = g.getActiveUniform(p, i); u[f.name.replace(/\[0\]$/, '')] = { l: g.getUniformLocation(p, f.name), t: f.type, s: f.size }; } return { p, u };
  }
  use(P, vals) {
    const g = this.gl; g.useProgram(P.p); this.unit = 0;
    for (const k in vals) { const u = P.u[k]; if (!u) continue; const v = vals[k];
      switch (u.t) {
        case g.FLOAT: g.uniform1f(u.l, v); break; case g.INT: g.uniform1i(u.l, v); break; case g.FLOAT_VEC2: g.uniform2fv(u.l, v); break; case g.FLOAT_VEC3: g.uniform3fv(u.l, v); break; case g.FLOAT_VEC4: g.uniform4fv(u.l, v); break; case g.FLOAT_MAT4: g.uniformMatrix4fv(u.l, false, v); break;
        default: g.activeTexture(g.TEXTURE0 + this.unit); g.bindTexture(g.TEXTURE_2D, v); g.uniform1i(u.l, this.unit++);
      } }
  }
  mkTex(w, h, int, fmt, type, filter, data = null) { const g = this.gl, t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, int, w, h, 0, fmt, type, data); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, filter); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, filter); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); return t; }
  fbo(cols, depth) { const g = this.gl, f = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, f); cols.forEach((t, i) => g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0 + i, g.TEXTURE_2D, t, 0)); if (depth) g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, depth, 0); g.drawBuffers(cols.length ? cols.map((_, i) => g.COLOR_ATTACHMENT0 + i) : [g.NONE]); return f; }
  data(name, w, h, arr, ch, linear) { const g = this.gl; const f = ch === 2 ? [g.RG8, g.RG] : [g.RGBA8, g.RGBA]; g.pixelStorei(g.UNPACK_ALIGNMENT, 1); let t = this.tex[name]; if (!t || t.w !== w || t.h !== h) { if (t) g.deleteTexture(t.t); t = this.tex[name] = { t: this.mkTex(w, h, f[0], f[1], g.UNSIGNED_BYTE, linear ? g.LINEAR : g.NEAREST, arr), w, h }; } else { g.bindTexture(g.TEXTURE_2D, t.t); g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, w, h, f[1], g.UNSIGNED_BYTE, arr); } }
  resize(W, H) {
    if (W === this.W && H === this.H) return; const g = this.gl; this.W = W; this.H = H; this.cv.width = W; this.cv.height = H;
    if (this.rt) { for (const k in this.rt) { const v = this.rt[k]; if (v instanceof WebGLTexture) g.deleteTexture(v); else if (v instanceof WebGLFramebuffer) g.deleteFramebuffer(v); } for (const b of this.bl) { g.deleteTexture(b.t); g.deleteFramebuffer(b.f); } }
    const hd = this.hdr ? [g.RGBA16F, g.RGBA, g.HALF_FLOAT] : [g.RGBA8, g.RGBA, g.UNSIGNED_BYTE], L = g.LINEAR, N = g.NEAREST; const r = this.rt = {};
    r.col = this.mkTex(W, H, ...hd, N); r.nrm = this.mkTex(W, H, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, N); r.dep = this.mkTex(W, H, g.DEPTH_COMPONENT24, g.DEPTH_COMPONENT, g.UNSIGNED_INT, N); r.gF = this.fbo([r.col, r.nrm], r.dep);
    const w2 = Math.max(1, W >> 1), h2 = Math.max(1, H >> 1); this.w2 = w2; this.h2 = h2; r.ao = this.mkTex(w2, h2, g.R8, g.RED, g.UNSIGNED_BYTE, L); r.aoF = this.fbo([r.ao]);
    r.h = this.mkTex(W, H, ...hd, L); r.hF = this.fbo([r.h]); r.hD = this.fbo([r.h], r.dep); r.l = this.mkTex(W, H, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, L); r.lF = this.fbo([r.l]);
    if (this.hdr && g.checkFramebufferStatus(g.FRAMEBUFFER) !== g.FRAMEBUFFER_COMPLETE) { this.hdr = false; this.W = 0; return this.resize(W, H); }
    this.bl = []; let w = w2, h = h2; for (let i = 0; i < 5 && w > 8 && h > 8; i++) { const t = this.mkTex(w, h, ...hd, L); this.bl.push({ t, f: this.fbo([t]), w, h }); w >>= 1; h >>= 1; }
  }
  shadow(size) { if (this.shSize === size) return; const g = this.gl; if (this.shT) { g.deleteTexture(this.shT); g.deleteFramebuffer(this.shF); } this.shSize = size; this.shT = this.mkTex(size, size, g.DEPTH_COMPONENT24, g.DEPTH_COMPONENT, g.UNSIGNED_INT, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_COMPARE_MODE, g.COMPARE_REF_TO_TEXTURE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_COMPARE_FUNC, g.LEQUAL); this.shF = this.fbo([], this.shT); }
  ground(verts) { const g = this.gl; g.bindBuffer(g.ARRAY_BUFFER, this.gvb); g.bufferData(g.ARRAY_BUFFER, new Float32Array(verts), g.STATIC_DRAW); this.gn = verts.length / 6; }
  // effect quads. type: 0 glow, 1 beam, 2 ground ring, 3 ground ribbon, 4 star flash, 5 cover shield, 6 ground glow
  fx(over, type, ax, ay, az, bx, by, bz, size, col, alpha, add = 1, p1 = 0, p2 = 0, p3 = 0) {
    let A = over ? this.fxO : this.fxA; const n = over ? this.fxON++ : this.fxN++; if ((n + 1) * 16 > A.length) { const b = new Float32Array(A.length * 2); b.set(A); A = b; if (over) this.fxO = A; else this.fxA = A; }
    const o = n * 16; A[o] = ax; A[o + 1] = ay; A[o + 2] = az; A[o + 3] = type; A[o + 4] = bx; A[o + 5] = by; A[o + 6] = bz; A[o + 7] = size; A[o + 8] = col[0]; A[o + 9] = col[1]; A[o + 10] = col[2]; A[o + 11] = alpha; A[o + 12] = add; A[o + 13] = p1; A[o + 14] = p2; A[o + 15] = p3;
  }
  begin() { this.dyn.reset(); this.units.reset(); this.glass.reset(); this.fxN = this.fxON = 0; this.pl.length = 0; this.calls = 0; }
  light(x, y, z, r, c) { this.pl.push([x, y, z, r, c]); }
  full(P, v) { const g = this.gl; this.use(P, v); g.bindVertexArray(this.empty); g.drawArrays(g.TRIANGLES, 0, 3); this.calls++; }
  render(cam, E, Q) {
    const g = this.gl, r = this.rt, W = this.W, H = this.H; const map = E.map;
    this.shadow(Q.shadow); this.dyn.upload(); this.units.upload(); this.glass.upload();
    // sun shadow map around the camera target, snapped to whole texels so edges don't crawl
    const S = E.sun, rad = cam.shR, tx = 2 * rad / this.shSize; const lv0 = M4.look([S[0] * 60, S[1] * 60, S[2] * 60], [0, 0, 0]); const dp = a => a[0] * cam.t[0] + a[1] * cam.t[1] + a[2] * cam.t[2];
    const cx = Math.round(dp(lv0.r) / tx) * tx, cy = Math.round(dp(lv0.u) / tx) * tx, cz = dp(lv0.f); const c = [0, 1, 2].map(i => lv0.r[i] * cx + lv0.u[i] * cy + lv0.f[i] * cz);
    const LVP = M4.mul(M4.ortho(rad, 1, 140), M4.look([c[0] + S[0] * 70, c[1] + S[1] * 70, c[2] + S[2] * 70], c).m);
    g.enable(g.DEPTH_TEST); g.depthMask(true); g.depthFunc(g.LEQUAL); g.enable(g.CULL_FACE); g.disable(g.BLEND);
    g.bindFramebuffer(g.FRAMEBUFFER, this.shF); g.viewport(0, 0, this.shSize, this.shSize); g.clear(g.DEPTH_BUFFER_BIT); g.enable(g.POLYGON_OFFSET_FILL); g.polygonOffset(1.5, 2);
    this.use(this.pShG, { uVP: LVP }); g.bindVertexArray(this.gvao); g.drawArrays(g.TRIANGLES, 0, this.gn); this.use(this.pShI, { uVP: LVP, uTime: E.time, uHull: 0, uView: [1, 1] }); this.stat.draw(); this.dyn.draw(); this.units.draw(); g.disable(g.POLYGON_OFFSET_FILL);
    // colour + normals + ids
    const pl = this.pl.sort((a, b) => (Math.hypot(a[0] - cam.t[0], a[2] - cam.t[2]) - a[3]) - (Math.hypot(b[0] - cam.t[0], b[2] - cam.t[2]) - b[3])).slice(0, Q.lights); const PL = new Float32Array(48), PC = new Float32Array(36); pl.forEach((l, i) => { PL.set([l[0], l[1], l[2], l[3]], i * 4); PC.set(l[4], i * 3); });
    const com = { uVP: cam.vp, uEye: cam.eye, uSun: S, uSunC: E.sunC, uSky: E.sky, uGnd: E.gnd, uFogC: E.bot, uFogD: cam.D + 26, uLVP: LVP, uSh: this.shT, uShR: tx, uVis: this.tex.vis.t, uMap: map, uTime: E.time, uCloud: E.cloud, uPN: pl.length, uPL: PL, uPC: PC, uView: [W, H], uHull: 0, uHullOn: 0 };
    g.bindFramebuffer(g.FRAMEBUFFER, r.gF); g.viewport(0, 0, W, H); g.clear(g.DEPTH_BUFFER_BIT); g.disable(g.DEPTH_TEST);
    this.full(this.pSky, { uTop: E.top, uBot: E.bot, uIVP: M4.inv(cam.vp), uEye: cam.eye, uTime: E.time, uStars: E.stars, uSun: S, uSunC: E.sunC }); g.enable(g.DEPTH_TEST);
    this.use(this.pInst, com); this.units.draw(); this.dyn.draw(); this.stat.draw(); if (Q.grass) this.grass.draw();
    this.use(this.pGround, { ...com, uTile: this.tex.tile.t, uOvA: this.tex.ovA.t, uOvB: this.tex.ovB.t, uFl: E.fl, uFp: E.fp, uOvOn: 1 }); g.bindVertexArray(this.gvao); g.drawArrays(g.TRIANGLES, 0, this.gn); this.calls++;
    // inverted-hull outline so characters pop
    this.use(this.pInst, { ...com, uHull: Q.hull, uHullOn: 1 }); g.cullFace(g.FRONT); this.units.draw(); g.cullFace(g.BACK);
    g.disable(g.DEPTH_TEST); g.disable(g.CULL_FACE);
    if (Q.ao) { g.bindFramebuffer(g.FRAMEBUFFER, r.aoF); g.viewport(0, 0, this.w2, this.h2); this.full(this.pAO, { uD: r.dep, uP: cam.p }); }
    g.bindFramebuffer(g.FRAMEBUFFER, r.hF); g.viewport(0, 0, W, H); this.full(this.pInk, { uC: r.col, uN: r.nrm, uD: r.dep, uAO: r.ao, uTx: [1 / W, 1 / H], uNear: cam.n, uFar: cam.fr, uW: Q.ink, uAOon: Q.ao ? 1 : 0, uInk: Q.inkA === undefined ? 0.55 : Q.inkA, uFocus: cam.D });
    // see-through parts and effects
    g.bindFramebuffer(g.FRAMEBUFFER, r.hD); g.enable(g.DEPTH_TEST); g.depthMask(false); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    g.enable(g.CULL_FACE); g.depthFunc(g.GREATER); this.use(this.pX, { uVP: cam.vp, uTime: E.time, uHull: 0, uView: [W, H], uN: r.nrm, uTx: [1 / W, 1 / H] }); this.units.draw(); g.depthFunc(g.LEQUAL);
    this.use(this.pGlass, { uVP: cam.vp, uTime: E.time, uHull: 0, uView: [W, H], uEye: cam.eye }); this.glass.draw(); g.disable(g.CULL_FACE);
    const quads = (A, n) => { if (!n) return; g.bindVertexArray(this.fxVao); g.bindBuffer(g.ARRAY_BUFFER, this.fxBuf); g.bufferData(g.ARRAY_BUFFER, A.subarray(0, n * 16), g.DYNAMIC_DRAW); this.use(this.pFx, { uVP: cam.vp, uR: cam.r, uU: cam.u, uEye: cam.eye, uTime: E.time }); g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, n); this.calls++; };
    quads(this.fxA, this.fxN); g.disable(g.DEPTH_TEST); quads(this.fxO, this.fxON); g.disable(g.BLEND);
    // bloom, grade, FXAA
    if (Q.bloom && this.bl.length) { let src = r.h, sw = W, sh = H; this.bl.forEach((b, i) => { g.bindFramebuffer(g.FRAMEBUFFER, b.f); g.viewport(0, 0, b.w, b.h); this.full(this.pDown, { uT: src, uTx: [1 / sw, 1 / sh], uTh: i ? 0 : 1.0 }); src = b.t; sw = b.w; sh = b.h; }); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE); for (let i = this.bl.length - 1; i > 0; i--) { const a = this.bl[i], b = this.bl[i - 1]; g.bindFramebuffer(g.FRAMEBUFFER, b.f); g.viewport(0, 0, b.w, b.h); this.full(this.pUp, { uT: a.t, uTx: [0.5 / a.w, 0.5 / a.h] }); } g.disable(g.BLEND); }
    g.bindFramebuffer(g.FRAMEBUFFER, r.lF); g.viewport(0, 0, W, H); this.full(this.pGrade, { uT: r.h, uB: this.bl.length ? this.bl[0].t : r.h, uBl: Q.bloom ? 0.42 : 0, uSat: E.sat, uVig: 0.34, uExp: E.exp, uAb: E.ab || 0, uLift: E.lift, uGain: E.gain });
    g.bindFramebuffer(g.FRAMEBUFFER, null); this.full(this.pFxaa, { uT: r.l, uTx: [1 / W, 1 / H] }); g.bindVertexArray(null); g.depthMask(true);
  }
}
