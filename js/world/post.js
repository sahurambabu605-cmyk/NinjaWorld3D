// Cinematic finish: bloom, sun shafts, contact shading, filmic colour grade and vignette.
const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export class Post {
  constructor(THREE, renderer) {
    this.THREE = THREE;
    this.renderer = renderer;
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.cam = new THREE.Camera();
    this.size = new THREE.Vector2();
    this.sun = new THREE.Vector3();
    this.samples = -1;
    const mat = (fragmentShader, uniforms, defines) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...(defines && { defines }) });

    // Keeps only what is bright enough to glow.
    this.bright = mat(`uniform sampler2D map; uniform vec2 px; varying vec2 vUv;
      void main(){
        vec3 c = (texture2D(map, vUv + px * vec2(-1,-1)).rgb + texture2D(map, vUv + px * vec2(1,-1)).rgb +
                  texture2D(map, vUv + px * vec2(-1,1)).rgb + texture2D(map, vUv + px * vec2(1,1)).rgb) * 0.25;
        float l = max(c.r, max(c.g, c.b));
        gl_FragColor = vec4(c * smoothstep(0.72, 1.15, l), 1.0);
      }`, { map: { value: null }, px: { value: new THREE.Vector2() } });

    this.blur = mat(`uniform sampler2D map; uniform vec2 dir; varying vec2 vUv;
      void main(){
        vec3 c = texture2D(map, vUv).rgb * 0.227;
        c += (texture2D(map, vUv + dir * 1.385).rgb + texture2D(map, vUv - dir * 1.385).rgb) * 0.316;
        c += (texture2D(map, vUv + dir * 3.231).rgb + texture2D(map, vUv - dir * 3.231).rgb) * 0.070;
        gl_FragColor = vec4(c, 1.0);
      }`, { map: { value: null }, dir: { value: new THREE.Vector2() } });

    this.rays = mat(`uniform sampler2D map; uniform vec2 sun; varying vec2 vUv;
      void main(){
        vec2 step = (sun - vUv) / 20.0, p = vUv;
        vec3 c = vec3(0.0); float w = 1.0;
        for (int i = 0; i < 20; i++) { p += step; c += texture2D(map, p).rgb * w; w *= 0.9; }
        gl_FragColor = vec4(c / 8.0, 1.0);
      }`, { map: { value: null }, sun: { value: new THREE.Vector2() } });

    const uniforms = {
      map: { value: null }, depthMap: { value: null }, glow: { value: null }, shafts: { value: null },
      shaftColor: { value: new THREE.Color() }, px: { value: new THREE.Vector2() }, near: { value: 0.4 }, far: { value: 2200 }, focal: { value: 1 },
    };
    const composite = `
      uniform sampler2D map, glow, shafts, depthMap; uniform vec3 shaftColor; uniform vec2 px; uniform float near, far, focal; varying vec2 vUv;
      #ifdef AO
      float dist(vec2 uv){ float d = texture2D(depthMap, uv).x; return near * far / (far - d * (far - near)); }
      // Darkens creases: a point is shaded when its neighbours on both sides are nearer the eye.
      float occlusion(){
        float z = dist(vUv);
        if (z > 90.0) return 1.0;
        float r = clamp(0.45 * focal / z, 2.0, 40.0), sum = 0.0;
        float turn = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 3.14159;
        for (int i = 0; i < 6; i++) {
          float a = turn + float(i) * 0.5236;
          vec2 o = vec2(cos(a), sin(a)) * px * r * (0.35 + 0.65 * fract(float(i) * 0.618));
          float d = z - (dist(vUv + o) + dist(vUv - o)) * 0.5;
          sum += smoothstep(0.015, 0.22, d) * (1.0 - smoothstep(0.5, 1.4, d));
        }
        return 1.0 - sum / 6.0 * 0.75 * (1.0 - smoothstep(50.0, 90.0, z));
      }
      #endif
      void main(){
        vec3 c = texture2D(map, vUv).rgb;
        // Mild sharpening to keep distant detail crisp.
        vec3 around = texture2D(map, vUv + vec2(px.x, 0.0)).rgb + texture2D(map, vUv - vec2(px.x, 0.0)).rgb +
                      texture2D(map, vUv + vec2(0.0, px.y)).rgb + texture2D(map, vUv - vec2(0.0, px.y)).rgb;
        c = max(c + (c - around * 0.25) * 0.22, 0.0);
        #ifdef AO
        c *= occlusion();
        #endif
        c += texture2D(glow, vUv).rgb * 0.55 + texture2D(shafts, vUv).rgb * shaftColor;
        // Filmic shoulder: highlights roll off instead of clipping.
        c = mix(c, 1.0 - 0.28 * exp(-(c - 0.72) / 0.28), step(0.72, c));
        c = pow(c, vec3(1.0 / 2.2));
        // Grade: richer contrast, a little less candy, cool shadows and warm highlights.
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        c = mix(vec3(l), c, 0.9);
        c = mix(c, c * c * (3.0 - 2.0 * c), 0.32);
        c *= mix(vec3(0.93, 0.98, 1.08), vec3(1.06, 1.01, 0.93), smoothstep(0.1, 0.8, l));
        vec2 q = vUv - 0.5;
        c *= 1.0 - dot(q, q) * 0.42;
        gl_FragColor = vec4(c, 1.0);
      }`;
    this.plain = mat(composite, uniforms);
    this.shaded = mat(composite, uniforms, { AO: '' });
    this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    this.black.needsUpdate = true;
  }

  /** (Re)creates the buffers to match the canvas. */
  allocate(w, h, samples) {
    if (this.scene && this.scene.width === w && this.scene.height === h && this.samples === samples) return;
    const THREE = this.THREE;
    this.dispose();
    this.samples = samples;
    const target = (tw, th, extra) => new THREE.WebGLRenderTarget(Math.max(1, tw), Math.max(1, th), { type: THREE.HalfFloatType, depthBuffer: false, ...extra });
    this.scene = target(w, h, { depthBuffer: true, samples, depthTexture: new THREE.DepthTexture(Math.max(1, w), Math.max(1, h), THREE.UnsignedIntType) });
    this.half = [target(w >> 2, h >> 2), target(w >> 2, h >> 2)];
    this.small = [target(w >> 3, h >> 3), target(w >> 3, h >> 3)];
    this.shaft = target(w >> 2, h >> 2);
  }

  dispose() {
    this.scene?.depthTexture.dispose();
    for (const t of [this.scene, this.shaft, ...(this.half || []), ...(this.small || [])]) t?.dispose();
    this.scene = null;
  }

  pass(material, to) {
    this.quad.material = material;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.quad, this.cam);
  }

  render(scene, camera, sky, tier) {
    const r = this.renderer;
    r.getDrawingBufferSize(this.size);
    const { x: w, y: h } = this.size;
    this.allocate(w, h, tier === 'high' ? 4 : 2);
    r.setRenderTarget(this.scene);
    r.render(scene, camera);
    const info = { calls: r.info.render.calls, triangles: r.info.render.triangles };

    // Bloom: two blurred sizes, added together.
    const [a, b] = this.half, [c, d] = this.small, blur = this.blur.uniforms;
    this.bright.uniforms.map.value = this.scene.texture;
    this.bright.uniforms.px.value.set(1 / w, 1 / h);
    this.pass(this.bright, a);
    blur.map.value = a.texture; blur.dir.value.set(1 / a.width, 0); this.pass(this.blur, b);
    blur.map.value = b.texture; blur.dir.value.set(0, 1 / a.height); this.pass(this.blur, a);

    // Sun shafts, only while the sun is somewhere near the view.
    const u = this.plain.uniforms;
    u.shafts.value = this.black;
    this.sun.copy(sky.env.sunDir.value).multiplyScalar(1000).add(camera.position).project(camera);
    const facing = camera.getWorldDirection(this.forward ||= new this.THREE.Vector3()).dot(sky.env.sunDir.value);
    const strength = facing > 0.2 ? (facing - 0.2) * (1 - sky.gloom) * (1 - sky.night) : 0;
    if (strength > 0.01) {
      this.rays.uniforms.map.value = a.texture;
      this.rays.uniforms.sun.value.set(this.sun.x * 0.5 + 0.5, this.sun.y * 0.5 + 0.5);
      this.pass(this.rays, this.shaft);
      u.shafts.value = this.shaft.texture;
      u.shaftColor.value.copy(sky.env.sunColor.value).multiplyScalar(Math.min(0.75, strength));
    }

    blur.map.value = a.texture; blur.dir.value.set(1 / c.width, 0); this.pass(this.blur, c);
    blur.map.value = c.texture; blur.dir.value.set(0, 1 / c.height); this.pass(this.blur, d);
    blur.map.value = d.texture; blur.dir.value.set(2 / c.width, 0); this.pass(this.blur, c);
    blur.map.value = c.texture; blur.dir.value.set(0, 2 / c.height); this.pass(this.blur, d);

    u.map.value = this.scene.texture;
    u.depthMap.value = this.scene.depthTexture;
    u.glow.value = d.texture;
    u.px.value.set(1 / w, 1 / h);
    u.near.value = camera.near; u.far.value = camera.far;
    u.focal.value = h / (2 * Math.tan((camera.fov * Math.PI) / 360));
    this.pass(tier === 'high' ? this.shaded : this.plain, null);
    return info;
  }
}
