import * as THREE from 'three';
import { randStream } from './critterMesh';
import { seaTime } from './pigment';
import { activeHabitat } from '../game/habitats';
import { TANK_W, WATER_Y, TANK_D } from './constants';

// The distant water is a continuation of the viewing ray. Its three layers
// slide at different rates on orbit. No opaque panel faces the camera.
export function createOpenWater(){
  const group=new THREE.Group();
  const tint={value:new THREE.Color()};
  const distance=new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,
    uniforms:{t:seaTime,tint},
    vertexShader:`
      varying vec3 at;
      void main(){
        at=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
      }
    `,
    fragmentShader:`
      uniform vec3 tint;
      uniform mat4 modelMatrix;
      uniform float t;
      varying vec3 at;
      float hash(float x){return fract(sin(x*31.59)*3245.33);}
      float mist(float x){
        float f=fract(x);
        return mix(hash(floor(x)),hash(floor(x)+1.),f*f*(3.-2.*f));
      }
      void main(){
        vec3 dir=normalize(at-cameraPosition);
        float scale=length(modelMatrix[1].xyz);
        float h=clamp(at.y/scale,0.,1.);
        vec3 col=mix(vec3(.001,.012,.039),tint*.84+.04,h*h);
        float x=(at.x+at.z*.37)/scale+.3*(1.-h);
        float shaft=pow(mist(12.*x+.2*sin(.46*t))+mist(32.*x-t*.054)*.25,4.);
        col+=vec3(.026,.152,.21)*(shaft+.45*mist(3.*x))*(.08+h*h);
        for(int i=0;i<3;i++){
          float d=1.-.4*float(i);
          float u=x+(dir.x+.37*dir.z)*d+float(i)*21.14;
          float bank=.08+.16*d+.17*mist(7.*u)+.048*mist(17.*u)+.021*mist(63.*u)+.014*mist(164.*u);
          bank*=.55+.84*smoothstep(.24,1.29,abs(at.x)/scale);
          col=mix(col,col*(.38+d*.21)+vec3(.0,.002,.004),1.-smoothstep(bank-.03,bank+.02,h));
        }
        gl_FragColor=vec4(col,1.);
      }
    `
  });
  const hull=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),distance);
  hull.renderOrder=-10;
  const rand=randStream(160);
  const plankton=new THREE.BufferGeometry();
  const motes=new Float32Array(1152*3);
  for(let i=0;i<motes.length;i++)motes[i]=rand()-.5;
  plankton.setAttribute('position',new THREE.BufferAttribute(motes,3));
  const drift=new THREE.Points(plankton,new THREE.ShaderMaterial({
    uniforms:{t:seaTime},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`
      uniform float t;
      varying float glint;
      void main(){
        vec3 p=position*.97;
        p.x+=.011*sin(t*.16+p.z*39.);
        p.y=.93*(fract(p.y+t*.009+.012*sin(p.x*7.+t*.31))-.5);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(32./-mv.z,1.,3.);
        glint=.11+.088*sin(t*1.83+p.z*101.);
      }`,
    fragmentShader:`
      varying float glint;
      void main(){
        gl_FragColor=vec4(.68,.88,1.,glint*(1.-smoothstep(.04,.5,length(gl_PointCoord-.5))));
      }`
  }));
  group.add(hull,drift);
  group.userData.skipOutline=true;
  function fit(){
    group.visible=!!activeHabitat?.ocean;
    if(!group.visible)return;
    group.position.y=WATER_Y*.5;
    group.scale.set(TANK_W-.098,WATER_Y,TANK_D-.098);
    tint.value.set(activeHabitat!.tint);
  }
  fit();
  return {group,fit};
}
