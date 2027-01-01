// Shared shader uniforms and the wind patch used by anything that sways.
export const shared = {
  uTime: { value: 0 },
  uWind: { value: 1 },
  uCenter: { value: null },   // player position, set at start up
};

const WIND = /* glsl */ `
  {
    vec3 wp = position;
    #ifdef USE_INSTANCING
      wp = (instanceMatrix * vec4(position, 1.0)).xyz;
    #endif
    float gust = sin(uTime * 1.6 + wp.x * 0.11 + wp.z * 0.07) + 0.45 * sin(uTime * 3.7 + wp.x * 0.53 + wp.z * 0.41);
    transformed.x += gust * wind * uWind * 0.16;
    transformed.z += sin(uTime * 2.1 + wp.z * 0.19) * wind * uWind * 0.09;
  }
`;

/** Thin foliage keeps its authored normal on both sides, so backs are not black. */
export const TWO_SIDED_LIGHT = ['#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection;'];

export function windy(material, fadeNearCamera = false) {
  material.onBeforeCompile = (s) => {
    s.uniforms.uTime = shared.uTime;
    s.uniforms.uWind = shared.uWind;
    s.vertexShader = 'attribute float wind;\nuniform float uTime, uWind;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + WIND);
    s.fragmentShader = s.fragmentShader.replace(...TWO_SIDED_LIGHT);
    // Leaves right in front of the lens dissolve instead of filling the screen.
    if (fadeNearCamera) s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>',
      '#include <alphatest_fragment>\nif (length(vViewPosition) < 4.5 && fract(dot(gl_FragCoord.xy, vec2(0.5, 0.27))) > (length(vViewPosition) - 2.0) / 2.5) discard;');
  };
  material.customProgramCacheKey = () => 'windy' + fadeNearCamera;
  return material;
}
