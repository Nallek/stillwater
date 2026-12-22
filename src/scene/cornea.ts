import * as THREE from 'three';

// The iris is seen through a single wet surface. xy is position on the
// aperture, z the pupil radius, w the pupil height (negative for cuttlefish).
// All coordinates travel with their vertices through swimming morphs.
export const cornea=new THREE.MeshStandardMaterial({
  vertexColors:true,side:THREE.DoubleSide,roughness:.38,metalness:0
});
cornea.customProgramCacheKey=()=> 'stillwater-cornea';
cornea.onBeforeCompile=shader=>{
  shader.vertexShader='attribute vec4 aperture; varying vec4 vEye;\n'+shader.vertexShader
    .replace('#include <begin_vertex>','#include <begin_vertex>\n vEye=aperture;');
  shader.fragmentShader=`
    varying vec4 vEye;
    float irisHash(vec2 p) {
      vec3 h=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
      h+=dot(h,h.yzx+33.33);
      return fract((h.x+h.y)*h.z);
    }
    float irisNoise(vec2 p) {
      vec2 a=floor(p),f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(irisHash(a),irisHash(a+vec2(1.,0.)),f.x),
        mix(irisHash(a+vec2(0.,1.)),irisHash(a+1.),f.x),f.y);
    }
  `+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec2 q=vEye.xy;
    float radius=length(q);
    float softness=clamp(.55*length(fwidth(q)),.003,.15);
    float lensMask=step(.01,vEye.z);
    float pupil=max(vEye.z,.01);
    float slit=abs(vEye.w);
    vec2 p=q;
    // A sinuous W or a rounded horizontal slit sits below the cornea.
    if(vEye.w<0.) {
      float u=clamp(q.x/pupil,-1.,1.);
      p.y-=.139*cos(6.283185*u)+.27*u*u-.095;
    }
    p.y/=max(.1,slit);
    float opening=slit<.4 ? pow(pow(abs(p.x),3.)+pow(abs(p.y),3.),.33333) : length(p);
    float width=clamp(.56*fwidth(opening),.004,.19);
    float iris=smoothstep(pupil-width,pupil+width,opening);
    float detail=1.-smoothstep(.024,.11,softness);
    vec2 dir=q/max(.055,radius);
    float strands=irisNoise(dir*24.+2.*q);
    float fleck=irisNoise(q*37.);
    float yarn=irisNoise(dir*78.+q*7.+strands);
    float pigment=.78+(.6*(strands-.5)+.61*(yarn-.5)+.44*(fleck-.5))*detail;
    float hood=1.-.74*smoothstep(.05,.89,q.y+.15*q.x);
    float edge=1.-.91*smoothstep(.79,1.,radius);
    float inner=exp(-22.*abs(opening-pupil-.044));
    vec3 tissue=diffuseColor.rgb*pigment;
    tissue+=vec3(.21,.152,.066)*inner*(.5+strands);
    tissue=mix(tissue,vec3(.032,.021,.014),.86*smoothstep(.94,1.04,radius));
    vec3 ink=vec3(.0012,.0021,.0037);
    diffuseColor.rgb=mix(diffuseColor.rgb,mix(ink,tissue*edge*hood,iris),lensMask);
  `).replace('#include <opaque_fragment>',`
    // Reflections slide over the lens with the camera. A soft surface
    // horizon and a short broken strip from the lamp replace painted dots.
    vec3 eyeView=normalize(vViewPosition);
    vec3 reflected=inverseTransformDirection(reflect(-eyeView,normal),viewMatrix);
    float sky=smoothstep(.16,.82,reflected.y);
    float rim=pow(1.-clamp(dot(normal,eyeView),0.,1.),3.);
    float pane=smoothstep(.5,.9,reflected.y)*(1.-smoothstep(.19,.55,abs(reflected.z-.29)));
    float lamp=exp(-90.*pow(abs(reflected.y-.78),2.)-10.*pow(abs(reflected.x+.35),2.))*smoothstep(.02,.54,reflected.z);
    vec3 sheen=vec3(.65,.84,.97)*(.024*sky+.057*pane+.058*rim)+vec3(.69,.81,.86)*lamp*.285;
    outgoingLight=mix(outgoingLight,outgoingLight-.72*totalSpecular+sheen,
      lensMask*(1.-smoothstep(.78,1.,radius)));
    #include <opaque_fragment>
  `);
};
