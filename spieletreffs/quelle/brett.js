// 3D-Karte der Spieletreffs. Grundlage ist das Spielbrett der Probeseite (neue-website/quelle/brett.js).
// Die Lage der Felder kommt aus den Koordinaten in den Daten, gerundet auf das nächste Sechseck. Norden ist oben.
(() => {
  const buehne = document.querySelector("[data-brett]"); if (!buehne) return;
  const DATEN = JSON.parse(document.querySelector("#daten").textContent);
  const canvas = buehne.querySelector("canvas");
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: true, premultipliedAlpha: true });
  if (!gl) { buehne.classList.add("ohne-3d"); return; }
  const ruhig = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- Mathe ----------
  const V = { sub: (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]], cross: (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]], dot: (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2], norm: a => { const l = Math.hypot(...a) || 1; return [a[0]/l, a[1]/l, a[2]/l]; } };
  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c*4+r] += a[k*4+r]*b[c*4+k]; return o; };
  const blick = (e, z, u) => { const f = V.norm(V.sub(e, z)), s = V.norm(V.cross(u, f)), t = V.cross(f, s); return new Float32Array([s[0],t[0],f[0],0, s[1],t[1],f[1],0, s[2],t[2],f[2],0, -V.dot(s,e),-V.dot(t,e),-V.dot(f,e),1]); };
  const lage = (x, y, z, dreh = 0, s = 1, kipp = 0) => { const c = Math.cos(dreh), n = Math.sin(dreh), a = Math.cos(kipp), b = Math.sin(kipp); return new Float32Array([c*s,0,-n*s,0, n*b*s,a*s,c*b*s,0, n*a*s,-b*s,c*a*s,0, x,y,z,1]); };
  const lin = h => [1, 3, 5].map(i => Math.pow(parseInt(h.slice(i, i+2), 16)/255, 2.2));
  let saat = 11; const rnd = () => (saat = (saat*16807) % 2147483647) / 2147483647;

  // ---------- Formen ----------
  const netz = () => ({ d: [], tile: 0 });
  const dreieck = (m, a, b, c, col, ca = col, cb = col) => { const n = V.norm(V.cross(V.sub(b, a), V.sub(c, a))); [[a, col], [b, ca], [c, cb]].forEach(([p, f]) => m.d.push(...p, ...n, ...f, m.tile)); };
  const viereck = (m, a, b, c, d, u, o = u) => { dreieck(m, a, b, c, u, u, o); dreieck(m, a, c, d, u, o, o); };
  const dunkel = (c, f) => c.map(x => x*f);
  // Ringe übereinander (Prismen, Kegel, Kessel): [[radius, y], …]
  const ringe = (m, x, z, n, profil, farbe, dreh = 0, deckel = true) => {
    const p = (r, y, i) => { const w = dreh + i/n*Math.PI*2; return [x+Math.sin(w)*r, y, z+Math.cos(w)*r]; };
    for (let k = 0; k < profil.length-1; k++) { const [r0, y0, f0] = profil[k], [r1, y1, f1] = profil[k+1]; const u = f0 || farbe, o = f1 || farbe;
      for (let i = 0; i < n; i++) { if (r1 < 1e-4) dreieck(m, p(r0,y0,i), p(r0,y0,i+1), [x,y1,z], u, u, o); else viereck(m, p(r0,y0,i), p(r0,y0,i+1), p(r1,y1,i+1), p(r1,y1,i), u, o); } }
    const [r, y, f] = profil.at(-1); if (deckel && r > 1e-4) for (let i = 0; i < n; i++) dreieck(m, [x,y,z], p(r,y,i), p(r,y,i+1), f || farbe);
  };
  const dr = (x, z, w) => (a, b) => [x + a*Math.cos(w) + b*Math.sin(w), z - a*Math.sin(w) + b*Math.cos(w)];
  const kiste = (m, x, y, z, bx, h, bz, w, farbe, oben = farbe) => { const t = dr(x, z, w), P = (a, yy, b) => { const [X, Z] = t(a, b); return [X, yy, Z]; }; const a = bx/2, b = bz/2, u = dunkel(farbe, .82);
    viereck(m, P(-a,y,b), P(a,y,b), P(a,y+h,b), P(-a,y+h,b), u, farbe); viereck(m, P(a,y,-b), P(-a,y,-b), P(-a,y+h,-b), P(a,y+h,-b), u, farbe);
    viereck(m, P(a,y,b), P(a,y,-b), P(a,y+h,-b), P(a,y+h,b), u, farbe); viereck(m, P(-a,y,-b), P(-a,y,b), P(-a,y+h,b), P(-a,y+h,-b), u, farbe); viereck(m, P(-a,y+h,b), P(a,y+h,b), P(a,y+h,-b), P(-a,y+h,-b), oben); };
  const haus = (m, x, y, z, bx, h, bz, dh, w, wand, dach) => { kiste(m, x, y, z, bx, h, bz, w, wand); const t = dr(x, z, w), P = (a, yy, b) => { const [X, Z] = t(a, b); return [X, yy, Z]; }; const a = bx/2, b = bz/2, A = a+.035, B = b+.05, y0 = y+h-.02, y1 = y+h+dh;
    dreieck(m, P(a,y+h,b), P(a,y+h,-b), P(a,y1-.02,0), wand); dreieck(m, P(-a,y+h,-b), P(-a,y+h,b), P(-a,y1-.02,0), wand);
    viereck(m, P(-A,y0,B), P(A,y0,B), P(A,y1,0), P(-A,y1,0), dach); viereck(m, P(A,y0,-B), P(-A,y0,-B), P(-A,y1,0), P(A,y1,0), dach); };
  const baum = (m, x, y, z, s, f) => { ringe(m, x, z, 6, [[.045*s, y], [.045*s, y+.12*s]], F.holz, 0, false); const d = dunkel(f, .55), w = rnd()*6;
    ringe(m, x, z, 7, [[.05*s, y+.1*s, d], [.23*s, y+.1*s, d], [0, y+.52*s, f]], f, w); ringe(m, x, z, 7, [[.05*s, y+.34*s, d], [.17*s, y+.34*s, d], [0, y+.74*s, f]], f, w+.4); };
  const F = Object.fromEntries(Object.entries({ wald: "#4d8052", wiese: "#a3b868", feld: "#e19f42", huegel: "#c9bfb6", wasser: "#2f6f7c", platz: "#efdec6", rand: "#f8f0e2", tanne: "#23552f", tanne2: "#2e6b3c", holz: "#8a5a34", wand: "#fffdf7", dach: "#cf4639", dach2: "#a63a30", schiefer: "#514859", mauer: "#ddb877", kupfer: "#c27c4a", kupferd: "#9a6438", orange: "#eab05d", glas: "#8fc6e6", tinte: "#3b3342", gelb: "#f0a93a", rot: "#cf4639", blau: "#21606e", weiss: "#fffdf7", halm: "#b86f12", ziegel: "#b5624a", gruen: "#12402a" }).map(([k, v]) => [k, lin(v)]));
  DATEN.clubs.forEach((c, i) => { F["club" + i] = lin(c.farbe); });
  // Die Landschaft ist nur Hintergrund: blass, damit die Spielorte in voller Farbe hervortreten
  const grund = lin("#d8d2be"), blass = (c, k) => c.map((v, i) => v*(1-k) + grund[i]*k);
  Object.entries({ wald: .68, wiese: .72, feld: .74, huegel: .5, wasser: .5, tanne: .5, tanne2: .5, halm: .72 }).forEach(([n, k]) => { F["l_" + n] = blass(F[n], k); }); F.l_haus = lin("#efe9da"); F.l_dach = lin("#aaa294");

  // ---------- Brett ----------
  const W3 = Math.sqrt(3), pos = (r, c) => [W3*(c + .5*(((r%2)+2)%2)), 1.5*r];
  const MASS = W3/3.05, xz = ([b, l]) => [(l-6.765)*Math.cos(50.62*Math.PI/180)*111.32*MASS, -(b-50.627)*111.32*MASS]; // ein Feld ist gut 3 km breit
  const imBrett = (x, z) => Math.abs(x/10.4)**2.7 + Math.abs((z-.1)/10.5)**2.7 < 1;
  const felder = [];
  for (let r = -8; r <= 8; r++) for (let c = -8; c <= 7; c++) { const [x, z] = pos(r, c); if (imBrett(x, z)) felder.push({ r, c, x, z }); }
  const naechstes = (x, z, frei) => felder.filter(f => !frei || !f.ort && !f.stadt).sort((a, b) => Math.hypot(a.x-x, a.z-z) - Math.hypot(b.x-x, b.z-z))[0];
  DATEN.orte.forEach(o => { const f = naechstes(...xz(o.lage), true); f.ort = o.key; f.bau = o.bau; f.clubs = o.clubs; });
  DATEN.staedte.forEach(s => { const f = naechstes(...xz(s.lage), true); f.stadt = s.name; });
  // Die Erft, grob nachgezogen: an Schönau, Bad Münstereifel und Euskirchen vorbei nach Weilerswist
  const erft = [[1.3, 11], [2, 7.6], [1.7, 5], [1.8, 2.4], [2.4, 0], [2.5, -2], [.5, -4], [1.1, -6], [1.2, -8], [2, -11]];
  for (let i = 0; i < erft.length-1; i++) for (let k = 0; k <= 12; k++) { const x = erft[i][0]+(erft[i+1][0]-erft[i][0])*k/12, z = erft[i][1]+(erft[i+1][1]-erft[i][1])*k/12; const f = naechstes(x, z); if (Math.hypot(f.x-x, f.z-z) < 1 && !f.ort && !f.stadt) f.fluss = true; }
  // Im Süden Eifel mit Wald und Hügeln, im Norden Börde mit Feldern
  felder.forEach(f => { const { x, z } = f, v = Math.sin(x*.9+1.3)*Math.cos(z*1.1-.4) + (rnd()-.5)*1.1; f.art = f.ort || f.stadt ? "platz" : f.fluss ? "wasser" : z > 1 ? (v > .1 ? "wald" : v > -.5 ? "wiese" : "huegel") : (v > .6 ? "wald" : v > .05 ? "wiese" : "feld"); });
  const M = netz(), R = .965;
  const BAUTEN = {
    kessel: (x, h, z) => { haus(M, x-.18, h, z-.24, .84, .36, .5, .36, .2, F.wand, F.dach); haus(M, x+.34, h, z-.38, .34, .28, .38, .26, .2, F.wand, F.dach2); ringe(M, x+.42, z+.3, 18, [[.12, h, F.kupferd], [.25, h+.07, F.kupferd], [.31, h+.2, F.kupfer], [.27, h+.34, F.kupfer], [.22, h+.38, F.kupferd], [.3, h+.42, F.kupfer], [.25, h+.42, F.kupferd], [.22, h+.36, F.tinte]], F.kupfer); },
    halle: (x, h, z) => { haus(M, x, h, z-.2, 1.0, .34, .52, .32, -.2, F.wand, F.schiefer); for (let k = -2; k <= 2; k++) { const [a, b] = dr(x, z-.2, -.2)(k*.22, .265); kiste(M, a, h, b, .045, .34, .02, -.2, F.holz); } },
    halle2: (x, h, z) => { haus(M, x-.12, h, z-.24, .9, .34, .5, .32, .12, F.wand, F.dach2); haus(M, x+.42, h, z-.2, .34, .26, .44, .2, .12, F.wand, F.dach); },
    kirche: (x, h, z) => { haus(M, x+.12, h, z-.22, .86, .42, .42, .34, .08, F.wand, F.dach2); ringe(M, x-.48, z-.2, 4, [[.2, h], [.2, h+.86], [.23, h+.86, F.schiefer], [0, h+1.4, F.schiefer]], F.wand, .865); },
    zikkurat: (x, h, z) => { [[1.16, .2], [.86, .2], [.56, .2], [.28, .16]].reduce((y, [b, d]) => { kiste(M, x, y, z-.26, b, d, b*.72, .1, F.ziegel, F.mauer); return y+d; }, h); },
    schaenke: (x, h, z) => { haus(M, x-.08, h, z-.24, .92, .4, .5, .4, -.08, F.wand, F.dach); for (let k = -2; k <= 2; k++) { const [a, b] = dr(x-.08, z-.24, -.08)(k*.2, .255); kiste(M, a, h, b, .04, .4, .02, -.08, F.holz); } ringe(M, x+.56, z+.05, 10, [[.12, h, F.holz], [.16, h+.14, F.halm], [.12, h+.28, F.holz]], F.halm); },
  };
  // Rund um einen Spielort bleibt es flach, damit nichts die Sicht verstellt
  const amOrt = f => felder.some(o => o.ort && o !== f && Math.hypot(o.x-f.x, o.z-f.z) < 1.8);
  const gross = (ab, x, h, z, s) => { for (let i = ab; i < M.d.length; i += 10) { M.d[i] = x+(M.d[i]-x)*s; M.d[i+1] = h+(M.d[i+1]-h)*s; M.d[i+2] = z+(M.d[i+2]-z)*s; } };
  felder.forEach((f, i) => { M.tile = i; const { x, z } = f, frei = !f.ort && !f.stadt && !amOrt(f);
    if (f.ort) { const h = f.h = .82, c = F["club" + f.clubs[0]]; ringe(M, x, z, 6, [[R+.02, 0, dunkel(c, .55)], [R+.02, h-.05, c], [R-.03, h, c], [R-.17, h, c]], c); ringe(M, x, z, 6, [[R-.17, h, F.weiss], [R-.17, h+.002, F.weiss]], F.weiss);
      const ab = M.d.length; (BAUTEN[f.bau] || BAUTEN.halle)(x, h, z-.05); gross(ab, x, h, z-.1, 1.22); return; }
    const h = f.h = f.art === "wasser" ? .24 : .32, top = F["l_" + (f.stadt ? "wiese" : f.art)], rand = blass(F.rand, .35);
    ringe(M, x, z, 6, [[R, 0, dunkel(rand, .62)], [R, h-.05, rand], [R-.055, h, rand], [R-.08, h, top]], top); ringe(M, x, z, 6, [[R-.08, h, top], [R-.08, h+.001, top]], top);
    const streu = (n, min, max, fn) => { const p = []; for (let t = 0; t < 80 && p.length < n; t++) { const w = rnd()*6.28, d = Math.sqrt(rnd())*max; const a = [x+Math.sin(w)*d, z+Math.cos(w)*d]; if (p.every(b => Math.hypot(a[0]-b[0], a[1]-b[1]) > min)) { p.push(a); fn(...a); } } };
    if (f.art === "wald" && frei) streu(4, .4, .55, (a, b) => baum(M, a, h, b, .6+rnd()*.25, F.l_tanne));
    if (f.art === "feld") for (let k = -1; k <= 1; k++) kiste(M, x, h, z+k*.36, 1.05 - Math.abs(k)*.25, .02, .08, .0, F.l_halm);
    if (f.art === "huegel" && frei) streu(2, .45, .4, (a, b) => { const s = .28+rnd()*.16; ringe(M, a, b, 5, [[s, h, dunkel(F.l_huegel, .8)], [0, h+s*1.1, F.l_huegel]], F.l_huegel, rnd()*6); });
    if (f.stadt) [[-.28,-.12,.3],[.14,-.26,-.2],[.2,.2,1.2]].forEach(([a, b, w]) => haus(M, x+a, h, z+b, .28, .16, .2, .13, w, F.l_haus, F.l_dach));
  });
  const feldVon = Object.fromEntries(felder.filter(f => f.ort).map(f => [f.ort, f])), stadtVon = Object.fromEntries(felder.filter(f => f.stadt).map(f => [f.stadt, f]));

  // Spielfigur als ausgestanzte Form
  const umriss = (() => { const h = []; for (let a = 90; a >= -48; a -= 14) h.push([Math.cos(a*Math.PI/180)*.36, 1.52+Math.sin(a*Math.PI/180)*.36]); h.push([.3,1.14],[.62,1.08],[.93,.94],[1.0,.78],[.9,.64],[.5,.62],[.52,.46],[.68,.2],[.76,.05],[.7,0],[.24,0],[.17,.06],[.06,.32],[0,.36]); const l = h.slice(1, -1).map(([x, y]) => [-x, y]).reverse(); return [...h, ...l].reverse(); })();
  const ohren = p => { const idx = p.map((_, i) => i), o = []; const fl = (a, b, c) => (b[0]-a[0])*(c[1]-a[1]) - (b[1]-a[1])*(c[0]-a[0]); let g = 0;
    while (idx.length > 3 && g++ < 999) for (let i = 0; i < idx.length; i++) { const a = idx[(i+idx.length-1)%idx.length], b = idx[i], c = idx[(i+1)%idx.length]; if (fl(p[a], p[b], p[c]) <= 1e-7) continue; if (idx.some(k => k !== a && k !== b && k !== c && fl(p[a],p[b],p[k]) >= 0 && fl(p[b],p[c],p[k]) >= 0 && fl(p[c],p[a],p[k]) >= 0)) continue; o.push([a, b, c]); idx.splice(i, 1); break; }
    o.push(idx); return o; };
  const figur = farbe => { const m = netz(), s = .36, t = .13, f = F[farbe], n = umriss.length; m.tile = 255; const P = (i, z, k = 1) => [umriss[i][0]*s*k, (umriss[i][1]*k + (1-k)*.8)*s, z];
    for (const [a, b, c] of ohren(umriss)) { dreieck(m, P(a,t,.93), P(b,t,.93), P(c,t,.93), f); dreieck(m, P(c,-t,.93), P(b,-t,.93), P(a,-t,.93), f); }
    for (let i = 0; i < n; i++) { const j = (i+1)%n; viereck(m, P(i,-t+.03), P(j,-t+.03), P(j,t-.03), P(i,t-.03), f); viereck(m, P(i,t-.03), P(j,t-.03), P(j,t,.93), P(i,t,.93), f); viereck(m, P(j,-t+.03), P(i,-t+.03), P(i,-t,.93), P(j,-t,.93), f); } return m; };

  // ---------- GPU ----------
  const N = felder.length;
  const prog = (v, f) => { const p = gl.createProgram(); [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].forEach(([t, s]) => { const o = gl.createShader(t); gl.shaderSource(o, "#version 300 es\nprecision highp float;precision highp int;\n" + s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); }); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name.replace("[0]", ""); u[n] = gl.getUniformLocation(p, n); } return { p, u }; };
  const kopf = `layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec3 aC;layout(location=3) in float aT;uniform mat4 uM,uVP,uL;uniform float uH[${N}];
  vec4 welt(){vec4 p=uM*vec4(aP,1.);int t=int(aT+.5);if(t<${N})p.y+=uH[t];return p;}`;
  const pBild = prog(kopf + `out vec3 vN,vC,vW;out vec4 vL;void main(){vec4 w=welt();vW=w.xyz;vN=mat3(uM)*aN;vC=aC;vL=uL*w;gl_Position=uVP*w;}`,
  `in vec3 vN,vC,vW;in vec4 vL;out vec4 o;uniform highp sampler2DShadow uS;uniform vec3 uSonne,uAuge;uniform float uBoden;
  float schatten(vec3 n){vec3 p=vL.xyz/vL.w*.5+.5;if(any(lessThan(p.xy,vec2(0)))||any(greaterThan(p.xy,vec2(1))))return 1.;float b=.0009+.0022*(1.-max(dot(n,uSonne),0.)),s=0.;float w=6.283*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));mat2 r=mat2(cos(w),sin(w),-sin(w),cos(w));
  for(int i=0;i<16;i++){float k=sqrt((float(i)+.5)/16.),a=float(i)*2.39996;s+=texture(uS,vec3(p.xy+r*vec2(cos(a),sin(a))*k*(uBoden>.5?.0042:.0019),p.z-b));}return s/16.;}
  void main(){vec3 n=normalize(vN);float s=schatten(n);if(uBoden>.5){float a=(1.-s)*.5;o=vec4(vec3(.10,.08,.12)*a,a);return;}
  float d=max(dot(n,uSonne),0.);vec3 h=normalize(uSonne+normalize(uAuge-vW));vec3 amb=mix(vec3(.27,.30,.37),vec3(.50,.57,.66),n.y*.5+.5);vec3 c=vC*(amb*mix(.82,1.,s)+vec3(.86,.79,.67)*d*s)+vec3(.06)*pow(max(dot(n,h),0.),36.)*s;c=c/(1.+max(c-.8,0.)*.45);o=vec4(pow(c,vec3(1./2.2)),1.);}`);
  const pSchatten = prog(kopf + `void main(){gl_Position=uL*welt();}`, `void main(){}`);
  const laden = m => { const vao = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(m.d), gl.STATIC_DRAW); [[3,0],[3,12],[3,24],[1,36]].forEach(([n, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, o); }); return { vao, n: m.d.length/10 }; };
  const bm = netz(); bm.tile = 255; viereck(bm, [-40,0,40],[40,0,40],[40,0,-40],[-40,0,-40], F.weiss);
  const gBrett = laden(M), gBoden = laden(bm), gF = Object.fromEntries(["weiss", ...DATEN.clubs.map((_, i) => "club" + i)].map(f => [f, laden(figur(f))]));
  const G = 2048, tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, G, G); [[gl.TEXTURE_MIN_FILTER, gl.LINEAR],[gl.TEXTURE_MAG_FILTER, gl.LINEAR],[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0); gl.drawBuffers([gl.NONE]); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const sonne = V.norm([-.62, 1.0, .38]), licht = (() => { const v = blick(sonne.map(x => x*20), [0,0,0], [0,1,0]), s = 15.5; return mul(new Float32Array([1/s,0,0,0, 0,1/s,0,0, 0,0,-1/20,0, 0,0,-1,1]), v); })();
  const eins = lage(0,0,0);

  // ---------- Figuren: jede Gruppe in ihrer Farbe, die weiße Figur bist du ----------
  const stand = (ort, dx, dz) => { const f = feldVon[ort]; return { x: f.x+dx, z: f.z+dz, h: f.h, i: felder.indexOf(f) }; };
  const steher = felder.filter(f => f.ort).flatMap(f => f.clubs.flatMap((c, n) => [{ f: "club" + c, ...stand(f.ort, .32-n*.3, .46+n*.12), w: -.2 }]));
  const platz = [-.42, .56], anfang = DATEN.start || DATEN.orte[0].key;
  const ich = { ...stand(anfang, ...platz), y: 0, weg: null, t: 0 };
  const feldBei = (x, z) => { let b = null, d = 1; felder.forEach((f, i) => { const e = Math.hypot(f.x-x, f.z-z); if (e < d) { d = e; b = i; } }); return b; };

  // ---------- Zustand ----------
  const hub = new Float32Array(N), heben = new Float32Array(N); const start = performance.now(); let maus = [0,0], cam = [0,0,0], ziel = -1, hoch = new Set(), sichtbar = true, laeuft = false, VP, auge, letzte = 0;
  const folge = felder.map(f => { const d = Math.hypot(f.x-3.4, f.z-3); return ruhig ? -9 : .1 + d*.09 + rnd()*.12; }); const introEnde = Math.max(...folge) + .8;
  const fall = t => { if (t <= 0) return 13; if (t >= .7) return 0; const p = t/.7; return p < .72 ? 13*(1-(p/.72)**2) : .28*Math.sin((p-.72)/.28*Math.PI); };
  function kamera(w, h) { const schmal = w/h < 1.2, asp = w/h, az = -.06 + cam[0]*.08, el = (schmal ? .95 : .74) + cam[1]*.04 + cam[2]*.3, fov = .42; const dist = schmal ? 52/asp : Math.max(47, 77/asp);
    const zp = [0, 0, .4]; auge = [zp[0]+Math.sin(az)*Math.cos(el)*dist, Math.sin(el)*dist, zp[2]+Math.cos(az)*Math.cos(el)*dist]; const f = 1/Math.tan(fov/2), n = 1, r = 160; const ox = schmal ? 0 : -.39, oy = schmal ? .03 : -.2;
    VP = mul(new Float32Array([f/asp,0,0,0, 0,f,0,0, ox,oy,(r+n)/(n-r),-1, 0,0,2*r*n/(n-r),0]), blick(auge, zp, [0,1,0])); }
  const zeichnen = (P, mit) => { const setz = m => gl.uniformMatrix4fv(P.u.uM, false, m), los = g => { gl.bindVertexArray(g.vao); gl.drawArrays(gl.TRIANGLES, 0, g.n); }; setz(eins); los(gBrett);
    for (const s of steher) if (hub[s.i] < 12) { setz(lage(s.x, s.h+hub[s.i], s.z, s.w, 1.65)); los(gF[s.f]); } if (hub[ich.i] < 12) { setz(lage(ich.x, ich.h+ich.y+(ich.weg ? 0 : hub[ich.i]), ich.z, .12, 1.65)); los(gF.weiss); }
    if (mit) mit(setz, los); };
  function bild(jetzt) { const t = (jetzt-start)/1000, dt = Math.max(0, Math.min(.05, (jetzt-letzte)/1000 || .016)); letzte = jetzt; let aktiv = t < introEnde;
    const w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(2, devicePixelRatio || 1); if (canvas.width !== Math.round(w*dpr) || canvas.height !== Math.round(h*dpr)) { canvas.width = Math.round(w*dpr); canvas.height = Math.round(h*dpr); }
    const zs = [maus[0], maus[1], Math.min(1, scrollY/(h || 1))]; for (let i = 0; i < 3; i++) { const d = zs[i]-cam[i]; if (ruhig) { if (i < 2) continue; } cam[i] = ruhig ? 0 : cam[i] + d*Math.min(1, dt*5); if (!ruhig && Math.abs(d) > .002) aktiv = true; }
    for (let i = 0; i < N; i++) { const z = i === ziel ? .4 : hoch.has(i) ? .3 : 0, d = z-heben[i]; heben[i] += ruhig ? d : d*Math.min(1, dt*12); if (Math.abs(d) > .003) aktiv = true; hub[i] = fall(t-folge[i]) + heben[i]; }
    if (ich.weg) { aktiv = true; ich.t += dt/.2; const k = Math.floor(ich.t); if (k >= ich.weg.length-1) { const e = ich.weg.at(-1); Object.assign(ich, { x: e.x, z: e.z, h: e.h, i: e.i, y: 0, weg: null }); } else { const a = ich.weg[k], b = ich.weg[k+1], p = ich.t-k; ich.x = a.x+(b.x-a.x)*p; ich.z = a.z+(b.z-a.z)*p; ich.h = a.h+(b.h-a.h)*p; ich.y = Math.sin(p*Math.PI)*.95; ich.i = b.i; } }
    kamera(w, h);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0,0,G,G); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(pSchatten.p); gl.uniformMatrix4fv(pSchatten.u.uL, false, licht); gl.uniform1fv(pSchatten.u.uH, hub); zeichnen(pSchatten);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0,0,canvas.width,canvas.height); gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT); const u = pBild.u; gl.useProgram(pBild.p); gl.uniformMatrix4fv(u.uL, false, licht); gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform1fv(u.uH, hub); gl.uniform3fv(u.uSonne, sonne); gl.uniform3fv(u.uAuge, auge); gl.uniform1i(u.uS, 0); gl.uniform1f(u.uBoden, 0);
    zeichnen(pBild, (setz, los) => { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.uniform1f(u.uBoden, 1); setz(eins); los(gBoden); gl.disable(gl.BLEND); });
    schilder(w, h, t); if (!buehne.classList.contains("bereit")) buehne.classList.add("bereit"); if (t > introEnde) buehne.classList.add("fertig");
    if (aktiv && sichtbar) requestAnimationFrame(bild); else laeuft = false; }
  const wecken = () => { if (!laeuft && sichtbar) { laeuft = true; letzte = performance.now(); requestAnimationFrame(bild); } };
  const proj = (x, y, z) => { const c = [0,1,3].map(r => VP[r]*x + VP[4+r]*y + VP[8+r]*z + VP[12+r]); return [c[0]/c[2], c[1]/c[2]]; };
  const knoepfe = [...buehne.querySelectorAll("[data-ort]")], namen = [...buehne.querySelectorAll("[data-stadt]")];
  // Liegt direkt dahinter ein anderer Spielort, steht das Schild daneben statt darüber und verdeckt ihn nicht
  knoepfe.forEach(k => { const f = feldVon[k.dataset.ort]; k.classList.toggle("seite", felder.some(o => o.ort && o !== f && f.z-o.z > 0 && f.z-o.z < 5 && Math.abs(o.x-f.x) < 2.5)); });
  const HOEHE = { kirche: 1.75, zikkurat: 1.15 };
  function schilder(w, h) { const setz = (k, f, hoehe) => { const [a, b] = proj(f.x, f.h+hoehe+heben[felder.indexOf(f)], f.z-.25); const B = k.offsetWidth/2+6; const X = Math.max(B, Math.min(w-B, (a*.5+.5)*w)); k.style.transform = `translate(${X.toFixed(1)}px,${((.5-b*.5)*h).toFixed(1)}px) translate(-50%,-100%)`; };
  for (const k of knoepfe) { const f = feldVon[k.dataset.ort]; if (!k.classList.contains("seite")) { setz(k, f, HOEHE[f.bau] || 1.15); continue; }
      const [a, b] = proj(f.x+1.15, f.h+.25+heben[felder.indexOf(f)], f.z); k.style.transform = `translate(${Math.min(w-k.offsetWidth-4, (a*.5+.5)*w).toFixed(1)}px,${((.5-b*.5)*h).toFixed(1)}px) translate(0,-50%)`; } for (const k of namen) setz(k, stadtVon[k.dataset.stadt], .4); }

  // Zu einem Ort hüpfen und alle Felder der gewählten Gruppe anheben
  buehne.zeige = (ort, gruppe = []) => { hoch = new Set(gruppe.filter(o => feldVon[o]).map(o => felder.indexOf(feldVon[o])));
    if (feldVon[ort]) { const e = stand(ort, ...platz); if (ruhig) Object.assign(ich, e, { y: 0 }); else { const l = Math.hypot(e.x-ich.x, e.z-ich.z), n = Math.max(2, Math.round(l/1.45)), a = { x: ich.x, z: ich.z, h: ich.h, i: ich.i }; if (l > .05) { ich.weg = Array.from({ length: n+1 }, (_, k) => { if (!k) return a; if (k === n) return e; const x = a.x+(e.x-a.x)*k/n, z = a.z+(e.z-a.z)*k/n, i = feldBei(x, z), f = felder[i] || e; return { x: (x+f.x)/2, z: (z+f.z)/2, h: (f.h || .4) + (f.art === "wald" ? .35 : f.art === "huegel" ? .3 : 0), i: i ?? e.i }; }); ich.t = 0; } } }
    wecken(); };
  function treffer(ev) { if (!VP) return -1; const r = canvas.getBoundingClientRect(), mx = (ev.clientX-r.left)/r.width*2-1, my = 1-(ev.clientY-r.top)/r.height*2; let b = -1, d = .09; const a = r.width/r.height; felder.forEach((f, i) => { const [x, y] = proj(f.x, f.h, f.z), e = Math.hypot((x-mx)*a, (y-my)*1.35); if (e < d) { d = e; b = i; } }); return b; }
  buehne.addEventListener("pointermove", ev => { if (ev.pointerType === "touch") return; maus = [ev.clientX/innerWidth*2-1, ev.clientY/innerHeight*2-1]; const s = ev.target.closest?.("[data-ort]"), n = ev.target === canvas ? treffer(ev) : s ? felder.indexOf(feldVon[s.dataset.ort]) : -1; canvas.style.cursor = n >= 0 && felder[n].ort ? "pointer" : ""; ziel = n >= 0 && felder[n].ort ? n : -1; wecken(); });
  buehne.addEventListener("pointerleave", () => { ziel = -1; wecken(); });
  canvas.addEventListener("click", ev => { const n = treffer(ev); if (n >= 0 && felder[n].ort) knoepfe.find(k => k.dataset.ort === felder[n].ort)?.click(); });
  new IntersectionObserver(([e]) => { sichtbar = e.isIntersecting; wecken(); }).observe(buehne); addEventListener("resize", wecken); addEventListener("scroll", wecken, { passive: true });
  canvas.addEventListener("webglcontextlost", () => buehne.classList.add("ohne-3d"));
  wecken();
})();
