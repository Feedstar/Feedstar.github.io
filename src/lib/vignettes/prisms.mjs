// Trace the internal path through a convex crystal. Faces serve as both
// the rasterized entry surface and the supporting planes for subsequent hits.
import { pipeline, vertexArray } from './gpu.mjs';
import {
  cross,
  sub,
  unit,
  move,
  group,
  turnX,
  turnY,
  turnZ,
  scale,
  tau,
  sin,
  cos,
} from './geometry.mjs';

const vs = `
layout(location=0)in vec3 p;
layout(location=1)in vec3 n;
layout(location=2)in float face;
uniform mat4 model;
out vec3 hit,world,normal;
flat out int primary;
void main(){
 primary=int(face);
 hit=p;normal=n;world=(model*vec4(p,1.)).xyz;
 gl_Position=vec4(world.x/3.2,world.y/1.8,-world.z*.135,1.-.088*world.z);
}`;
const fs = `
precision highp int;
uniform mat4 model;
uniform vec4 planes[36];
uniform int count;
uniform float seconds,kind,variant,paper,boost;
in vec3 hit,world,normal;
flat in int primary;
out vec4 frag;
float sat(float f){return clamp(f,0.,1.);}
float sq(float x){return x*x;}
float streak(float x,float w){return w*w/(x*x+w*w);}
float noise(vec2 p){
 vec3 v=fract(p.xyx*vec3(.1031,.103,.0973));
 v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);
}
float grit(vec2 p){
 vec2 a=floor(p),r=fract(p);
 r=r*r*(3.-2.*r);
 return mix(mix(noise(a),noise(a+vec2(1,0)),r.x),mix(noise(a+vec2(0,1)),noise(a+1.),r.x),r.y);
}
float cloud(vec2 p){
   return .55*grit(p)+.29*grit(p*2.18)+.16*grit(p*5.1);
}
vec3 gemstone(float f){
 f=sat(f);
 vec3 a=vec3(.034,.885,.676),b=vec3(.112,.229,.723),c=vec3(.796,.319,.841);
 if(kind>.5){a=vec3(.125,.812,.99);b=vec3(.103,.214,1.);c=vec3(.97,.351,.24);}
 if(kind>1.5){a=vec3(1.,.77,.24);b=vec3(.991,.261,.037);c=vec3(.71,.064,.27);}
 return mix(mix(a,b,smoothstep(.03,.65,f)),c,smoothstep(.51,.995,f));
}
vec3 sky(vec3 d,vec3 p){
  // Tall softboxes with narrow gaps, a cool strip and one warm backlight.
  vec2 uv=d.xy+.152*p.xy;
  float a=uv.y-.41*uv.x+.21*d.z;
  float b=uv.x+.27*uv.y-.4*d.z;
  float farKey=pow(sat(dot(d,normalize(vec3(-.41,.72,-.72)))),11.);
  float soft=streak(a-.71,.29)+.29*streak(a+.84,.21);
  float strip=streak(b+.34,.102)+streak(b+.151,.023)+streak(b-.65,.047);
  float cool=streak(a-.51,.033)+.48*streak(a+.51,.049);
  vec3 color=mix(vec3(.035,.067,.14),vec3(.34,.415,.565),d.y*.5+.5);
  color+=vec3(.91,.924,1.)*soft*.84+vec3(1.,.869,.777)*strip*1.54+vec3(.564,.822,1.)*cool;
  color+=vec3(1.4,1.24,.87)*farKey;
  color+=vec3(.25,.29,.39)*paper*sat(-a+.37);
  color*=.32+.68*smoothstep(.035,.145,abs(a+.061));
  return color;
}
float sharp(vec3 d,vec3 p){
  vec3 l=normalize(vec3(-.32,.774,-.81)+p*.18);
  return pow(sat(dot(d,l)),124.)+pow(sat(dot(d,vec3(.857,.296,.418))),164.);
}
void main(){
 mat3 M=mat3(model);
 vec3 view=normalize(world-vec3(0.,0.,11.36364));
 vec3 ray=normalize(transpose(M)*view);
 vec3 n=normalize(normal);
 if(dot(ray,n)>=.0)discard;
 float fres=pow(1.-sat(dot(-ray,n)),4.);
 vec3 reflected=normalize(M*reflect(ray,n));
 vec3 direct=sky(reflected,hit);
 float edge=2.;
 for(int i=0;i<36;i++){
   if(i>=count)break;
   if(i!=primary)edge=min(edge,planes[i].w-dot(hit,planes[i].xyz));
 }
 float rim=1.-smoothstep(.001,.0027+fwidth(edge),edge);
 vec2 cut=hit.xy+hit.z*vec2(-.41,.54);
 float grain=cloud(cut*7.7);
 float band=cloud(vec2(hit.x+hit.z*.14,hit.y*23.+grain*.54));
 float layer=.41+.336*hit.y+.241*hit.x+variant*.22+.137*sin(hit.z*8.+seconds*.26);
 vec3 dye=gemstone(layer+.18*(grain-.5));
 vec3 rayColor=vec3(0.);
 vec3 strength=vec3(1.);
 vec3 dir=refract(ray,n,.66);
 vec3 p=hit;
 float total=0.;
 for(int bounce=0;bounce<5;bounce++){
   float dist=9.;
   vec3 boundary=vec3(0.,1.,0.);
   for(int i=0;i<36;i++){
     if(i>=count)break;
     vec4 plane=planes[i];
     float denom=dot(dir,plane.xyz);
     float candidate=(plane.w-dot(p,plane.xyz))/max(.00001,denom);
     if(denom>.0001&&candidate>.00008&&candidate<dist){dist=candidate;boundary=plane.xyz;}
   }
   p+=dir*dist;
   total+=dist;
   float cosi=max(0.,dot(dir,boundary));
   float ef=1.-cosi;
   vec3 transmitted=refract(dir,-boundary,1.515);
   vec3 glint=gemstone(layer+.42*(p.y-hit.y)+.2*dir.x+.34*cos(total*1.75));
   strength*=exp(-(vec3(1.)-.85*dye)*dist*.835);
   rayColor+=strength*glint*.034;
   if(dot(transmitted,transmitted)>.0001){
      vec3 outRay=normalize(M*transmitted);
      float reflection=.042+.958*pow(ef,5.);
      float spread=.016+.042*ef;
      vec3 v=normalize(cross(outRay,vec3(.32,.84,.39)))*spread;
      vec3 through=vec3(sky(outRay+v,p).r,sky(outRay,p).g,sky(outRay-v,p).b);
      float flash=sharp(outRay,p);
      through*=.52+.58*streak(outRay.x+.56*outRay.y-.28*p.y,.153)+.82*streak(.76*outRay.z+p.x,.064);
      rayColor+=strength*(1.-reflection)*(through*(.11+.87*glint)+flash*3.5);
      strength*=reflection;
      if(max(strength.x,max(strength.y,strength.z))<.012) break;
   }
   dir=reflect(dir,boundary);
   p+=.00006*dir;
 }
 vec3 highlight=sky(normalize(M*dir),p);
 rayColor+=strength*highlight*dye*.84;
 vec3 color=rayColor*1.83+(fres*.55+.106)*direct+.047*dye;
 float film=pow(.5+.5*sin(68.*hit.y+6.*grain+3.*hit.z),17.);
 color+=(.052*film+.058*band)*dye;
 color+=max(0.,grain-.61)*.27;
 color+=1.44*sharp(reflected,hit);
 color+=rim*(dye*.364+direct*.42+.133);
 float grainLight=streak(grain+.144*band-.586,.018);
 float crust=pow(sat(cloud(cut*4.45+vec2(3.87,0.))),2.4);
 color+=dye*grainLight*crust*.42;
 float dust=pow(noise(floor(cut*157.)),206.);
 color+=dust*(.112+grain+crust*4.)*dye;
 color*=1.+boost*.458;
 color=pow(1.-exp(-color*1.22),vec3(.78));
 color=smoothstep(vec3(.044),vec3(.979),color);
 frag=vec4(color,1.);
}`;
function stone(gl, sides, profile) {
  const faces = [],
    equations = [];
  function face(vertices) {
    const pts = vertices.filter(
      (p, i) => !i || Math.hypot(...sub(p, vertices[i - 1])) > 0.0001,
    );
    if (pts.length < 3) return;
    const index = equations.length / 4;
    const n = unit(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])));
    let d = n.reduce((s, x, i) => s + x * pts[0][i], 0);
    if (d < 0) {
      n.forEach((x, i) => (n[i] = -x));
      d = -d;
      pts.reverse();
    }
    equations.push(...n, d);
    for (let j = 2; j < pts.length; j++)
      for (const v of [pts[0], pts[j - 1], pts[j]])
        faces.push(...v, ...n, index);
  }
  const rings = profile.map(([r, h, twist = 0]) =>
    Array.from({ length: sides }, (_, i) => [
      r * cos((tau * i) / sides + twist),
      h,
      r * sin((tau * i) / sides + twist),
    ]),
  );
  for (let i = 1; i < rings.length; i++)
    for (let j = 0; j < sides; j++) {
      const u = (j + 1) % sides,
        a = rings[i - 1],
        b = rings[i];
      if (
        profile[i][0] * profile[i - 1][0] &&
        (profile[i][2] || 0) !== (profile[i - 1][2] || 0)
      ) {
        if (profile[i][2] > 0) {
          face([a[j], a[u], b[j]]);
          face([a[u], b[u], b[j]]);
        } else {
          face([a[j], a[u], b[u]]);
          face([a[j], b[u], b[j]]);
        }
      } else if (!profile[i - 1][0]) face([a[j], b[u], b[j]]);
      else face([a[j], a[u], b[u], b[j]]);
    }
  face(rings[0]);
  face(rings.at(-1));
  if (equations.length > 36 * 4)
    throw Error('Crystal exceeded its plane limit');
  return {
    ...vertexArray(gl, faces, [3, 3, 1]),
    planes: new Float32Array(equations),
  };
}
export async function create(gl, world, paper) {
  const shader = await pipeline(gl, vs, fs),
    u = shader.u;
  const [tower, needle] =
    world === 0
      ? [
          stone(gl, 6, [
            [0, -1.414],
            [0.598, -0.798, 0],
            [0.598, 0.714, 0],
            [0, 1.447],
          ]),
          stone(gl, 5, [
            [0, -1.1],
            [0.4, -0.6],
            [0.4, 0.666],
            [0, 1.34],
          ]),
        ]
      : world === 1
        ? [
            stone(gl, 4, [
              [0, -1.26],
              [0.962, -0.164],
              [0.962, 0.164],
              [0, 1.26],
            ]),
            stone(gl, 6, [
              [0.37, -1],
              [0.37, 1],
            ]),
          ]
        : [
            stone(gl, 8, [
              [0, -0.942],
              [1.144, 0.091],
              [1.144, 0.168],
              [0.621, 0.648, 0.393],
            ]),
            stone(gl, 5, [
              [0, -0.75],
              [0.477, -0.056],
              [0.365, 0.241],
              [0, 0.737],
            ]),
          ];
  const show = (mesh, frame, variant = 0) => {
    gl.uniformMatrix4fv(u.model, false, frame);
    gl.uniform4fv(u.planes, mesh.planes);
    gl.uniform1i(u.count, mesh.planes.length / 4);
    gl.uniform1f(u.variant, variant);
    mesh.draw();
  };
  const crystal = (p, x, y, z, k, variant = 0, mesh = needle) =>
    show(
      mesh,
      group(move(...p), turnZ(z), turnX(x), turnY(y), scale(k)),
      variant,
    );
  function draw(t, x, y, boost) {
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.depthMask(true);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    shader.use();
    gl.uniform1f(u.seconds, t);
    gl.uniform1f(u.boost, boost);
    gl.uniform1f(u.kind, world);
    gl.uniform1f(u.paper, paper);
    const float = 0.094 * sin(t * 1.324),
      yaw = x * 1.11 + t * 0.243;
    if (world === 0) {
      crystal(
        [x * 0.092, 0.054 + float, 0.07],
        0.126 + y * 0.277 + 0.104 * cos(t * 0.76),
        yaw + 0.264,
        0.241 + 0.149 * sin(0.74 * t),
        1.02,
        0.036,
        tower,
      );
      crystal(
        [-1.11 - 0.23 * boost, 0.29 - 0.68 * float, -0.068],
        -0.31 + y * 0.39,
        -yaw,
        0.631 + 0.063 * cos(t),
        0.755,
        -0.84,
      );
      crystal(
        [1.203 + 0.216 * boost, -0.321 - float, -0.343],
        0.44 - y * 0.153,
        -0.7 * yaw,
        -0.756 + 0.11 * cos(t * 0.9),
        0.67,
        0.81,
      );
      for (let i = 0; i < 7; i++) {
        const a = t * (0.188 + 0.038 * i) + i * 4.52;
        const s = i % 2 ? 1 : -1;
        crystal(
          [
            s * (1.594 + 0.844 * cos(a) + boost * 0.16),
            0.874 * sin(a) + 0.266 * s,
            0.628 * sin(a),
          ],
          a + y * 0.2,
          yaw,
          -a,
          0.084 + i * 0.018,
          s * 0.89,
        );
      }
    } else if (world === 1) {
      crystal(
        [0, float, 0],
        0.413 + 0.126 * cos(t * 0.62) + 0.395 * y,
        yaw,
        0.114 * sin(t),
        1.14,
        -0.1,
        tower,
      );
      for (const i of [-2, -1, 1, 2]) {
        const s = Math.sign(i),
          a = Math.abs(i),
          wave = 0.168 * sin(t * 1.85 - a * 0.76);
        crystal(
          [
            s * (a === 1 ? 1.472 : 2.074) + 0.126 * s * boost,
            wave + s * 0.12,
            0,
          ],
          0.39 + y * 0.27,
          0.17 - yaw * s,
          0.22 * wave,
          0.816 - (a - 1) * 0.273,
          s * 0.92,
        );
      }
    } else {
      crystal(
        [0, 0.028 + float, 0],
        0.375 + 0.173 * cos(t * 0.7) + y * 0.34,
        yaw - 0.37,
        -0.267 + 0.149 * cos(0.79 * t),
        1.243,
        0,
        tower,
      );
      for (let i = 0; i < 6; i++) {
        let a = t * 0.17 + (i * tau) / 6;
        const r = 2.13 + 0.212 * boost;
        crystal(
          [r * cos(a), 0.57 * sin(a) + 0.39 * cos(a), 1.69 * sin(a)],
          a + y * 0.32,
          yaw,
          -a - t * 0.22,
          i % 2 ? 0.173 : 0.24,
          1.45 * cos(a),
        );
      }
    }
    gl.disable(gl.CULL_FACE);
  }
  return {
    draw,
    close() {
      tower.close();
      needle.close();
      gl.deleteProgram(shader.program);
    },
  };
}
