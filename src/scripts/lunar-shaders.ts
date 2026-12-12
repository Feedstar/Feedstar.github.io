import { erosionGLSL } from '../lib/erosion.mjs';
import {
  lunarFlowGLSL,
  lunarTiming,
  lunarInk,
  lunarNotchGLSL,
} from '../lib/lunar-flow.mjs';

export const surfaceVertex = `
varying vec3 vPosition, vNormal, vView, vEye;
varying vec2 vUv;
void main(){
  vPosition=position; vUv=uv;
  vec4 mv=modelViewMatrix*vec4(position,1.);
  vEye=normalize(-modelViewMatrix[3].xyz);
  vView=mv.xyz; vNormal=normalMatrix*normal;
  gl_Position=projectionMatrix*mv;
}`;
export const surfaceFragment = `
uniform float uProgress, uSpin, uTime, uPhase, uPaper;
uniform sampler2D uTexture;
varying vec3 vPosition, vNormal, vView, vEye;
varying vec2 vUv;
${erosionGLSL}
${lunarNotchGLSL}
void main(){
  vec3 p=normalize(vPosition);
  float facing=max(0.,dot(normalize(vNormal),normalize(-vView)));
  float left=1.-smoothstep(-.65,.05,p.x);
  float edgeWidth=mix(.09,.27,left);
  float rim=smoothstep(.015,edgeWidth,facing);
  float breeze=erosionNoise(p*7.+vec3(uTime*.075,0.,0.))-.5;
  float notch=notchAt(p.y)+breeze*.13;
  float cutaway=smoothstep(notch-.18,notch+.20,p.x);
  float erosion=uProgress*${lunarTiming.erosionScale};
  float remaining=1.;
  if(erosion>.005){
    float threshold=thresholdAt(p,0.);
    remaining=1.-smoothstep(threshold-.075,threshold+.055,erosion);
  }
  float feather=(1.-rim)+4.*remaining*(1.-remaining)+4.*cutaway*(1.-cutaway);
  vec2 uv=vec2(vUv.x+uSpin/6.2831853,vUv.y);
  vec3 tex=texture2D(uTexture,uv,min(3.,feather*2.7)).rgb;
  float lum=dot(tex,vec3(.299,.587,.114));
  // Rotate incident sunlight from a sliver through quadrature to full.
  float angle=(1.-uPhase)*3.14159265;
  // Express the phase in the viewer's frame even when the moon sits off-axis.
  vec3 eye=normalize(vEye);
  vec3 right=normalize(cross(vec3(0.,1.,0.),eye));
  vec3 sun=normalize(right*.968+cross(eye,right)*.25)*sin(angle)+eye*cos(angle);
  float diffuse=dot(p,sun);
  float light=smoothstep(-.045,.07,diffuse)*(.46+.54*sqrt(max(0.,diffuse)));
  float earthshine=.095+.21*(1.-light);
  vec3 rock=vec3(.86,.941,1.)*pow(lum,.52);
  vec3 color=rock*(light*1.21+earthshine*vec3(.39,.63,.88));
  float limb=pow(1.-facing,3.);
  color+=limb*vec3(.14,.28,.38)*(.4+.6*light);
  color*=1.-uPaper*.14;
  float edge=mix(cutaway,1.,(1.-smoothstep(0.,.27,uProgress))*.97);
  gl_FragColor=vec4(color,rim*remaining*edge);
}`;

export const flowVertex = `
uniform float uProgress, uTime, uDpr;
uniform vec2 uViewport, uPointer;
attribute vec4 aFlow;
attribute vec3 aTarget, aTargetColor;
attribute vec2 aInkUv;
attribute float aInkOwner;
varying float vAlpha, vLight, vGather, vInk, vFootprint;
varying vec2 vUv, vInkUv;
varying vec3 vTargetColor;
${lunarFlowGLSL}
void main(){
  float seed=aFlow.x;
  float release=releaseAt(aFlow.w,uProgress,aFlow.z);
  float gather=gatherAt(uProgress,seed);
  float retained=inkRetentionAt(gather,aInkOwner);
  vInk=0.; vInkUv=aInkUv;
  // Surface grains that have not been released contribute no visible pixels.
  // Skip their wind, lighting and texture work until they actually enter.
  if(retained<=0. || (release<=0. && gather<=0.)){
    vAlpha=0.; vLight=0.; vGather=0.; vFootprint=1.; vUv=uv; vTargetColor=aTargetColor;
    gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=1.; return;
  }
  float lifeAlpha;
  vec3 p=windPosition(position,seed,uProgress,uTime,release,aFlow.w,lifeAlpha);
  vec4 source=modelViewMatrix*vec4(p*1.004,1.);
  vec4 target=viewMatrix*vec4(aTarget,1.);
  vec4 mv=mix(source,target,gather);
  float arc=sin(gather*3.14159265);
  mv.y+=arc*((seed-.5)*.28+sin(uTime*.3+seed*6.28)*.035);
  mv.z+=arc*(aFlow.y-.5)*.18;
  vec4 clip=projectionMatrix*mv;
  vec4 targetClip=projectionMatrix*target;
  float remainingPx=length((clip.xy/clip.w-targetClip.xy/targetClip.w)*uViewport*.5);
  // A grain may open into ink only once it is close to its own stroke. Distant
  // fragments stay fine instead of swelling into overlapping white clouds.
  float ink=inkAt(uProgress,seed,gather)*(1.-smoothstep(${lunarInk.spreadNear},${lunarInk.spreadFar.toFixed(1)},remainingPx));
  vInk=ink;
  float band=.76+.24*pow(.5+.5*sin(position.y*13.+seed),2.);
  float poleFade=1.-smoothstep(.78,.995,abs(position.y));
  float flowing=release*lifeAlpha*(.35+seed*.46)*band*poleFade;
  vAlpha=mix(mix(flowing,.42+aFlow.y*.2,gather),1.,ink)*retained;
  vLight=.56+.4*pow(max(0.,dot(normalize(position),normalize(vec3(.75,.35,1.8)))),.5);
  vGather=gather; vTargetColor=aTargetColor; vUv=uv;
  gl_Position=clip;
  vec2 screen=(gl_Position.xy/gl_Position.w*.5+.5)*uViewport;
  vec2 delta=screen-uPointer;
  float distance=length(delta);
  float influence=pow(1.-smoothstep(0.,110.,distance),2.)*(1.-gather);
  gl_Position.xy+=delta/max(1.,distance)*influence*10./uViewport*2.*gl_Position.w;
  // Each arriving grain opens into its own small piece of the glyph. Their
  // overlapping, rounded footprints physically close the spaces in a stroke.
  float grainSize=mix(.85+pow(aFlow.y,3.)*.9,1.15+aFlow.y*.55,gather);
  float airborneSize=clamp(grainSize*(5./-mv.z),.65/uDpr,2.8/uDpr);
  vFootprint=mix(airborneSize,${lunarInk.footprint},ink);
  gl_PointSize=vFootprint*uDpr;
}`;
export const flowFragment = `
uniform sampler2D uTexture, uInk;
uniform float uSpin, uPaper;
uniform vec2 uViewport;
varying float vAlpha, vLight, vGather, vInk, vFootprint;
varying vec2 vUv, vInkUv;
varying vec3 vTargetColor;
void main(){
  if(vAlpha<=0.) discard;
  float r=length(gl_PointCoord-.5);
  if(r>.5) discard;
  vec3 tex=texture2D(uTexture,vec2(vUv.x+uSpin/6.2831853,vUv.y)).rgb;
  float lum=dot(tex,vec3(.299,.587,.114));
  vec3 milk=vec3(.64,.86,1.)*(.4+.6*pow(lum,.75))*vLight;
  vec3 color=mix(milk,vec3(.13,.39,.57),uPaper);
  color=mix(color,vTargetColor,vGather);
  float grain=1.-smoothstep(.10,.5,r);
  if(vInk<=0.){ gl_FragColor=vec4(color,vAlpha*grain); return; }
  float footprint=1.-smoothstep(.34,.5,r);
  vec2 offset=(gl_PointCoord-.5)*vec2(1.,-1.)*vFootprint/uViewport;
  // The fragment's ink cutout travels WITH this particle. It is not a static
  // text overlay. The final composite restores only the subpixel antialiasing.
  float ink=step(.001,texture2D(uInk,vInkUv+offset).a);
  gl_FragColor=vec4(color,vAlpha*mix(grain,footprint*ink,smoothstep(0.,.35,vInk)));
}`;

export const inkCompositeFragment = `
uniform sampler2D uDust, uInk;
uniform float uProgress;
varying vec2 vUv;
void main(){
  vec4 dust=texture2D(uDust,vUv);
  vec4 ink=texture2D(uInk,vUv);
  // Coverage comes exclusively from moving/growing particles. The glyph mask
  // supplies edge antialiasing and color, never fills an unoccupied pixel.
  float seal=smoothstep(${lunarTiming.gatherEnd + 0.03},${lunarTiming.inkEnd},uProgress);
  vec4 joined=vec4(ink.rgb,1.)*(dust.a*ink.a);
  gl_FragColor=mix(dust,joined,seal);
}`;
