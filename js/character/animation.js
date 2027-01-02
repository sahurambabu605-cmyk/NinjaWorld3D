// Procedural animation. Every pose is a target that the skeleton eases toward, so
// changing state never snaps.
import { clamp } from '../core/utils.js';

const JOINTS = ['spine', 'chest', 'neck', 'head', 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR', 'legL', 'legR', 'shinL', 'shinR', 'footL', 'footR', 'cape', 'cape2', 'hairB', 'hairF'];

const ease = (k) => 1 - (1 - k) * (1 - k);

/**
 * state: { speed, grounded, attack (0..1 or -1), style ('sword'|'punch'|'kick'|'smash'|'throw'|'spin'), variant,
 * block, roll (0..1 or -1), cast, hurt, dead (seconds or -1), windup, sit, talk, gesture, stoop, armed, wind }
 */
export function animate(rig, s, dt) {
  if (!rig.bones) return;
  const B = rig.bones, st = rig.state;
  dt = Math.min(dt, 0.05);
  st.time += dt;
  const speed = s.speed || 0, t = st.time;
  st.phase += dt * (speed > 0.1 ? 1.2 + speed * 1.3 : 0);
  const run = clamp(speed / 7, 0, 1), walk = clamp(speed / 2.5, 0, 1), sprint = clamp((speed - 8) / 3, 0, 1);
  const ph = st.phase, sw = Math.sin(ph), cw = Math.cos(ph);

  // Turning and landing are detected here so callers need not report them.
  const yaw = rig.root.rotation.y;
  const turn = Math.atan2(Math.sin(yaw - st.yaw), Math.cos(yaw - st.yaw)) / Math.max(dt, 0.001);
  st.yaw = yaw;
  const grounded = s.grounded !== false;
  if (grounded && !st.grounded) st.land = 0.24;
  st.grounded = grounded;
  st.land = Math.max(0, st.land - dt);

  const p = {};
  for (const j of JOINTS) p[j] = [0, 0, 0];
  const set = (j, x, y = 0, z = 0) => { p[j][0] = x; p[j][1] = y; p[j][2] = z; };
  let hipY = 0, hipZ = 0, lean = 0, roll = clamp(-turn * 0.025 * run, -0.22, 0.22), rate = 14, curl = 0.35, bodyX = 0, bodyY = 0;

  // ---- idle breathing blending into walk and run ----
  const breath = Math.sin(t * 1.9 + rig.seed) * (1 - walk);
  set('chest', breath * 0.018);
  set('armL', breath * 0.02, 0, 0.09 + breath * 0.012);
  set('armR', breath * 0.02, 0, -0.09 - breath * 0.012);
  set('foreL', -0.16); set('foreR', -0.16);
  set('head', Math.sin(t * 0.47 + rig.seed) * 0.04 * (1 - walk), Math.sin(t * 0.31 + rig.seed * 2) * 0.22 * (1 - walk));
  hipY += breath * 0.006;

  if (speed > 0.1) {
    const stride = walk * (0.42 + run * 0.62);
    set('legL', -sw * stride - run * 0.1); set('legR', sw * stride - run * 0.1);
    set('shinL', Math.max(0, cw) * (0.5 + run * 1.35) * walk + 0.06);
    set('shinR', Math.max(0, -cw) * (0.5 + run * 1.35) * walk + 0.06);
    set('footL', sw * 0.25 * walk); set('footR', -sw * 0.25 * walk);
    const swing = walk * (0.35 + run * 0.65);
    set('armL', sw * swing, 0, 0.1); set('armR', -sw * swing, 0, -0.1);
    set('foreL', -0.2 - run * 1.15 + sw * 0.18 * walk); set('foreR', -0.2 - run * 1.15 - sw * 0.18 * walk);
    hipY += (Math.abs(cw) - 0.5) * (0.035 + run * 0.06) * walk;
    lean = run * 0.17;
    set('chest', run * 0.05, -sw * 0.12 * walk);
    set('spine', 0, sw * 0.06 * walk);
    set('head', -lean * 0.6, sw * 0.05);
    curl = 0.35 + run * 0.7;
    if (sprint > 0) {
      // The sprint: body low and arms streaming behind.
      lean += sprint * 0.36;
      for (const [arm, fore, z] of [['armL', 'foreL', 1], ['armR', 'foreR', -1]]) {
        p[arm][0] += (1.15 - p[arm][0]) * sprint; p[arm][2] += (z * 0.22 - p[arm][2]) * sprint;
        p[fore][0] += (-0.15 - p[fore][0]) * sprint;
      }
      set('head', -lean * 0.75);
    }
  }
  // Weight shifts forward when setting off and back when pulling up.
  if (s.push && grounded) {
    const push = clamp(s.push / 30, -1, 1);
    lean += push * 0.2;
    p.head[0] -= push * 0.1;
    if (push < -0.15) { p.legL[0] += push * 0.5; p.shinL[0] -= push * 0.35; p.armL[2] -= push * 0.3; p.armR[2] += push * 0.3; }
  }
  if (s.stoop) { lean += 0.24; p.head[0] -= 0.18; p.chest[0] += 0.1; p.shinL[0] += 0.08; p.shinR[0] += 0.08; p.legL[0] -= 0.06; p.legR[0] -= 0.06; }

  // ---- in the air, then the landing crouch ----
  if (!grounded) {
    set('legL', -0.85); set('shinL', 1.25); set('legR', 0.18); set('shinR', 0.65); set('footL', 0.25); set('footR', 0.35);
    set('armL', -0.35, 0, 0.9); set('armR', 0.15, 0, -0.9); set('foreL', -0.7); set('foreR', -0.6);
    lean = 0.14;
  } else if (st.land > 0) {
    const k = Math.sin((st.land / 0.24) * Math.PI) * (1 - run * 0.6);
    hipY -= k * 0.17; p.legL[0] -= k * 0.65; p.legR[0] -= k * 0.65; p.shinL[0] += k * 1.25; p.shinR[0] += k * 1.25;
    p.footL[0] -= k * 0.55; p.footR[0] -= k * 0.55; lean += k * 0.3; p.armL[2] += k * 0.35; p.armR[2] -= k * 0.35;
    rate = 24;
  }

  if (s.vault >= 0) {
    // One hand down on the obstacle, legs swung up to the side.
    const k = Math.sin(clamp(s.vault, 0, 1) * Math.PI);
    set('armL', -0.5 * k, 0, 0.3); set('foreL', -0.25); set('armR', -1.2 * k, 0, -0.8 * k); set('foreR', -0.6);
    set('legL', -1.5 * k - 0.2, 0, 0.5 * k); set('legR', -1.1 * k, 0, 0.25 * k); set('shinL', 1.4 * k + 0.1); set('shinR', 1.7 * k + 0.1);
    lean = 0.35 * k; roll = -0.35 * k; hipY = -0.1 * k; curl = 0.3; rate = 22;
  }
  if (s.sit) {
    hipY = -0.34; hipZ = -0.02; lean = 0.03;
    set('legL', -1.52, 0, 0.05); set('legR', -1.52, 0, -0.05); set('shinL', 1.5); set('shinR', 1.5);
    set('armL', -0.42, 0, 0.14); set('armR', -0.42, 0, -0.14); set('foreL', -1.05); set('foreR', -1.05);
    curl = 0.25;
  }

  // ---- conversation: a nodding head and a gesturing hand ----
  if (s.talk || s.gesture) {
    const beat = Math.sin(t * 3.1 + rig.seed), slow = Math.sin(t * 1.3 + rig.seed);
    p.head[0] += Math.sin(t * 4.3) * 0.05;
    p.head[1] = slow * 0.12;
    set('armR', -0.5 + beat * 0.22, 0.25, -0.22); set('foreR', -1.25 + Math.sin(t * 4.2) * 0.28); set('handR', 0, -1.2 + beat * 0.3, 0);
    if (slow > 0.35) { set('armL', -0.3, -0.2, 0.2); set('foreL', -0.9 - beat * 0.2); set('handL', 0, 1.1, 0); }
    curl = 0.12;
  }

  // ---- combat ----
  if (s.block) {
    set('armR', -1.25, 0, 0.48); set('foreR', -1.5, 0, 0.3); set('armL', -1.2, 0, -0.48); set('foreL', -1.55, 0, -0.3);
    lean = 0.16; p.head[0] = 0.08; hipY -= 0.07; set('legL', -0.45); set('shinL', 0.55); set('legR', 0.25); set('shinR', 0.35);
    curl = 1.3; rate = 26;
  }
  if (s.windup) {
    rate = 12; curl = 1.3;
    if (s.style === 'kick') { set('legR', 0.5); set('shinR', 1.3); set('armL', -0.9, 0, 0.5); set('armR', 0.3, 0, -0.6); lean = 0.05; }
    else if (s.style === 'punch') { set('armR', 0.55, 0, -0.35); set('foreR', -2.0); set('armL', -1.2, 0, 0.1); set('foreL', -0.9); p.chest[1] = -0.55; }
    else if (s.style === 'smash') { set('armR', -2.85, 0, 0.1); set('armL', -2.85, 0, -0.1); set('foreR', -0.5); set('foreL', -0.5); lean = -0.22; }
    else if (s.style === 'throw') { set('armR', -2.5, 0, -0.35); set('foreR', -1.4); set('armL', -1.1); p.chest[1] = -0.5; }
    else { set('armR', -2.4, 0, -0.5); set('foreR', -0.8); p.chest[1] = -0.6; lean = -0.06; }
    hipY -= 0.05;
  }
  if (s.attack >= 0) {
    const k = clamp(s.attack / 0.62, 0, 1), e = ease(k);
    rate = 34; curl = 1.35;
    set('legL', -0.5); set('shinL', 0.5); set('legR', 0.35); set('shinR', 0.25);
    const style = s.style || 'sword';
    if (style === 'punch') {
      const left = s.variant === 1;
      const [a, f, o, of] = left ? ['armL', 'foreL', 'armR', 'foreR'] : ['armR', 'foreR', 'armL', 'foreL'];
      set(a, -1.6 * e - 0.1, 0, left ? 0.05 : -0.05); set(f, -1.8 * (1 - e) - 0.05);
      set(o, -0.5, 0, left ? -0.35 : 0.35); set(of, -2.0);
      p.chest[1] = (left ? -1 : 1) * (-0.4 + e * 0.85); lean = 0.08 + e * 0.16;
    } else if (style === 'kick') {
      // A turning kick: wind the hip round and snap the leg out.
      set('legR', -0.2 - 1.45 * e, 0, -0.55 * Math.sin(e * Math.PI)); set('shinR', 1.6 * (1 - e)); set('footR', 0.5 * e);
      set('legL', 0.1); set('shinL', 0.2);
      set('armL', -0.7, 0, 0.9); set('armR', 0.55, 0, -0.75); set('foreL', -0.9); set('foreR', -0.7);
      p.chest[1] = -0.7 + e * 1.1; lean = -0.24 * e; hipY += 0.03;
    } else if (style === 'smash') {
      set('armR', -2.9 + e * 2.5, 0, 0.18); set('armL', -2.9 + e * 2.5, 0, -0.18); set('foreR', -0.35); set('foreL', -0.35);
      lean = -0.22 + e * 0.75; hipY -= e * 0.13; p.legL[0] -= e * 0.3; p.shinL[0] += e * 0.5;
    } else if (style === 'throw') {
      set('armR', -2.6 + e * 1.6, 0, -0.25); set('foreR', -1.3 * (1 - e)); set('armL', -0.4 + e * 0.9, 0, 0.3); p.chest[1] = -0.5 + e * 1.0; lean = e * 0.18;
    } else if (s.variant === 1) { // backhand
      set('armR', -1.42, 0, 0.85 - e * 2.2); set('foreR', -0.15); set('armL', -0.35, 0, 0.55); p.chest[1] = 0.75 - e * 1.45; set('handR', 0, 0, -0.3);
    } else if (s.variant === 2) { // overhead
      set('armR', -2.9 + e * 2.4, 0, 0.14); set('armL', -2.9 + e * 2.4, 0, -0.14); set('foreR', -0.3); set('foreL', -0.3); lean = -0.2 + e * 0.6; hipY -= e * 0.1;
    } else { // forehand slash
      set('armR', -1.45, 0, -1.45 + e * 2.25); set('foreR', -0.2); set('armL', -0.5, 0, 0.5); p.chest[1] = -0.75 + e * 1.4; set('handR', 0, 0, 0.3);
    }
    p.head[1] = -p.chest[1] * 0.75;
  }
  if (s.cast) {
    // Two hands drawn together in front, then pushed out.
    set('armL', -1.35, -0.35, -0.22); set('armR', -1.35, 0.35, 0.22); set('foreL', -0.55); set('foreR', -0.55);
    lean = 0.1; p.chest[1] = 0; curl = 0.1; rate = 30; hipY -= 0.05;
    set('legL', -0.4); set('shinL', 0.45); set('legR', 0.25); set('shinR', 0.25);
  }
  if (s.hurt) { lean = -0.34; p.head[0] = -0.35; p.chest[0] = -0.12; p.armL[2] = 0.65; p.armR[2] = -0.65; p.armL[0] = -0.3; p.armR[0] = -0.3; p.shinL[0] += 0.3; p.shinR[0] += 0.3; hipY -= 0.06; rate = 30; }

  if (s.roll >= 0) {
    set('legL', -1.9); set('legR', -1.75); set('shinL', 2.2); set('shinR', 2.15); set('armL', -1.35, 0, -0.2); set('armR', -1.35, 0, 0.2); set('foreL', -1.4); set('foreR', -1.4);
    set('chest', 0.6); set('head', 0.5); hipY = -0.42; lean = 0.3; rate = 30; curl = 1.2;
    bodyX = ease(s.roll) * Math.PI * 2; bodyY = Math.sin(s.roll * Math.PI) * 0.12;
  }

  if (s.dead >= 0) {
    // Knees buckle, then the body falls back and settles.
    const k = clamp(s.dead * 2.2, 0, 1), drop = k * k;
    bodyX = -drop * 1.52; bodyY = drop * 0.17;
    set('legL', -0.9 * (1 - drop) - 0.08, 0, 0.16); set('legR', -0.6 * (1 - drop), 0, -0.2); set('shinL', 1.5 * (1 - drop) + 0.12); set('shinR', 1.1 * (1 - drop) + 0.3);
    set('armL', -1.1 * (1 - drop), 0, 0.35 + drop * 0.9); set('armR', -0.8 * (1 - drop), 0, -0.35 - drop * 0.75); set('foreL', -0.5); set('foreR', -0.3);
    set('head', -0.25, 0.5 * drop); lean = 0; hipY = -0.12 * (1 - drop); curl = 0.15; rate = 18;
  }

  // ---- secondary motion: hair, cloak and scarf lag behind ----
  const wind = s.wind ?? 1;
  const flow = run * 0.75 + sprint * 0.5 + (grounded ? 0 : 0.5);
  const flutter = Math.sin(t * 7 + rig.seed) * (0.035 + run * 0.09) + Math.sin(t * 2.3 + rig.seed) * 0.03 * wind;
  set('cape', flow * 0.55 + flutter * 0.6 + Math.max(0, -lean) * 0.3 - (s.sit ? 0.2 : 0), 0, -roll * 0.5);
  set('cape2', s.sit ? -1.0 : flow * 0.42 + flutter, 0, -roll);
  set('hairB', flow * 0.34 + flutter * 0.55, 0, clamp(turn * 0.02, -0.15, 0.15));
  set('hairF', -flow * 0.12 + flutter * 0.35, 0, clamp(turn * 0.012, -0.1, 0.1));

  // ---- ease toward the target ----
  const k = 1 - Math.exp(-rate * dt), soft = 1 - Math.exp(-9 * dt);
  for (const j of JOINTS) {
    const bone = B[j], q = p[j], a = j === 'cape' || j === 'cape2' || j === 'hairB' || j === 'hairF' ? soft : k;
    bone.rotation.x += (q[0] - bone.rotation.x) * a;
    bone.rotation.y += (q[1] - bone.rotation.y) * a;
    bone.rotation.z += (q[2] - bone.rotation.z) * a;
  }
  st.curl += (curl - st.curl) * k;
  B.fingL.rotation.z = -st.curl;
  B.fingR.rotation.z = st.curl;
  st.hipY += (hipY - st.hipY) * k;
  st.lean += (lean - st.lean) * k;
  st.roll += (roll - st.roll) * soft;
  B.hips.position.set(0, rig.restHip + st.hipY, hipZ);
  B.hips.rotation.set(st.lean, 0, st.roll);
  // A roll is one full turn and a fall is already timed, so neither is eased.
  if (s.roll >= 0) { st.bodyX = bodyX; st.bodyY = bodyY; }
  else if (st.bodyX > Math.PI) { st.bodyX = 0; st.bodyY = 0; }
  else { st.bodyX += (bodyX - st.bodyX) * (1 - Math.exp(-16 * dt)); st.bodyY += (bodyY - st.bodyY) * k; }
  // Rolling turns about the middle of the body, not the feet.
  const c = s.roll >= 0 ? 0.75 : 0;
  rig.body.rotation.x = st.bodyX;
  rig.body.position.set(0, st.bodyY + c * (1 - Math.cos(st.bodyX)), -c * Math.sin(st.bodyX));

  // ---- face: blinking and a moving mouth ----
  st.blink -= dt;
  if (st.blink < -0.13) st.blink = 1.8 + Math.random() * 3.2;
  const closed = s.dead >= 0.25 || s.hurt || s.eyesShut;
  B.lids.scale.y = closed || st.blink < 0 ? 1 : 0.001;
  B.mouth.scale.setScalar(s.talk || s.gesture ? 0.25 + Math.abs(Math.sin(t * 11) * Math.sin(t * 5.3)) : s.hurt || s.attack >= 0 ? 0.8 : 0.001);

  // Weapons are drawn while fighting and rest on the back otherwise.
  if (rig.hasWeapon) {
    const drawn = s.armed || s.attack >= 0 || s.windup || s.block;
    st.armed = drawn ? 2.5 : Math.max(0, st.armed - dt);
    const out = st.armed > 0;
    B.weapon.scale.setScalar(out || !rig.sheathed ? 1 : 0.001);
    B.sheath.scale.setScalar(out && !rig.keepSheath ? 0.001 : 1);
  }
}
