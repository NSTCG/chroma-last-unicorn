import { Msh, SGeo, SMat } from '../engine/three.js';
import { stdVS } from './common.js';

export function createRainbowSky(scene) {
  const uniforms = {
    uTime: { value: 0 },
    uAwakened: { value: 0 },
    uStorm: { value: 0 },
    uLightning: { value: 0 },
    uBlizzard: { value: 0 }
  };

  const mat = SMat({
    vertexShader: stdVS,
    fragmentShader: `precision highp float;uniform float uTime,uAwakened,uStorm,uLightning,uBlizzard;varying vec3 vWP;void main(){vec3 d=normalize(vWP);float el=clamp(d.y,0.,1.),t=uTime*.3;vec3 grey=mix(vec3(.04,.04,.05),vec3(.12,.12,.16),el),sky=mix(mix(vec3(.26,.15,.24),vec3(.96,.55,.52),smoothstep(0.,.35,el)),vec3(.14,.06,.28),smoothstep(.35,1.,el));float c1=exp(-abs(d.y-(sin(d.x*2.2+d.z*1.5+t)*.14+.28))*14.),c2=exp(-abs(d.y-(sin(d.z*2.-d.x*1.8-t*.7)*.16+.48))*12.);vec3 cCol=mix(vec3(1.,.85,.65),vec3(1.,.45,.75),sin(d.x*3.+t)*.5+.5);vec2 starUV1=(d.xz/(d.y+.18))*95.+vec2(uTime*.12,uTime*.08);vec2 cell1=floor(starUV1);float seed1=fract(sin(dot(cell1,vec2(12.9898,78.233)))*43758.5453);float blink1=pow(sin(uTime*(2.5+seed1*5.)+seed1*6.28)*.5+.5,2.2);float star1=pow(fract(sin(dot(cell1,vec2(93.11,41.77)))*23421.63),36.)*blink1;vec2 starUV2=(d.xz/(d.y+.22))*175.-vec2(uTime*.06,uTime*.14);vec2 cell2=floor(starUV2);float seed2=fract(sin(dot(cell2,vec2(37.49,19.83)))*19283.41);float blink2=sin(uTime*(3.5+seed2*6.)+seed2*6.28)*.5+.5;float star2=pow(fract(sin(dot(cell2,vec2(15.23,81.39)))*38291.17),42.)*blink2;float nebula=(sin(d.x*4.+uTime*.2)*cos(d.z*4.-uTime*.15)*.5+.5)*smoothstep(.45,.95,el);vec3 nebulaCol=mix(vec3(.3,.1,.5),vec3(.1,.4,.7),sin(uTime*.3+d.x*2.)*.5+.5)*nebula*.45;float lookUpFactor=smoothstep(.32,.88,el);float starVisible=max(uAwakened,.65*lookUpFactor);vec3 starsCol=(vec3(.9,.95,1.)*star1*3.8+vec3(1.,.85,.5)*star2*3.2)*starVisible*lookUpFactor;vec3 baseSky=mix(grey,sky+(c1*.6+c2*.4)*cCol+nebulaCol,uAwakened)+starsCol;vec3 stormSky=mix(vec3(.018,.015,.03),vec3(.07,.06,.11),el);float stormRoll=sin(d.x*4.2+t*2.4)*cos(d.z*3.6-t*1.9)*.5+.5;stormSky+=vec3(.07,.05,.11)*stormRoll;vec3 blizzSky=mix(vec3(.01,.012,.025),vec3(.035,.04,.075),el);float blizzGust=sin(d.x*5.5-uTime*1.8)*cos(d.z*4.8+uTime*1.2)*.5+.5;blizzSky+=vec3(.03,.04,.07)*blizzGust;vec3 finalSky=mix(baseSky,stormSky,uStorm);finalSky=mix(finalSky,blizzSky,uBlizzard);gl_FragColor=vec4(finalSky+vec3(.82,.88,1.)*uLightning,1.);}`,
    uniforms,
    side: 1,
    depthWrite: false
  });

  const mesh = Msh(SGeo(220, 16, 12), mat);
  scene.add(mesh);

  return {
    mesh,
    uniforms,
    update: (delta) => { uniforms.uTime.value += delta; }
  };
}
