import * as T from "three";
import type { City, Frame } from "../../sim/model";
// World-space markers stay aligned with the affected street through an orbit.
// UV distance fields draw the work-zone hatching and the evidence wavefront.
export function effects(scene: T.Scene) {
  const geometry = new T.PlaneGeometry(1, 1);
  const uniforms = { clock: { value: 0 }, channel: { value: 0 } };
  const vertexShader = `varying vec2 xy;
 void main(){
 xy=uv-.5;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`;
  const fragmentShader = `varying vec2 xy;
 uniform float clock,channel;
 void main(){
 if(channel<.5){
 float edge=max(abs(xy.x),abs(xy.y));
 float stripes=1.-smoothstep(.22,.27,fract(xy.x*20.+xy.y*3.-clock*.4));
 float alpha=.12+.24*stripes+.47*smoothstep(.46,.49,edge);
 gl_FragColor=vec4(1.,.26,.1,alpha);
 }else{
 float d=length(xy)*2.;
 float t=fract(d*3.-clock*.54);
 float ring=pow(1.-abs(t*2.-1.),5.)*(1.-smoothstep(.5,1.,d));
 gl_FragColor=vec4(1.,.66,.24,ring*.85);
 }
 }`;
  const create = (channel: number) => {
    const mesh = new T.Mesh(
      geometry,
      new T.ShaderMaterial({
        uniforms: { clock: uniforms.clock, channel: { value: channel } },
        vertexShader,
        fragmentShader,
        depthTest: false,
        depthWrite: false,
        transparent: true,
        blending: T.AdditiveBlending,
      }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.visible = false;
    scene.add(mesh);
    return mesh;
  };
  const trench = create(0),
    wave = create(1);
  return (c: City, f: Frame, time: number, chapter: number) => {
    uniforms.clock.value = time;
    const sites = f.action.ids.map((i) => c.sites[i]);
    const work =
      f.action.kind === "trench" &&
      sites.length >= 3 &&
      sites.every((s) => s.zone === sites[0].zone);
    trench.visible = work;
    if (work) {
      const left = Math.min(...sites.map((s) => s.x)),
        right = Math.max(...sites.map((s) => s.x));
      trench.scale.set(right - left + 2.2, 1.75, 1);
      trench.position.set((left + right) / 2, 0.13, sites[0].z);
    }
    wave.visible = f.alarm?.type === "Inferred" && chapter !== 5;
    if (wave.visible) {
      const site = c.sites[f.alarm!.location!];
      wave.scale.set(17, 17, 1);
      wave.position.set(site.x, 0, site.z);
    }
    return trench.visible || wave.visible;
  };
}
