export async function createGallery(canvas, full = false) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: true,
    stencil: false,
    powerPreference: 'low-power',
    preserveDrawingBuffer: false,
    failIfMajorPerformanceCaveat: !full,
  });
  if (!gl) throw new Error('WebGL 2 unavailable');
  const hdr =
    !!gl.getExtension('EXT_color_buffer_float') &&
    !!gl.getExtension('OES_texture_float_linear');
  const vert = `#version 300 es
 precision highp float;
 out vec2 uv;
 void main(){
   uv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
   gl_Position=vec4(uv*2.-1.,0.,1.);
 }`;
  const common = `#version 300 es
 precision highp float;
 uniform float T,K,pulse,scene,dim,press,burst,flow,paper;
 uniform vec2 turn;
 const float pi=3.14159265, tau=6.2831853;
 mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
 float rnd(float n){return fract(sin(n*.7351)*45531.397);}
 float h21(vec2 p){
   vec3 v=fract(p.xyx*vec3(.1031,.1030,.0973));v+=dot(v,v.yxz+33.33);
   return fract((v.x+v.y)*v.z);
 }
 float eject(){return (1.-smoothstep(.18,1.,burst))*smoothstep(0.,.22,burst);}
 float sq(float a){return a*a;}
 float bell(float x){return exp(-x*x);}
 float sat(float x){return clamp(x,0.,1.);}
 float noise(vec2 p){
   vec2 f=fract(p),i=floor(p);f=f*f*(3.-2.*f);
   return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x), mix(h21(i+vec2(0.,1.)),h21(i+1.),f.x),f.y);
 }
 float fbm(vec2 p){float a=.5,b=0.;for(int i=0;i<5;i++){b+=noise(p)*a;p=rot(.79)*p*2.11+2.3;a*=.52;}return b;}
 vec3 view(vec3 p){
   p.xz=rot(turn.x)*p.xz;p.yz=rot(turn.y)*p.yz;return p;
 }
 vec4 project(vec3 p){
   float d=1.-p.z*.139;
   return vec4(p.xy,-p.z*.37,d);
 }
 vec3 tint(float f){
   vec3 blue=mix(vec3(.025,.25,1.),vec3(.14,.81,1.55),smoothstep(-1.,-.3,f));
   vec3 gold=mix(vec3(1.42,.108,.037),vec3(1.65,.79,.25),smoothstep(.22,.92,f));
   return mix(mix(blue,vec3(.58,.24,1.22),smoothstep(-.44,-.04,f)),gold,smoothstep(-.13,.27,f));
 }
 vec3 weave(float t, float v){
    float b=t*3.+v*(1.03+K*.8)+.19*sin(t*2.+T*.42)+T*.21+.11*press*sin(t*8.+v*3.-flow);
    float a=t*2.+v*.36+sin(t*3.+T*.36)*.085+T*.105;
    float r=.586+.222*cos(b)+.044*cos(3.*a+T*.42)+.054*v+.07*press*(v+.8)*sin(6.*t-flow*.74+v);
    vec3 p=vec3(r*cos(a),r*sin(a),.455*sin(b)+.065*sin(3.*a-T*.64));
    p*=1.+pulse*.12*cos(b*2.-T*3.7+v)+.046*eject()*sin(t*4.+v*5.-burst*8.);
    p.yz=rot(-.67+.14*cos(T*.32))*p.yz;
    p.xz=rot(.26+.25*sin(T*.29))*p.xz;
    p.xy=rot(.25+.12*sin(T*.17))*p.xy;
    return view(p*.995);
 }
 vec3 petal(float u,float v,float id){
   float layer=floor(id/13.);
   float ar=id*tau/13.+.21*layer+T*.088;
   float s=sin(.51*ar+T*.35+id*9.31);
   float opening=.43+K*.84+.16*sin(T*.79+layer*.2)+.28*pulse+.64*press*layer;
   float q=u*(2.48-1.03*opening+.47*layer+.17*s);
   float a=ar+u*.79+v*(.186+.112*sin(pi*u))+.15*sin(u*5.+T*.4+id*4.)*u;
   float radius=.047+(.91-.16*layer)*(sin(q)/(1.13+.25*layer)+u*.17)*(.94+.06*s);
   radius-=.06*v*v*sin(u*2.2);
   float z=.53*(1.-cos(q))-.52+.059*v*v+.036*sin(5.*v+u*4.+T*.7+id)*u*u+.025*s+.18*layer;
   float spread=.31*pow(max(0.,sin(u*pi)),.68);
   a+=v*(spread-.18);
   vec3 p=vec3(radius*cos(a),radius*sin(a),z);
   p.yz=rot(-.34+.2*sin(T*.33))*p.yz;
   p.xz=rot(.25*cos(T*.29))*p.xz;
   float bloom = smoothstep(0.,1.,press);
   p.xy *= 1. + bloom * (.083+layer*.105)*u;
   p.z -= bloom*(.39+.10*layer)*u;
   p.xy=rot(.49*bloom*u*(1.-.86*layer)+.075*eject()*sin(u*7.-burst*13.+layer))*p.xy;
   return view(p*.895);
 }
 `;
  const baseFrag =
    common +
    `
 in vec2 uv;out vec4 frag;
 void main(){
    vec2 p=uv*2.-1.;
    float r=length(p);
    vec3 c=vec3(0.);
    if(scene<1.5){
       float n=fbm(p*3.+vec2(T*.025,T*-.03));
       vec3 v=scene<.5?mix(vec3(.17,.032,.016),vec3(.017,.05,.18),sat(.42-p.y*.64+p.x*.55)):mix(vec3(.01,.11,.094),vec3(.12,.034,.125),sat(.55+p.y*.6));
       c=v*(.4+.6*n)*exp(-2.6*r*r)*.44;
    }
    frag=vec4(c,1.);
 }`;
  const sheetVert =
    common +
    `
 uniform vec2 grid;
 out vec3 pos;
 out vec3 param;
 void main(){
   int N=int(grid.x)+1;
   float i=float(gl_VertexID%N)/grid.x;
   float j=float(gl_VertexID/N)/grid.y;
   float id=float(gl_InstanceID);
   float v=2.*j-1.;
   if(scene<.5){
     pos=weave(i*tau,v);
   }else{
     pos=petal(i,v,id);
   }
   param=vec3(i,j,id);
   gl_Position=project(pos);
 }`;
  const sheetFrag =
    common +
    `
 in vec3 pos;in vec3 param;out vec4 frag;
 void main(){
   float u=param.x,v=param.y,id=param.z,t=u*tau;
   vec3 n=normalize(cross(dFdx(pos),dFdy(pos)));
   vec3 eye=normalize(vec3(-pos.x,-pos.y,7.-pos.z));
   float facing=sat(abs(dot(n,eye)));
   float edge=pow(max(0.,1.-facing),2.3);
   vec3 refl=reflect(-eye,n);
   vec3 c;
   if(scene<.5){
     float w=v*106.+.12*sin(flow*4.+t*11.+v*2.);
     float y=abs(fract(w)-.5);
     float fw=max(.001,fwidth(w));
     float strand=mix((1.-smoothstep(.022,.098+fw*.53,y))*.22/(fw+.22),.058,smoothstep(.28,.65,fw));
     float flag=smoothstep(.8,1.,rnd(floor(w)+1.))*(1.-smoothstep(.32,.75,fw));
     float lane=1.5*flow+1.55*sin(flow*.77)*(v-.5)+press*sin(flow*2.+v*6.)*.74;
     float l=sin(v*11.+t*3.-T*.72-lane);
     float streak=bell((sin(v*7.-t+.64*T+lane))/.15);
     float a=pos.y*.62-pos.x*.75+.24*sin(t*3.-.55*T)+.15*cos(v*4.);
     vec3 color=tint(a*1.5);
     float key=pow(sat(dot(refl,normalize(vec3(-.6,.6,.7)))),10.);
     float spec=pow(abs(sin(v*4.+t*3.-.34*T)),18.);
     float lit=.21+.79*sq(sin(t*2.+v*1.7-T*.36-lane*.38));
     c=color*(.008+.10*lit+.18*edge+.15*key+.08*spec+.06*streak);
     c+=mix(color,vec3(1.),.24)*strand*(.5+lit*1.35+flag*1.5+streak+spec);
     c+=vec3(.95,.91,.82)*(.24*spec*edge+.34*key*edge+.18*strand*key);
     c*=.88+.12*l;
     float streaks=bell(sin(8.*t-3.4*lane-1.3*T+31.*v)*6.);
     c+=mix(color,vec3(.86,.93,1.),.44)*(press+eject())*streaks*(.16+strand*3.5);
     c*=.8+.5*pos.z;
     float trim=1.-smoothstep(.35,.51,abs(v-.5));
     c*=trim;
     frag=vec4(c,.18+.6*trim*lit);
   }else{
     // A nearly edge-on petal can interpolate a little beyond the mesh.
     // pow(negative, 7.) is undefined in GLSL. Even one NaN in the float
     // target spreads into a dark rectangle through all four bloom passes.
     u=sat(u);
     v=sat(v);
     float rip=abs(sin(65.*v+1.3*sin(u*7.+T*.55+id)));
     float ribs=pow(sat(1.-rip),3.);
     float silk=sq(sin(pi*v));
     float shine=pow(sat(.5+.5*dot(refl,normalize(vec3(-.65,.45,.55)))),15.);
     float back=pow(sat(.5+.5*dot(refl,normalize(vec3(.8,-.5,.45)))),8.);
     float tip=pow(u,7.);
     float fres=.14+.72*edge+.32*tip;
     vec3 a=mix(vec3(.012,.07,.43),vec3(.01,.81,.71),sat(u*.85+pos.y*.38+.4*v));
     vec3 b=mix(vec3(.32,.103,.71),vec3(1.1,.46,.32),sat(u*1.2-.33*v));
     vec3 dye=mix(a,b,smoothstep(.16,.93,.42+.28*pos.x-.37*pos.y+.29*id/39.+.15*sin(v*3.+u*6.-T*.21)));
     c=dye*(fres*.59+.1*silk+ribs*.14)+vec3(.44,.79,.93)*(.2+fres)*shine+.3*back*vec3(.63,.15,.92);
     c*=.55+.45*u;
     c*=.70+.46*pos.z;
     float sweep=bell((u-.45-.45*sin(T*.7-id*.063))*14.);
     c+=sweep*(.034+ribs*.15)*dye;
     c+=dye*(.12+.48*u)*bell((v-.5)*6.)*.15;
     c+=dye*bell((u-.992)*160.)*.95;
     c+=dye*press*(.08+.17*bell((u-.92)*12.))*(.45+sin(id*1.27+u*12.)*.35+.5);
     frag=vec4(c,.60);
   }
 }`;
  const dustVert =
    common +
    `
 out vec3 shade;out float glint;
 void main(){
    float id=float(gl_VertexID),a=rnd(id+.64),b=rnd(id+8.9),c=rnd(id+17.4),d=rnd(id+42.);
    vec3 p;
    glint=0.;
    float radius;
    if(id<6500.){
       p=vec3(a*2.-1.,b*2.-1.,c*2.-1.);
       p.xy=rot(T*(.008+.01*c))*p.xy;
       p.xy+=turn*.045*(.9-c);
       p.y+=.021*sin(T*.26+d*6.);
       shade=mix(vec3(.3,.48,.86),vec3(1.,.68,.41),a)*(.07+.53*pow(d,9.))*(.72+.28*sin(id*3.+T*1.7));
       radius=.9+pow(d,18.)*2.;
       glint=step(.999,d);
    }else if(scene<.5){
       float t=tau*fract(a+T*(.009+.004*c)+flow*(.07+.23*b));
       float v=b*2.-1.;
       float amount=(.085+.19*eject())*pow(c,5.);
       p=weave(t,v*(1.+.46*pow(c,5.)))+vec3(cos(d*75.),sin(b*176.),cos(a*38.))*amount;
       float f=pow(d,9.)+.06;
       float z=bell(sin(3.*t-T*1.23+v*.45-flow*(1.+v*.45))*5.);
       shade=tint((p.y*.66-p.x*.76+.15*cos(v*4.))*1.5)*f*(.25+z*2.2)*(.67+.58*sat(p.z+.55));
       radius=.64+1.2*f+.84*z;
       glint=step(.9999,d);
    }else if(scene<1.5){
       float j=floor(a*39.);
       float u=b;
       float v=c*2.-1.;
       if(id>28000.){
         float life=sat((burst-c*.21)*1.27);

         float phi=tau*a+T*.19+.55*life;
         float speed=.4+.61*pow(b,.74);
         float r=.072+speed*(1.-pow(1.-life,2.4));
         p=view(vec3(cos(phi)*r,sin(phi)*r-.24*life*life,(d-.42)*r*.68));
         float fade=sin(pi*sqrt(life))*(1.-smoothstep(.61,.99,life));
         shade=mix(vec3(1.5,.44,.12),vec3(.48,1.,.82),a)*fade*(.59+3.95*pow(d,7.));
         radius=1.38+3.8*pow(c,7.);
       }else if(id>23500.){
         float g=pow(b,.6);
         float phi=a*tau+T*.19;
         p=vec3(g*.195*cos(phi),g*.195*sin(phi),.25-.26*g+.12*cos(phi*9.+T*.8)*g);
         p.yz=rot(-.34+.2*sin(T*.33))*p.yz;
         p.xz=rot(.25*cos(T*.29))*p.xz;
         p.xy*=1.+.33*press;
         p=view(p);
         radius=1.+2.4*pow(d,6.);
         shade=vec3(1.,.57,.19)*(.35+d*1.2)*pow(c,2.);
       }else{
         p=petal(u,v,j);
         shade=mix(vec3(.08,.9,.84),vec3(.98,.49,.56),sat(.45+p.x*.5-p.y*.36))*(.04+pow(d,9.)*1.8)*u;
         radius=.67+1.5*pow(d,4.);
       }
    }else{
       float r=.67+.30*pow(b,.72);
       float phi=tau*a+(T*(.32+.01*d)+flow*.41)/pow(r,1.5);
       float shell=sin(pi*burst);
       r*=1.-press*(.09+b*.22);
       r+=shell*(.16+.34*c)*d;
       float blast=pow(d,2.)*shell;
       phi+=blast*.86;
       p=vec3(cos(phi)*r,sin(phi)*r,(c-.5)*(.019+.038*b+blast*1.46)+.018*sin(phi*4.+r*12.+T*.25));
       p.yz=rot(1.315+.096*sin(T*.25)+.4*(K-.5)+turn.y*.76)*p.yz;
       p.xy=rot(.33+.11*sin(T*.18)+turn.x*.34)*p.xy;
       p.xy*=1.+pulse*.12;
       p.z+=shell*(c-.35)*.38;
       shade=mix(vec3(1.23,.26,.048),vec3(1.1,.81,.52),c)*pow(d,2.)*(.26+1.32*pow(1.-b,2.));
       shade*=.32+1.6*pow(.5+.5*cos(139.*r),4.)+1.23*bell((r-.75)*120.);
       shade*=1.+press*.88+blast*4.;
       radius=.68+1.67*pow(d,4.)+blast*1.73;
    }
    if(glint>.5){radius*=5.;shade*=5.;}
    gl_Position=project(p);
    gl_PointSize=max(1.,dim/1000.*radius);
 }`;
  const dustFrag =
    common +
    `
 in vec3 shade;in float glint;out vec4 frag;
 void main(){
   vec2 q=gl_PointCoord*2.-1.;
   float v=1.-smoothstep(.05,1.,dot(q,q));
   if(glint>.5)v=exp(-length(q)*10.)+.36*exp(-abs(q.x*q.y)*144.)*v;
   frag=vec4(shade*v,1.);
 }`;
  const eclipse =
    common +
    `
 in vec2 uv;out vec4 frag;
 void main(){
   vec2 p=uv*2.-1.;
   float r=length(p);
   vec2 q=rot(-.45+.21*sin(T*.28)-turn.x*.42)*p;
   float a=atan(q.y,q.x),edge=r-.515;
   float rim=abs(edge);
   float d=fbm(vec2(a*2.4+T*.07,r*15.+T*.26));
   float e=fbm(vec2(p.x*6.+d+T*.03,p.y*6.+d));
   float power=1.26+.34*sin(T*.23)+.68*(K-.5)+1.4*press+2.55*eject();
   vec3 c=vec3(0.);
   vec3 P=vec3(p,sqrt(max(0.,.515*.515-dot(p,p))));
   vec3 N=normalize(P);
   if(r<.515){
      vec3 Q=N;
      Q.xz=rot(.07*T+turn.x)*Q.xz;Q.yz=rot(.44+turn.y)*Q.yz;
      float n=fbm(Q.xy*4.1+Q.z*1.42);
      float m=fbm(Q.xy*12.+n*3.+Q.z*.28);
      float ring=sin(m*31.+Q.y*10.+n*11.);
      float gold=pow(sat(dot(N,normalize(vec3(-.64,.79,-.18)))),4.);
      vec3 env=mix(vec3(.036,.045,.076),vec3(.004,.004,.008),N.z);
      float l=pow(1.-abs(N.z),2.);
      c=env*(.41+1.6*n+.22*ring);
      c+=vec3(1.41,.29,.079)*gold*(.03+power*.44*(.15+m)*sq(n)*(1.+ring)+l*.8);
      c+=vec3(.09,.21,.8)*pow(sat(dot(N,normalize(vec3(.66,-.8,-.07)))),7.)*(.07+.21*l)*(.25+m);
      c+=vec3(1.35,.54,.18)*pow(1.-N.z,5.)*1.4;
   }else{
      float rays=fbm(vec2(.9*sin(a)*32.,cos(a)*21.)+e*1.41);
      float light=(.74-.36*q.x+.5*q.y)*(.6+rays*.7);
      c+=vec3(1.28,.25,.032)*light*pow(sat(1.-edge*2.),3.)*sq(e)*power*(1.+pulse*1.2);
      c+=vec3(1.36,.35,.035)*light*exp(-edge*34.)*(.15+3.5*e*e)*power;
   }
   float band=exp(-rim*270.);
   vec2 key=vec2(-.39,.336);
   float f=length(p-key);
   c+=vec3(1.,.47,.16)*power*exp(-rim*72.)*.78+vec3(1.7,.96,.59)*band*(1.+1.48*e)*2.;
   c+=vec3(2.42,1.2,.41)*power*exp(-f*17.)+vec3(1.8,.47,.14)*exp(-abs(q.y-(rot(-.45+.21*sin(T*.28)-turn.x*.42)*key).y)*640.-f*6.);
   float shock=bell((r-(.508+.44*burst))*71.)*(1.-burst)*eject();
   c+=vec3(1.,.44,.09)*shock*(.6+e);
   gl_FragDepth=r<.515?.5-.18*P.z:.99;
   frag=vec4(c,1.);
 }`;
  const blur =
    common +
    `
 uniform sampler2D src;
 uniform vec2 axis;
 uniform float floorLight;
 in vec2 uv;out vec4 frag;
 vec3 get(vec2 p){
   vec3 c=texture(src,p).rgb;
   return c*smoothstep(floorLight,floorLight+.44,max(c.r,max(c.g,c.b)));
 }
 void main(){
   vec3 c=get(uv)*.22703;
   c+=(get(uv+1.38462*axis)+get(uv-1.38462*axis))*.316216;
   c+=(get(uv+3.23077*axis)+get(uv-3.23077*axis))*.07027;
   frag=vec4(c,1.);
 }`;
  const composite =
    common +
    `
 uniform sampler2D src,glow,haze;
 in vec2 uv;out vec4 frag;
 void main(){
   vec2 q=uv*2.-1.;
   float r=length(q);
   vec3 raw=texture(src,uv).rgb+texture(glow,uv).rgb*.53+texture(haze,uv).rgb*.86;
   vec3 ink=pow(1.-exp(-max(raw,vec3(0.))*1.52),vec3(.71));
   float grain=h21(gl_FragCoord.xy)-.5;
   vec3 color,base;
   if(paper>.5){
     base=(scene<.5?vec3(245.,246.,253.):scene<1.5?vec3(244.,248.,244.):vec3(249.,244.,234.))/255.;
     float power=max(ink.r,max(ink.g,ink.b));
     vec3 pigment=pow(clamp(ink/max(.025,power),0.,1.),vec3(1.58));
     float d=smoothstep(.038,.78,power);
     vec3 dye=(pigment*.76+vec3(.04,.064,.095))*(1.-.28*d);
     float warmth=smoothstep(.82,1.,min(ink.r,ink.g));
     dye=mix(dye,pigment*.94,warmth*.69);
     color=mix(base,dye,sat(d*.88+power*.145));
     if(scene>1.5){
       vec3 filigree=texture(src,uv).rgb;
       float heat=1.-exp(-max(0.,filigree.g)*1.44);
       vec3 bronze=mix(vec3(.42,.124,.049),vec3(.96,.465,.098),sat(.83*ink.g+.5*heat));
       color=mix(base,bronze,smoothstep(.04,.72,power));
       float disk=1.-smoothstep(.508,.516,r);
       vec3 globe=vec3(.066,.046,.06)+ink*.63;
       color=mix(color,globe,disk);
       float rim=smoothstep(.28,1.,.6*heat+.4*ink.b);
       color=mix(color,vec3(1.,.99,.87),rim);
       color+=vec3(.36,.26,.11)*bell((r-.515)*145.);
       color+=vec3(.49,.32,.16)*max(0.,heat-.51);
     }
   } else{
     base=(scene<.5?vec3(12.,13.,28.):scene<1.5?vec3(8.,15.,19.):vec3(19.,15.,13.))/255.;
     color=ink+base*(1.-ink);
   }
   float mask=1.-smoothstep(.81,1.,r);
   color=clamp(color+grain*.021,0.,1.);
   frag=vec4(color*mask,mask);
 }`;
  const programs = [];
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  function program(v, f) {
    const o = gl.createProgram();
    for (const [type, src] of [
      [gl.VERTEX_SHADER, v],
      [gl.FRAGMENT_SHADER, f],
    ]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(o, s);
      gl.deleteShader(s);
    }
    gl.linkProgram(o);
    const program = { o, loc: {} };
    programs.push(program);
    return program;
  }
  const bg = program(vert, baseFrag),
    dust = program(dustVert, dustFrag),
    sheet = program(sheetVert, sheetFrag),
    planet = program(vert, eclipse),
    soft = program(vert, blur),
    finish = program(vert, composite);
  // Submit every shader pair before checking link status, so independent
  // programs can compile in parallel without a series of GPU round trips.
  if (parallel) {
    while (
      programs.some(
        ({ o }) => !gl.getProgramParameter(o, parallel.COMPLETION_STATUS_KHR),
      )
    ) {
      if (gl.isContextLost()) throw Error('WebGL context lost');
      await new Promise((resolve) => setTimeout(resolve, 12));
    }
  }
  for (const { o, loc } of programs) {
    if (!gl.getProgramParameter(o, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(o));
    const uniforms = gl.getProgramParameter(o, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < uniforms; i++) {
      const n = gl.getActiveUniform(o, i).name;
      loc[n] = gl.getUniformLocation(o, n);
    }
  }
  function mesh(n, m) {
    const vao = gl.createVertexArray(),
      indices = new Uint32Array(6 * n * m);
    let i = 0;
    for (let y = 0; y < m; y++)
      for (let x = 0; x < n; x++) {
        const a = x + y * (n + 1),
          b = a + n + 1;
        indices[i++] = a;
        indices[i++] = a + 1;
        indices[i++] = b;
        indices[i++] = b;
        indices[i++] = a + 1;
        indices[i++] = b + 1;
      }
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, n, m, count: i };
  }
  // Preserve every petal and strand. Smaller surfaces need fewer subdivisions.
  const meshes = [];
  function geometry(scene) {
    const compact = size <= 664;
    return (meshes[scene + (compact ? 2 : 0)] ??= scene
      ? compact
        ? mesh(38, 18)
        : mesh(58, 30)
      : compact
        ? mesh(336, 36)
        : mesh(540, 56));
  }
  let size = 0,
    targets = [],
    state = {};
  function buffer(n, depth) {
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, key, gl.LINEAR);
    for (const key of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, key, gl.CLAMP_TO_EDGE);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      hdr ? gl.RGBA16F : gl.RGBA8,
      n,
      n,
      0,
      gl.RGBA,
      hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,
      null,
    );
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      t,
      0,
    );
    let z;
    if (depth) {
      z = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, z);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, n, n);
      gl.framebufferRenderbuffer(
        gl.FRAMEBUFFER,
        gl.DEPTH_ATTACHMENT,
        gl.RENDERBUFFER,
        z,
      );
    }
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw Error('Incomplete buffer');
    return { n, t, f, z };
  }
  function clearTargets() {
    for (const b of targets) {
      gl.deleteTexture(b.t);
      gl.deleteFramebuffer(b.f);
      if (b.z) gl.deleteRenderbuffer(b.z);
    }
    targets = [];
    size = 0;
  }
  function release() {
    if (!size || gl.isContextLost()) return;
    clearTargets();
    canvas.width = canvas.height = 1;
    gl.flush();
  }
  function resize(n) {
    if (size === n) return;
    clearTargets();
    if (canvas.width !== n || canvas.height !== n)
      canvas.width = canvas.height = n;
    size = n;
    targets = [
      buffer(n, true),
      buffer(n >> 1),
      buffer(n >> 1),
      buffer(n >> 3),
      buffer(n >> 3),
    ];
  }
  function use(p) {
    gl.useProgram(p.o);
    const u = p.loc;
    for (let k of [
      'T',
      'K',
      'scene',
      'pulse',
      'dim',
      'press',
      'burst',
      'flow',
      'paper',
    ])
      if (u[k]) gl.uniform1f(u[k], state[k]);
    if (u.turn) gl.uniform2f(u.turn, state.x, state.y);
  }
  function tex(loc, n, slot = 0) {
    gl.activeTexture(gl.TEXTURE0 + slot);
    gl.bindTexture(gl.TEXTURE_2D, targets[n].t);
    gl.uniform1i(loc, slot);
  }
  function dest(idx) {
    const d = targets[idx];
    gl.bindFramebuffer(gl.FRAMEBUFFER, d ? d.f : null);
    gl.viewport(0, 0, d ? d.n : size, d ? d.n : size);
  }
  const rect = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
  function gaussian(a, b, x, y, threshold) {
    dest(b);
    tex(soft.loc.src, a);
    gl.uniform2f(soft.loc.axis, x / targets[b].n, y / targets[b].n);
    gl.uniform1f(soft.loc.floorLight, threshold);
    rect();
  }
  function draw(
    scene,
    T,
    K,
    x = 0,
    y = 0,
    pulse = 0,
    press = 0,
    burst = 1,
    flow = 0,
    paper = 0,
  ) {
    if (!size || gl.isContextLost()) throw Error('No drawing buffer');
    state = { scene, T, K, x, y, pulse, dim: size, press, burst, flow, paper };
    dest(0);
    gl.depthMask(true);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    if (scene < 2) {
      use(bg);
      rect();
      const geo = geometry(scene);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      use(sheet);
      gl.uniform2f(sheet.loc.grid, geo.n, geo.m);
      gl.bindVertexArray(geo.vao);
      gl.drawElementsInstanced(
        gl.TRIANGLES,
        geo.count,
        gl.UNSIGNED_INT,
        0,
        scene ? 39 : 1,
      );
      gl.bindVertexArray(null);
    } else {
      gl.enable(gl.DEPTH_TEST);
      use(planet);
      rect();
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.depthMask(false);
    use(dust);
    gl.drawArrays(
      gl.POINTS,
      0,
      [
        size < 520 ? 31000 : 39500,
        burst < 1 ? 39800 : 28000,
        size <= 664 ? 56500 : 83000,
      ][scene],
    );
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(true);
    use(soft);
    gaussian(0, 1, 1, 0, 0.18);
    gaussian(1, 2, 0, 1, -0.44);
    gaussian(2, 3, 1.35, 0, -0.44);
    gaussian(3, 4, 0, 1.35, -0.44);
    dest(-1);
    use(finish);
    tex(finish.loc.src, 0);
    tex(finish.loc.glow, 2, 1);
    tex(finish.loc.haze, 4, 2);
    rect();
    if (gl.isContextLost()) throw Error('Dropped frame on lost context');
  }
  return { resize, draw, release };
}
