// LightBeat visuals: five looks that follow the beat, the breaks and the drops.
// Plain WebGL + canvas, no libraries. app.js hands over one signal per frame:
//   beat   beats since bar 1 (a whole number exactly on the beat; divisible by 4 on the "1")
//   kick   1 on the kick, falling to 0      level, low   loudness now, 0-1
//   open   1 while the kick plays, 0 in breaks (smoothed)
//   build  0-1 through a build              drop   1 at the start of a drop, 0 four bars later
//   ahead(i)  level i/8 beats from now (file) or ago (microphone)
//   scope(beat) -> [min, max] of the audio around that beat, or null
// The kick moves shapes and lights small areas. Nothing flashes the whole screen.

export const MODES = ['scope', 'tunnel', 'name', 'vinyl', 'wave'];

const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const HEAD = `precision highp float;
uniform vec2 res;uniform float time,beat,kick,level,low,open_,build,drop,pos,aspect;
const vec3 ORANGE=vec3(.94,.54,.14),CORAL=vec3(1.,.48,.27),CYAN=vec3(.25,.82,1.),VIOLET=vec3(.77,.55,1.),PALE=vec3(.81,.815,.82);
float hash(vec2 v){return fract(sin(dot(v,vec2(127.1,311.7)))*43758.5453);}
`;

const TUNNEL = HEAD + `uniform sampler2D ahead;
void main(){
  vec2 uv=(gl_FragCoord.xy-.5*res)/min(res.x,res.y);
  // The road bends slowly; a build twists and squeezes it, the drop throws it open.
  float width=mix(.30,.46,open_)*(1.-.45*build)*(1.+.5*drop*drop);
  uv+=.05*vec2(sin(beat*.196),cos(beat*.147));
  float r=length(uv),a=atan(uv.y,uv.x);
  float depth=width/max(r,.004);              // 1 = at the edge near us
  float z=depth*2.2;                          // beats ahead of us
  float tw=a+.18*sin(beat*.098+z*.12)+build*z*.22;
  float along=z+beat;
  float ring=floor(along),fr=fract(along);
  float n=16.;float seg=tw/6.28318*n;float sid=floor(mod(seg,n)),fs=fract(seg);
  float aa=min(.5,.012*z+.01);
  float edgeZ=smoothstep(.04+aa,.02,min(fr,1.-fr)),edgeA=smoothstep(.03+aa*.5,.015,min(fs,1.-fs));
  // Each panel shows how loud the music is when we get there.
  float lv=texture2D(ahead,vec2(clamp(z/32.,0.,1.),.5)).r;
  float lit=step(hash(vec2(sid,mod(ring,64.))),lv*lv*.9);
  float one=step(mod(ring+.5,4.),1.);
  vec3 hue=mix(CYAN,VIOLET,smoothstep(0.,1.,.5+.5*sin(a+beat*.05)));
  hue=mix(hue,CORAL,clamp(build*.9+drop*.7,0.,1.));
  vec3 col=hue*lit*(.16+.5*lv)*(1.-.5*abs(fs-.5));
  col+=PALE*edgeA*.10+mix(PALE*.28,ORANGE*1.2,one)*edgeZ;
  // The kick runs away from us down the tunnel as a ring of light.
  float wave=exp(-pow((z-(1.-kick)*9.)*.55,2.))*kick*1.3;
  col+=mix(ORANGE,CORAL,build)*wave*(.35+.65*lit);
  col*=exp(-z*.085)*smoothstep(0.,.05,r);
  col+=mix(CYAN*.5,ORANGE,max(build,drop))*exp(-r*r*(90.-60.*build))*(.25+.7*level+.6*build);
  col+=ORANGE*drop*exp(-abs(r-(1.-drop)*1.6)*14.)*.7;
  gl_FragColor=vec4(pow(col/(1.+.35*col),vec3(.85)),1.);
}`;

const VINYL = HEAD + `uniform sampler2D track,label;
void main(){
  vec2 uv=(gl_FragCoord.xy-.5*res)/min(res.x,res.y);
  float cam=.10*sin(time*.13);
  float tall=aspect<1.?1.:0.;
  vec3 ro=vec3(cam*3.,2.25-.25*build+.55*tall,-2.05+.2*build+.75*tall),ta=vec3(0.,-.02,-.02);
  vec3 f=normalize(ta-ro),s=normalize(cross(vec3(0.,1.,0.),f)),u=cross(f,s);
  float zoom=(aspect<1.?1.2:1.42)*(1.+.02*kick);
  vec3 rd=normalize(uv.x*s+uv.y*u+zoom*f);
  vec3 col=vec3(.018,.02,.024)+vec3(.03,.034,.04)*smoothstep(-.9,.9,uv.y);
  float t=-ro.y/rd.y;vec2 q=(ro+rd*t).xz;float r=length(q);
  // light on the table around the record
  col+=mix(CYAN*.35,ORANGE,.35+.65*max(build,drop))*exp(-max(r-1.,0.)*3.4)*(.10+.55*kick*open_+.25*build);
  float px=1.6*t/min(res.x,res.y)/zoom;
  if(r<1.01){
    float spin=time*3.4907;                   // 33 1/3 rpm
    float an=atan(q.y,q.x),ra=an+spin;
    float disc=smoothstep(1.,1.-px,r);
    vec3 v=vec3(.012,.013,.015);
    if(r>.355){
      float g=clamp((.97-r)/(.97-.40),0.,1.); // 0 = outer edge = start of the track
      float amp=r<.965&&r>.395?texture2D(track,vec2(g,.5)).r:0.;
      // The groove itself: its light follows the track's waveform.
      float fine=.5+.5*sin(r*640.+sin(ra*37.)*amp*1.6);
      float gleam=pow(abs(cos(an-.75)),26.)+.7*pow(abs(cos(an+.95)),34.);
      vec3 played=mix(vec3(.30,.31,.33),ORANGE,step(g,pos));
      v+=gleam*vec3(.42,.45,.5)*(.35+.65*fine)*(.4+.8*amp);
      v+=played*amp*amp*(.10+.13*fine)*(.75+.25*sin(ra*2.));
      float needle=exp(-pow((g-pos)*110.,2.));
      v+=ORANGE*needle*(.55+1.6*kick);
      v+=mix(CYAN,CORAL,max(build,drop))*exp(-pow((r-.36-(1.-kick)*.62)*13.,2.))*kick*open_*.55*(.3+amp);
    }else if(r>.03){
      vec2 l=vec2(cos(ra),sin(ra))*r/.35;
      v=texture2D(label,l*.5+.5).rgb*(.82+.18*sin(an*1.-.7));
      v*=smoothstep(.352,.352-px,r);
    }
    v*=smoothstep(.028,.03+px,r);
    v+=vec3(.5)*smoothstep(px*2.,0.,abs(r-.992))*.35;
    col=mix(col,v,disc);
  }
  // tonearm, from its base to the needle
  float gr=.97-pos*(.97-.40);
  vec2 tip=vec2(.55,.835)*gr*vec2(1.,-.62)/length(vec2(.55,.835*.62)),base=vec2(1.12,.62);
  vec2 pa=q-tip,ba=base-tip;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);
  float d=length(pa-ba*h);
  col=mix(col,vec3(0.),.5*smoothstep(.07,.0,length(pa-ba*h-vec2(.03,-.04))));
  col=mix(col,vec3(.62,.64,.67)*(.6+.4*h),smoothstep(.017+px,.017,d));
  col=mix(col,vec3(.16,.17,.19),smoothstep(.12+px,.12,length(q-base)));
  col=mix(col,vec3(.5,.52,.55),smoothstep(.05+px,.05,length(q-base)));
  vec2 dir=normalize(ba),hq=vec2(dot(pa,dir),dot(pa,vec2(-dir.y,dir.x)));
  col=mix(col,mix(vec3(.75,.77,.8),ORANGE,.3+.7*kick),smoothstep(px,0.,max(abs(hq.x-.05)-.075,abs(hq.y)-.036)));
  gl_FragColor=vec4(pow(col,vec3(.8)),1.);
}`;

const WAVE = HEAD + `uniform float me,count;
void main(){
  vec2 uv=gl_FragCoord.xy/res;
  // One swell per beat, or per two beats when the music is fast. It enters at the
  // left edge of phone 1 and leaves at the right edge of the last phone.
  float x=(me+uv.x)/count;
  float ph=fract(beat*.5)*1.45-.2;
  float d=x-ph;float w=mix(.26,.14,build);
  float s=exp(-d*d/(w*w))*smoothstep(.0,.08,ph+.2);
  float bar=mod(floor(beat*.5),4.);
  vec3 a=bar<1.?ORANGE:bar<2.?CORAL:bar<3.?VIOLET:CYAN;
  float lines=.75+.25*sin((uv.y+.05*sin(uv.x*5.+beat*.8))*60.);
  float shape=smoothstep(.0,.25,s-.55*abs(uv.y-.5)*(1.-.6*open_));
  vec3 col=vec3(.02,.022,.027)+a*shape*(.35+.55*s)*lines*(.35+.65*open_);
  col+=PALE*pow(s,8.)*.18*open_*shape;
  col+=a*.05*(1.-uv.y)*level;
  gl_FragColor=vec4(col,1.);
}`;

const PVS = `attribute vec4 a;attribute vec4 b;
uniform float time,beat,kick,build,open_,drop,form,aspect,size;varying vec3 col;varying float al;
mat2 rot(float t){return mat2(cos(t),-sin(t),sin(t),cos(t));}
void main(){
  // a.xy = place in the name, b = random numbers
  float f=clamp(form*1.6-b.x*.6,0.,1.);f=f*f*(3.-2.*f);
  float ang=b.y*6.2832+time*(.10+.22*b.z)*(1.+build*5.);
  float rad=(.35+1.15*b.w)*(1.-.62*build);
  vec3 cloud=vec3(cos(ang)*rad,(b.z-.5)*1.7*(1.-.55*build)+.08*sin(time*.6+b.x*20.),sin(ang)*rad);
  vec3 name=vec3(a.xy,0.);
  float push=kick*(.05+.16*b.x*b.x)*open_+drop*drop*kick*.35*b.w*b.w;
  vec3 away=normalize(vec3(a.xy*.8+(b.yz-.5)*.6,b.w-.5+.001));
  name+=away*push;
  vec3 v=mix(cloud,name,f);
  v.xz=rot(.22*sin(time*.21)*(1.-.5*f)+.10*sin(beat*.3927))*v.xz;
  v.yz=rot(-.10+.05*sin(time*.17))*v.yz;
  float z=v.z+2.6;
  float sc=aspect<1.?1.62*aspect:min(1.75,1.62*aspect);
  gl_Position=vec4(v.x*sc/aspect*(1./z)*1.45,v.y*sc*(1./z)*1.45,0.,1.);
  gl_PointSize=size*(.55+.9*b.w)*(1.+.5*kick*f)*2.6/z;
  vec3 warm=mix(vec3(.94,.54,.14),vec3(1.,.48,.27),b.y),cold=mix(vec3(.25,.82,1.),vec3(.77,.55,1.),b.y);
  vec3 set=mix(vec3(.81,.815,.82),warm,smoothstep(.55,.9,b.z)*.9);
  col=mix(mix(cold,warm,build),set,f)*(1.+.7*kick*f*open_);
  al=mix(.5,.85,f)*clamp(1.6-z*.35,.15,1.);
}`;
const PFS = `precision mediump float;varying vec3 col;varying float al;
void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(col,1.)*smoothstep(.5,.12,d)*al;}`;

const G = { scope: '#161719', ruler: '#1b1c1f', bar: '#3b3e43', beat: '#2e3135', sub: '#25272b', centre: '#4a4e54', text: '#b8bcc2', dim: '#6f747b', accent: '#f08a24', wave: '#cfd0d2' };

export class Visuals {
  constructor(glCanvas, flatCanvas) {
    this.glc = glCanvas; this.flat = flatCanvas; this.g2 = flatCanvas.getContext('2d');
    this.mode = 'scope'; this.name = 'CLAES LANNG'; this.title = 'LightBeat'; this.me = 0; this.count = 1;
    this.quality = 1; this.slow = 0; this.last = 0; this.progs = {};
    this.initGL();
    glCanvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.gl = null; });
    glCanvas.addEventListener('webglcontextrestored', () => { this.progs = {}; this.initGL(); });
  }
  initGL() {
    const gl = this.gl = this.glc.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) return;
    this.quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.aheadData = new Uint8Array(256);
    this.tex = { ahead: this.makeTex(256, this.aheadData), track: this.makeTex(1024, new Uint8Array(1024)), label: gl.createTexture() };
    this.setName(this.name); this.setTrack(this.trackPeaks); this.setTitle(this.title);
  }
  makeTex(w, data) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, w, 1, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, data);
    this.texParams(); return t;
  }
  texParams() {
    const gl = this.gl;
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  }
  /** Peaks of the whole track (any length, 0-1) for the record's groove. */
  setTrack(peaks) {
    this.trackPeaks = peaks;
    if (!this.gl) return;
    const d = new Uint8Array(1024);
    for (let i = 0; i < 1024; i++) d[i] = 255 * (peaks ? peaks[Math.floor(i * peaks.length / 1024)] : 0.35 + 0.25 * Math.sin(i * 0.05) * Math.sin(i * 0.31));
    const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.tex.track);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1024, 1, gl.LUMINANCE, gl.UNSIGNED_BYTE, d);
  }
  /** The record's label. */
  setTitle(title) {
    this.title = title;
    if (!this.gl) return;
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const g = c.getContext('2d');
    g.fillStyle = G.accent; g.fillRect(0, 0, 512, 512);
    g.fillStyle = '#161719'; g.fillRect(0, 246, 512, 266);
    g.textAlign = 'center';
    const fit = (s, size, max, y, color) => { do { g.font = `800 ${size}px Archivo, system-ui, sans-serif`; size -= 2; } while (size > 16 && g.measureText(s).width > max); g.fillStyle = color; g.fillText(s, 256, y); };
    fit(this.name, 58, 370, 170, '#161719');
    const words = title.split(/\s+/); let l1 = '', l2 = '';
    for (const w of words) if (!l2 && (l1 + ' ' + w).length <= 20) l1 = (l1 + ' ' + w).trim(); else l2 = (l2 + ' ' + w).trim();
    if (l2.length > 24) l2 = l2.slice(0, 23) + '…';
    fit(l1, 40, 400, 346, '#e8eaed'); if (l2) fit(l2, 32, 350, 392, '#b8bcc2');
    const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.tex.label);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); this.texParams();
  }
  /** Turns the name into points. */
  setName(name) {
    this.name = name || 'LIGHTBEAT';
    if (!this.gl) return;
    const c = document.createElement('canvas'), W = c.width = 900, H = c.height = 460, g = c.getContext('2d', { willReadFrequently: true });
    const lines = this.name.length > 7 && this.name.includes(' ') ? [this.name.slice(0, this.name.indexOf(' ')), this.name.slice(this.name.indexOf(' ') + 1)] : [this.name];
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    let size = lines.length > 1 ? 215 : 300;
    do { g.font = `800 ${size}px Archivo, system-ui, sans-serif`; size -= 4; } while (size > 40 && Math.max(...lines.map(l => g.measureText(l).width)) > W - 40);
    lines.forEach((l, i) => g.fillText(l, W / 2, H / 2 + (i - (lines.length - 1) / 2) * size * 0.95));
    const px = g.getImageData(0, 0, W, H).data, spots = [];
    for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (px[(y * W + x) * 4 + 3] > 128) spots.push(x, y);
    const n = this.points = 14000, d = new Float32Array(n * 8);
    for (let i = 0; i < n; i++) {
      const s = spots.length ? 2 * Math.floor(Math.random() * spots.length / 2) : 0;
      d.set([((spots[s] || 0) + Math.random() * 2 - W / 2) / (W / 2), (H / 2 - (spots[s + 1] || 0) - Math.random() * 2) / (W / 2), 0, 0, Math.random(), Math.random(), Math.random(), Math.random()], i * 8);
    }
    const gl = this.gl; this.pbuf ||= gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.pbuf); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
    this.form = 0;
    this.setTitle(this.title);
  }
  program(key, vs, fs) {
    if (this.progs[key]) return this.progs[key];
    const gl = this.gl, p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(key, gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    const loc = {};
    return this.progs[key] = { p, u: n => loc[n] !== undefined ? loc[n] : (loc[n] = gl.getUniformLocation(p, n)) };
  }
  size(cv, max) {
    const w = cv.clientWidth, h = cv.clientHeight;
    const k = Math.min(window.devicePixelRatio || 1, max), W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    return [w, h, k];
  }
  draw(S, now) {
    const dt = Math.min(0.1, (now - this.last) / 1000 || 0.016); this.last = now;
    // Too slow for smooth motion? Draw fewer pixels.
    this.slow = this.slow * 0.97 + (dt > 0.026 ? 0.03 : 0);
    if (this.slow > 0.6 && this.quality > 0.5) { this.quality *= 0.8; this.slow = 0; }
    const flat = this.mode === 'scope' || !this.gl;
    this.flat.hidden = !flat; this.glc.hidden = flat;
    if (flat) return this.drawScope(S);
    const gl = this.gl;
    this.size(this.glc, (this.mode === 'name' ? 2 : 1.5) * this.quality);
    gl.viewport(0, 0, this.glc.width, this.glc.height);
    const P = this.mode === 'name' ? this.program('name', PVS, PFS) : this.program(this.mode, VS, { tunnel: TUNNEL, vinyl: VINYL, wave: WAVE }[this.mode]);
    gl.useProgram(P.p);
    const set = (n, v) => { const l = P.u(n); if (l) gl.uniform1f(l, v); };
    set('time', (now / 1000) % 3600); set('beat', S.beat % 4096); set('kick', S.kick); set('level', S.level); set('low', S.low);
    set('open_', S.open); set('build', S.build); set('drop', S.drop); set('pos', S.pos); set('aspect', this.glc.width / this.glc.height);
    set('me', this.me); set('count', this.count);
    if (P.u('res')) gl.uniform2f(P.u('res'), this.glc.width, this.glc.height);
    gl.clearColor(0.03, 0.034, 0.04, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    if (this.mode === 'name') {
      // Together while the kick plays; apart in the break; back on the first kick.
      const target = S.open > 0.5 ? 1 : 0;
      this.form += (target - this.form) * (1 - Math.exp(-dt * (target ? 7 : 1.6)));
      set('form', this.form); set('size', this.glc.width / this.glc.clientWidth * (this.glc.clientWidth < 600 ? 2.6 : 3.6));
      gl.bindBuffer(gl.ARRAY_BUFFER, this.pbuf);
      ['a', 'b'].forEach((n, i) => { const l = gl.getAttribLocation(P.p, n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, i * 16); });
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      gl.drawArrays(gl.POINTS, 0, this.points);
      gl.disable(gl.BLEND);
      return;
    }
    if (this.mode === 'tunnel') {
      for (let i = 0; i < 256; i++) this.aheadData[i] = 255 * Math.min(1, S.ahead(i));
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex.ahead);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 1, gl.LUMINANCE, gl.UNSIGNED_BYTE, this.aheadData);
      gl.uniform1i(P.u('ahead'), 0);
    }
    if (this.mode === 'vinyl') {
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.tex.label); gl.uniform1i(P.u('label'), 1);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex.track); gl.uniform1i(P.u('track'), 0);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    const l = gl.getAttribLocation(P.p, 'p'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  /** Smartscope: a 2-bar window locked to the bar grid, written from left to right. */
  drawScope(S) {
    const [w, h, k] = this.size(this.flat, 2), g = this.g2;
    g.setTransform(k, 0, 0, k, 0, 0);
    g.fillStyle = G.scope; g.fillRect(0, 0, w, h);
    const top = Math.max(54, h * 0.13), bot = h - Math.max(120, h * 0.2), rule = 24, y0 = top + rule, mid = (y0 + bot) / 2, half = (bot - y0) / 2;
    g.fillStyle = G.ruler; g.fillRect(0, top, w, rule);
    for (let i = 0; i <= 32; i++) {
      const x = Math.round(i / 32 * w) + 0.5, big = i % 16 === 0, beat = i % 4 === 0;
      if (!beat && w < 500 && i % 2) continue;
      g.strokeStyle = big ? G.bar : beat ? G.beat : G.sub; g.lineWidth = big ? 1.5 : 1;
      g.beginPath(); g.moveTo(x, beat ? top + (big ? 0 : 10) : y0); g.lineTo(x, bot); g.stroke();
    }
    const win = ((S.beat % 8) + 8) % 8, start = S.beat - win, bar = Math.floor(start / 4);
    g.fillStyle = G.dim; g.font = '12px Archivo, system-ui, sans-serif'; g.textBaseline = 'middle';
    for (let b = 0; b < 8; b++) if (w > 500 || b % 4 === 0) g.fillText(Math.max(1, bar + 1 + (b >> 2)) + (b % 4 ? '.' + (b % 4 + 1) : ''), b / 8 * w + 6, top + rule / 2);
    g.strokeStyle = G.centre; g.beginPath(); g.moveTo(0, mid); g.lineTo(w, mid); g.stroke();
    const px = win / 8 * w, step = w > 700 ? 1.5 : 1;
    // The latest kick gives the whole trace a small push, like a speaker cone.
    const zoom = half * 0.92 * (1 + 0.10 * S.kick * S.open);
    const part = (x0, x1, base, alpha) => {
      const up = [], dn = [];
      for (let x = x0; x <= x1; x += step) { const v = S.scope(base + x / w * 8, 8 * step / w); if (v) { up.push(x, mid - v[1] * zoom); dn.push(x, mid - v[0] * zoom); } }
      if (up.length < 4) return;
      g.beginPath(); g.moveTo(up[0], up[1]);
      for (let i = 2; i < up.length; i += 2) g.lineTo(up[i], up[i + 1]);
      for (let i = dn.length - 2; i >= 0; i -= 2) g.lineTo(dn[i], dn[i + 1]);
      g.closePath(); g.globalAlpha = alpha * 0.62; g.fillStyle = S.build > 0.02 ? mixHex(G.wave, '#ff7a45', S.build * 0.8) : G.wave; g.fill();
      g.globalAlpha = alpha; g.strokeStyle = g.fillStyle; g.lineWidth = 1; g.stroke(); g.globalAlpha = 1;
    };
    part(0, px, start, 1);
    part(Math.min(w, px + 6), w, start - 8, 0.32);
    // beats already written: a mark that glows on the kick
    const bx = Math.floor(win) / 8 * w, glow = S.kick * S.open;
    if (glow > 0.01) {
      const gr = g.createLinearGradient(bx, 0, bx + w / 8, 0);
      gr.addColorStop(0, `rgba(240,138,36,${0.42 * glow})`); gr.addColorStop(1, 'rgba(240,138,36,0)');
      g.fillStyle = gr; g.fillRect(bx, y0, w / 8, bot - y0);
    }
    if (S.drop > 0.01) {
      g.strokeStyle = `rgba(240,138,36,${0.7 * S.drop})`; g.lineWidth = 3; g.strokeRect(1.5, y0, w - 3, bot - y0);
    }
    g.fillStyle = G.accent; g.globalAlpha = 0.6 + 0.4 * glow; g.fillRect(px - 1, top, 2.5, bot - top); g.globalAlpha = 1;
  }
}
function mixHex(a, b, t) {
  const p = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)), x = p(a), y = p(b);
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`;
}
