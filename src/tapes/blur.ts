import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/**
 * Draws a scene, on request out of focus with something sharp in front. All of
 * it is mixed with its real brightness and only then adapted to the screen, so
 * a cassette looks the same on the table and in the hand. The blurred picture
 * is kept while nothing changes.
 */
export class Blur {
  private targets = [4, 0, 0, 4].map((samples) => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples }));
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

  /** `samples` smooth the edges. `soft` is the size of the blurred pictures compared to the sharp one. */
  resize(w: number, h: number, samples: number, soft: number) {
    this.targets.forEach((t, i) => {
      const sharp = i === 0 || i === 3, k = sharp ? 1 : soft;
      if (sharp && t.samples !== samples) { t.dispose(); t.samples = samples; }
      t.setSize(Math.ceil(w * k), Math.ceil(h * k));
    });
  }

  /** Prepares materials for being drawn here. Must not be called in the middle of a frame. */
  compile(what: THREE.Object3D, camera: THREE.Camera, scene: THREE.Scene) {
    this.renderer.setRenderTarget(this.targets[0]);
    const done = this.renderer.compileAsync(what, camera, scene);
    this.renderer.setRenderTarget(null);
    return done;
  }

  /** Draws everything once without showing it. */
  rehearse(scene: THREE.Scene, camera: THREE.Camera) {
    this.renderer.setRenderTarget(this.targets[0]);
    this.renderer.clear();
    this.renderer.render(scene, camera);
    this.renderer.setRenderTarget(null);
  }

  private toScreen(map: THREE.Texture, light: number, target: THREE.WebGLRenderTarget | null) {
    this.quad.material = this.show;
    this.show.uniforms.map.value = map;
    this.show.uniforms.light.value = light;
    this.renderer.setRenderTarget(target);
    this.quad.render(this.renderer);
  }

  /** Everything in focus. */
  plain(scene: THREE.Scene, camera: THREE.Camera) {
    const { renderer, targets: [sharp] } = this;
    renderer.setRenderTarget(sharp);
    renderer.clear();
    renderer.render(scene, camera);
    this.toScreen(sharp.texture, 1, null);
  }

  /** `strength` 0 to 1. Pass `redraw: false` to reuse the last blurred picture. `front` draws what stays sharp. */
  render(scene: THREE.Scene, camera: THREE.Camera, strength: number, redraw: boolean, front: () => void) {
    const { renderer, targets: [sharp, a, b, both] } = this;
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
    }
    renderer.setRenderTarget(both);
    renderer.clear();
    this.toScreen(b.texture, 1 - 0.5 * strength, both);
    front();
    this.toScreen(both.texture, 1, null);
  }
}
