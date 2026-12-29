import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** Draws a scene out of focus. The blurred picture is kept while nothing changes. */
export class Blur {
  private targets = [0, 1, 2].map((i) => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: i ? 0 : 4 }));
  private blur = new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, step: { value: new THREE.Vector2() } },
    vertexShader,
    fragmentShader: `uniform sampler2D map; uniform vec2 step; varying vec2 vUv;
      void main() {
        vec4 sum = vec4(0.0); float total = 0.0;
        for (int i = -7; i <= 7; i++) {
          float w = exp(-float(i * i) / 18.0);
          sum += texture2D(map, vUv + step * float(i)) * w; total += w;
        }
        gl_FragColor = sum / total;
      }`,
    depthTest: false,
  });
  private show = new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, light: { value: 1 } },
    vertexShader,
    fragmentShader: `uniform sampler2D map; uniform float light; varying vec2 vUv;
      void main() {
        gl_FragColor = vec4(texture2D(map, vUv).rgb * light, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    depthTest: false,
  });
  private quad = new FullScreenQuad();

  constructor(private renderer: THREE.WebGLRenderer) {}

  resize(w: number, h: number) { this.targets.forEach((t) => t.setSize(w, h)); }

  /** `strength` 0 to 1. Pass `redraw: false` to reuse the last blurred picture. */
  render(scene: THREE.Scene, camera: THREE.Camera, strength: number, redraw: boolean) {
    const { renderer, targets: [sharp, a, b] } = this;
    if (redraw) {
      renderer.setRenderTarget(sharp);
      renderer.clear();
      renderer.render(scene, camera);
      this.quad.material = this.blur;
      let from = sharp;
      const { map, step } = this.blur.uniforms;
      for (const scale of [1, 0.45]) {
        const r = (strength * scale * sharp.height) / 190;
        for (const [target, x, y] of [[a, r / sharp.width, 0], [b, 0, r / sharp.height]] as const) {
          map.value = from.texture;
          step.value.set(x, y);
          renderer.setRenderTarget(target);
          this.quad.render(renderer);
          from = target;
        }
      }
      renderer.setRenderTarget(null);
    }
    this.quad.material = this.show;
    this.show.uniforms.map.value = b.texture;
    this.show.uniforms.light.value = 1 - 0.5 * strength;
    this.quad.render(renderer);
  }
}
