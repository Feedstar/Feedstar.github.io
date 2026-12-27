import { Mesh, move } from './geometry.mjs';
import { pipeline, vertexArray } from './gpu.mjs';

const vs = `
layout(location=0)in vec3 position;
layout(location=1)in vec3 face;
layout(location=2)in vec4 tint;
layout(location=3)in vec2 texcoord;

uniform mat4 model;
uniform vec4 motion;
uniform float seconds;
uniform bool depthOnly;

out vec3 point,normal,projected;
out vec2 uv;
out vec4 shade;

const vec3 key=vec3(-.52,.696,.495);
vec3 shadowCoord(vec3 p){
 vec3 right=normalize(cross(vec3(0,1,0),key));
 return vec3(dot(p,right)/4.15,dot(p,cross(key,right))/4.15,-dot(p,key)/8.);
}
void main(){
 shade=tint;
 vec3 p=position;
 uv=texcoord;
 if(tint.w>4.01 && tint.w<4.2){
    // Free lower edge. The pinned top barely moves, even in a gust.
    float f=uv.y,side=uv.x-.5;
    float t=seconds*1.38+motion.x;
    float wind=1.+motion.y*1.5;
    float bend=.38+.16*sin(t-5.9*f+side*2.1)+.074*cos(t*1.51+3.*f-4.*side);
    p.z+=wind*f*f*bend*1.14+(.045*cos(9.*side+t)+.23*side*side)*f;
    p.y+=.334*wind*f*f*(.34+bend)*(.5+side*sin(t*.76));
    p.x+=.07*wind*f*f*sin(.68*t-.8);
 }else if(tint.w>4.21 && tint.w<4.39){
    // Rolled technical drawing. Move the print with the paper.
    float f=uv.x;
    float a=f*8.8-seconds*.9+uv.y*1.12;
    float wave=(.34+motion.y*.14)*sin(a)+.176*cos(a*1.5+.37);
    p.z+=wave+1.2*pow(abs(2.*f-1.),5.);
    p.y+=wave*.6+.25*cos(f*4.1+seconds*.67)+.17*(f-.5);
    p.x+=.092*sin(a*2.0-.3)-.07*pow(2.*f-1.,3.);
    uv.x=uv.x*.708+.14+.115*sin(seconds*.52);
 }else if(tint.w>4.4 && tint.w<4.89){
    // A book leaf is parameterized from the binding to its outer edge.
    float f=position.x;
    float phase=motion.x;
    float flip=sin(3.14159265*phase);
    float theta=.077+phase*2.987+flip*(.58-.91*f+.094*p.z);
    float height=.212*sin(3.14159265*f)+.041*sin(3.14159*f*2.);
    float length=f*1.329;
    p.x=cos(theta)*length;
    p.y+=sin(theta)*length+height*(1.-.68*flip)+.062*f*f*cos(.92*seconds+p.z)+.056*flip*sin(3.*p.z+seconds);

 }
 vec3 q=(model*vec4(p,1.)).xyz;
 point=q;normal=normalize(mat3(model)*face);
 projected=shadowCoord(q);
 gl_Position=depthOnly?vec4(projected,1.):vec4(q.x/3.2,q.y/1.8,-q.z*.104,1.-.061*q.z);
}`;
const fs = `
in vec3 point,normal,projected;
in vec2 uv;
in vec4 shade;
out vec4 frag;
uniform highp sampler2DShadow depthMap;
uniform sampler2D printMap;
uniform float paper;
const vec3 key=vec3(-.52,.696,.495);
float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
float band(float x,float center,float width,float fade){return 1.-smoothstep(width,width+fade,abs(x-center));}
float noise(vec2 uv){
 vec3 p=fract(uv.xyx*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);
}
float light(vec3 n,float span){
 vec3 q=projected*.5+.5;
 if(any(greaterThan(abs(projected),vec3(.99))))return 1.;
 q.z-=.00074+.0014*(1.-abs(dot(n,key)));
 float sum=0.;
 for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
    sum+=texture(depthMap,vec3(q.xy+vec2(float(x),float(y))*span,q.z));
 }
 return sum/9.;
}
void main(){
 if(shade.a>2.99&&shade.a<3.1){
   float fade=(1.-smoothstep(.13,.49,abs(uv.x-.5)))*(1.-smoothstep(.18,.48,abs(uv.y-.5)));
   float alpha=(1.-light(normal,.0056))*mix(.39,.146,paper)*fade;
   alpha*=1.-smoothstep(.66,.99,abs(point.y/(1.-.061*point.z))/1.8);
   frag=vec4(vec3(.026,.038,.076)*alpha,alpha);
   return;
 }
 vec3 n=normalize(normal);
 vec3 eye=normalize(vec3(-point.xy*.061,1.-.061*point.z));
 if(shade.a>4.){
   n=normalize(cross(dFdx(point),dFdy(point)));
   if(dot(n,eye)<0.)n=-n;
   float k=sat(dot(key,n));
   float ambient=.66+(.11*n.y)+.056*n.z;
   float diffuse=light(n,.0022)*(.176+.147*k);
   vec2 sampleUV=uv;
   if(shade.a>4.4&&gl_FrontFacing)sampleUV.x=1.-uv.x;
   vec3 ink=texture(printMap,sampleUV).rgb;
   float fres=pow(1.-max(0.,dot(n,eye)),3.);
   vec3 finish=ink*shade.rgb*(ambient+diffuse);
   finish*=1.-paper*vec3(.055,.039,.014);
   finish+=.04*fres+.069*pow(max(0.,dot(n,normalize(eye+key))),9.);
   finish+=(noise(uv*853.)-.5)*.036;
   frag=vec4(finish,1.);
   return;
 }
 vec3 base=shade.rgb;
 if(shade.a>1.5){frag=vec4(base,1.);return;}
 vec3 r=reflect(-eye,n);
 float metal=shade.a;
 float f=pow(1.-abs(dot(eye,n)),3.);
 float vis=light(n,.00135);
 float lum=clamp(.54+n.y*.19+n.z*.061,0.,1.)+.38*sat(dot(n,key))*vis;
 float edge=band(r.x+.14*r.y,-.57,.12,.23);
 float top=band(r.y-.26*r.x,.68,.15,.19);
 float rim=band(r.x+.36*r.y,.764,.065,.087);
 float strip=band(r.x+r.y*.78,-.75,.016,.079);
 vec3 env=vec3(.16,.196,.25)+vec3(.28,.31,.38)*sat(r.y+.3)+
   vec3(1.,.94,.85)*(.69*top+.36*edge)+vec3(.85,.94,1.)*(rim*.78+strip*.46);
 float spec=pow(sat(dot(n,normalize(key+eye))),75.)*.67;
 vec3 body=base*lum;
 vec3 shiny=base*env+env*vec3(.073,.084,.103);
 vec3 col=mix(body,shiny,metal)*mix(.57,1.,vis);
 col+=env*(.06+.23*f)+vis*spec*vec3(1.,.97,.84);
 col=col/(.79+.23*col);
 col+=(noise(gl_FragCoord.xy)-.5)*.019;
 frag=vec4(col,1.);
}`;
export async function createDiorama(gl, compose, world, paper) {
  const [shadow, main] = await Promise.all([
    pipeline(gl, vs, 'void main(){}'),
    pipeline(gl, vs, fs),
  ]);
  const target = gl.createFramebuffer();
  const map = gl.createTexture();
  const size = 1024;
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.bindTexture(gl.TEXTURE_2D, map);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.DEPTH_COMPONENT24,
    size,
    size,
    0,
    gl.DEPTH_COMPONENT,
    gl.UNSIGNED_INT,
    null,
  );
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  gl.texParameteri(
    gl.TEXTURE_2D,
    gl.TEXTURE_COMPARE_MODE,
    gl.COMPARE_REF_TO_TEXTURE,
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  gl.framebufferTexture2D(
    gl.FRAMEBUFFER,
    gl.DEPTH_ATTACHMENT,
    gl.TEXTURE_2D,
    map,
    0,
  );
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
    throw Error('No depth texture');
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindTexture(gl.TEXTURE_2D, null);
  const meshes = [],
    textures = [],
    queue = [];
  const mesh = (build, tex = 0) => {
    const shape = new Mesh();
    build(shape);
    const batch = vertexArray(gl, shape.data, [3, 3, 4, 2]);
    shape.data = [];
    meshes.push(batch);
    return (model = move(), x = 0, y = 0) =>
      queue.push({ batch, model, x, y, tex });
  };
  const texture = (image) => {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      gl.LINEAR_MIPMAP_LINEAR,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    return textures.push(tex) - 1;
  };
  texture(new ImageData(new Uint8ClampedArray([255, 255, 255, 255]), 1, 1));
  const frame = compose({ mesh, texture, world, paper });
  const plane = mesh((g) =>
    g.grid(1, 1, (u, v) => [9 * u - 4.5, 0, 7 * v - 3.5, u, v], [1, 1, 1, 3]),
  );
  function paint(pass, t) {
    pass.use();
    const { u } = pass;
    const depth = pass === shadow;
    gl.uniform1f(u.seconds, t);
    gl.uniform1i(u.depthOnly, depth);
    if (!depth) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, map);
      gl.uniform1i(u.depthMap, 1);
      gl.uniform1i(u.printMap, 0);
      gl.uniform1f(u.paper, paper);
      gl.activeTexture(gl.TEXTURE0);
    }
    let material = -1;
    for (const { batch, model, x, y, tex } of queue) {
      if (tex !== material && !depth) {
        gl.bindTexture(gl.TEXTURE_2D, textures[tex]);
        material = tex;
      }
      gl.uniform4f(u.motion, x, y, 0, 0);
      gl.uniformMatrix4fv(u.model, false, model);
      batch.draw();
    }
  }
  function draw(t, x, y, boost) {
    queue.length = 0;
    const floor = frame(t, x, y, boost);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.viewport(0, 0, size, size);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    paint(shadow, t);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (floor) plane(floor);
    paint(main, t);
  }
  return {
    draw,
    close() {
      for (const m of meshes) m.close();
      textures.forEach((t) => gl.deleteTexture(t));
      gl.deleteTexture(map);
      gl.deleteFramebuffer(target);
      gl.deleteProgram(main.program);
      gl.deleteProgram(shadow.program);
    },
  };
}
