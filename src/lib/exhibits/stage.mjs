// One WebGL context for the entire visible rack. Every linked cover is a
// texture on a 3D object, rendered into a tile of a single transparent atlas.
import { Mesh, move } from '../vignettes/geometry.mjs';
import { pipeline, vertexArray } from '../vignettes/gpu.mjs';

const vertex = `
layout(location=0) in vec3 position;
layout(location=1) in vec3 axis;
layout(location=2) in vec4 color;
layout(location=3) in vec2 texcoord;
uniform mat4 model;
uniform vec4 state;
uniform vec3 pose;
out vec3 point,normal;
out vec4 surface;
out vec2 uv;
void main(){
 vec3 p=position;
 surface=color;
 uv=texcoord;
 float t=state.x;
 float power=state.y;
 float m=color.a;
 float u=uv.x-.5;
 float v=uv.y;
 if(m>4.&&m<4.2){
   // The tack fixes the upper edge. Wind moves down the sheet, curling
   // the free corners more than the stiffer centre of the paper.
   float gust=t*1.97-5.1*v+2.1*u;
   float wind=.66+power*.79;
   float lift=wind*v*v*(.25+.16*sin(gust)+.22*u*u+.09*sin(t*3.+5.*u-v));
   p.z+=lift;
   p.y+=lift*(.29+.22*u)+.036*wind*sin(gust+u)*v;
   p.x+=.044*v*v*sin(t*1.2-1.)*wind;
 }else if(m>4.2&&m<4.4){
   // Both edges stay on the roller shafts as the wave passes between them.
   float f=sin(3.14159*uv.x);
   float fold=(.16+.105*power)*sin(8.4*u-2.*t+v);
   p.z+=f*(fold+.087)-.061*pow(2.*abs(u),5.);
   p.y+=fold*f*.46;
   p.x+=f*fold*.18;
   uv.x+=.04*f*sin(t*1.35);
 }else if(m>4.4&&m<4.6){
   float spread=abs(u)*2.;
   p.z+=.076*sin(3.14159*spread)-.016*cos(6.283*spread);
   p.z+=.038*spread*spread*cos(t*1.65+v);
 }else if(m>4.6&&m<4.9){
   float f=uv.x;
   float angle=pose.x;
   float flip=sin(angle);
   float bend=angle+flip*(.76-.98*f+.28*(v-.5));
   p.x=cos(bend)*1.212*f;
   p.z+=sin(bend)*1.212*f+.073*sin(f*3.1416)+.059*f*f*sin(3.*v+t*1.68);
   p.y+=.12*f*f*flip*sin(t+v);
   uv.x=angle<1.5708?.5+.5*f:.5-.5*f;
 }
 vec4 q=model*vec4(p,1.);
 point=q.xyz;
 normal=mat3(model)*axis;
 gl_Position=vec4(q.x/1.5,q.y,-q.z*.215,1.-q.z*.103);
}`;

const fragment = `
in vec3 point,normal;
in vec4 surface;
in vec2 uv;
out vec4 frag;
uniform sampler2D cover;
uniform vec4 state;
uniform vec3 pose;
uniform vec3 tint,secondary;
float sat(float x){return clamp(x,0.,1.);}
float line(float x,float w){return w*w/(w*w+x*x);}
vec3 lightbox(vec3 r){
 float a=r.x+r.y*.32;
 float b=r.y-.16*r.x;
 vec3 wall=vec3(.12,.155,.19)+vec3(.14,.16,.21)*sat(.45+r.y);
 wall+=vec3(.95,.98,1.)*(.73*line(b-.42,.23)+1.35*line(a+.68,.088)+.61*line(b+.77,.034));
 return wall+vec3(1.,.86,.72)*(.52*line(a-.74,.32)+.67*line(a-.61,.047));
}
void main(){
 if(point.y<pose.z)discard;
 float m=surface.a;
 vec3 base=surface.rgb;
 float t=state.x;
 float power=state.y;
 float paper=state.z;
 vec3 eye=normalize(vec3(-point.xy*.103,1.-.103*point.z));
 vec3 n=normalize(normal);
 vec3 key=normalize(vec3(-.47,.76,.68));
 if(m>8.){
   vec2 d=(uv-.5)*2.;
   float a=max(0.,1.-dot(d,d));
   float opacity=a*a*pose.x;
   frag=vec4(base*opacity,opacity);
   return;
 }
 if(m>7.){
   float glint=.7+.3*sin(t*2.+point.x*11.+point.y*19.);
   frag=vec4(mix(base,vec3(.67,.34,.096),paper)*glint,1.);
   return;
 }
 if(m>4.&&m<4.9){
   n=normalize(cross(dFdx(point),dFdy(point)));
   if(dot(n,eye)<0.) n=-n;
   float lum=.71+.44*sat(dot(n,key))+.06*n.y;
   float rim=pow(1.-sat(dot(n,eye)),3.);
   float fold=m>4.4 && m<4.6 ? line(uv.x-.5,.014):0.;
   vec3 ink=texture(cover,uv).rgb;
   if(m>4.6)ink=mix(vec3(1.,.92,.75),ink,.87);
   vec3 page=base*ink*lum*(1.-fold*.57)+.095*rim+.07*pow(sat(dot(n,normalize(eye+key))),14.);
   frag=vec4(page,1.);
   return;
 }
 vec3 r=reflect(-eye,n);
 float facing=sat(abs(dot(n,eye)));
 vec3 env=lightbox(r);
 if(m>4.9){
   // The cut rim samples the same photograph at a different depth for
   // each wavelength. Facet normals are constant across each cut.
   vec3 ray=refract(-eye,n,.64);
   vec2 offset=ray.xy*.12;
   float edge=1.-facing;
   float shine=line(r.x-.38*r.y+.72*sin(t*.94+.31*point.y),.029);
   float streak=line(r.y+.42*r.x-.57,.027);
   float flash=line(point.x-.37*point.y-1.92*sin(t*.74),.052);
   float band=.5+.5*sin(1.84*point.x+2.45*point.y+r.x*2.1+t*.79);
   vec3 dye=mix(tint,secondary,band)*base;
   vec3 glass;
   if(m<5.1){
     vec3 ink=texture(cover,uv+offset).rgb;
     float edgeTint=smoothstep(.28,.53,max(abs(uv.y-.5),abs(uv.x-.5)));
     glass=ink*(.98-.19*edge)+(.024+.13*edgeTint)*dye+env*.022;
     glass+=(.043+.09*power)*flash+.026*shine;
   }else{
     // A second reflection from the pavilion breaks the image up near
     // the girdle; the large table remains clear enough to read the photo.
     vec3 direction=reflect(ray,normalize(vec3(.62*point.xy,-.59)));
     vec2 v=.5+.5*sin(2.1*direction.xy+uv*2.52);
     vec3 ink=vec3(texture(cover,v+.19*offset).r,texture(cover,v).g,texture(cover,v-.19*offset).b);
     vec3 internal=lightbox(direction);
     float stripe=direction.x+.42*direction.y;
     float cut=smoothstep(.04,.31,abs(stripe));
     float light=.12+.43*cut+.31*streak+.34*shine;
     glass=ink*(.12+.31*cut)+dye*light*(.16+.72*internal);
     glass+=dye*edge*(.34+.27*sin(direction.y*17.))+env*(.056+.17*pow(edge,3.));
     glass+=vec3(.81,.91,1.)*(.67*shine+.28*flash+.84*line(stripe-.6,.026));
     glass+=.37*dye*line(direction.y+.51,.048);
     if(m>5.9)glass=dye*(.16+.72*band)*internal+env*.256+.28*shine;
   }
   frag=vec4(glass,1.);
   return;
 }
 if(m>2.9){
   vec3 ink=texture(cover,uv).rgb;
   float gloss=line(point.x-.36*point.y-1.92*sin(.84*t),.094);
   float beam=line(uv.x-pose.x,.007);
   frag=vec4(ink*.99+env*.024+gloss*(.041+power*.11)+pose.y*tint*(beam*.83+line(uv.x-pose.x,.05)*.17),1.);
   return;
 }
 if(m>1.5) {frag=vec4(base,1.);return;}
 float sun=sat(dot(key,n));
 float rim=pow(1.-facing,3.);
 vec3 diff=base*(.52+n.y*.19+n.z*.075+.38*sun);
 vec3 metal=base*(.78*env+.164)+env*.093;
 vec3 color=mix(diff,metal,m)+env*(.055+.25*rim);
 color+=vec3(1.,.97,.86)*.56*pow(sat(dot(n,normalize(eye+key))),44.);
 frag=vec4(color/(.87+color*.23),1.);
}`;

export async function createStage(gl, world) {
  const shader = await pipeline(gl, vertex, fragment);
  shader.use();
  const { u } = shader;
  gl.uniform1i(u.cover, 0);
  gl.uniform3fv(
    u.tint,
    [
      [0.03, 0.88, 0.9],
      [0.1, 0.55, 1],
      [1, 0.66, 0.1],
    ][world],
  );
  gl.uniform3fv(
    u.secondary,
    [
      [0.8, 0.29, 1],
      [0.35, 0.14, 1],
      [0.96, 0.14, 0.04],
    ][world],
  );
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.SCISSOR_TEST);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);
  function mesh(build) {
    const geo = new Mesh();
    build(geo);
    const vao = vertexArray(gl, geo.data, [3, 3, 4, 2]);
    function part(matrix = move(), a = 0, b = 0, cut = -4) {
      gl.uniformMatrix4fv(u.model, false, matrix);
      gl.uniform3f(u.pose, a, b, cut);
      vao.draw();
    }
    part.close = () => vao.close();
    return part;
  }
  const shadow = mesh((g) =>
    g.grid(
      1,
      1,
      (u, v) => [2 * u - 1, 2 * v - 1, 0, u, v],
      [0.02, 0.036, 0.065, 9],
    ),
  );
  function shade(x, y, w, h, opacity) {
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    shadow([w, 0, 0, 0, 0, h, 0, 0, 0, 0, 1, 0, x, y, -0.03, 1], opacity);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
  function texture(source) {
    const handle = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, handle);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      gl.LINEAR_MIPMAP_LINEAR,
    );
    for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, axis, gl.CLAMP_TO_EDGE);
    return {
      use: () => gl.bindTexture(gl.TEXTURE_2D, handle),
      close: () => gl.deleteTexture(handle),
    };
  }
  function frame(width, height) {
    const buffer = gl.canvas;
    if (buffer.width !== width || buffer.height !== height) {
      buffer.width = width;
      buffer.height = height;
    }
    gl.scissor(0, 0, width, height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  }
  function tile(x, y, w, h, { time, power, phase }, paper) {
    const bottom = gl.drawingBufferHeight - y - h;
    gl.viewport(x, bottom, w, h);
    gl.scissor(x, bottom, w, h);
    gl.uniform4f(u.state, time + phase, power, paper, 0);
  }
  return { mesh, texture, frame, tile, shade, world };
}
