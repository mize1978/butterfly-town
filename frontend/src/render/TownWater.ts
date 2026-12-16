// 街の水路の水面だけを動かす（#108）。街の絵（背景）の水路のまわりの四角（WATER_BOUNDS）に Phaser の Shader を1枚重ね、
// 水面の範囲（WATER_POLY を塗った画像）の中だけ、背景の同じ場所を少し揺らして描き直す。範囲の外は描かないので、橋・石畳・花は動かない。
// やり方はタイトルの川（title/RiverWater.ts）と同じ：下流へ進む揺れ・流れの濃淡・光の筋・まれな瞬き。どれも控えめに、絵の柄を崩さない
import Phaser from "phaser";
import type { Town } from "../core/world";
import { EDGE_FEATHER, FLOW_DIR, WATER_BOUNDS, WATER_LOOK, WATER_POLY, type WaterQuality } from "../game/water";

const MASK = "town-water-mask";
const REGION = "town-water-region";
const PERIOD = 300; // 時間を 300 秒ごとに巻き戻す（スマホの GPU の精度でも模様が崩れないように）

const FRAG = `
#pragma phaserTemplate(shaderName)
#pragma phaserTemplate(extensions)
#pragma phaserTemplate(features)
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 outTexCoord;
uniform sampler2D uArt;
uniform sampler2D uMask;
uniform vec4 uArtUv;   // 背景の画像の上の、この四角の左上（xy）と右下（zw）の位置
uniform vec4 uMaskUv;  // 水面の範囲の画像の左上・右下
uniform vec2 uSize;    // この四角の大きさ（街の px）
uniform vec2 uFlow;    // 流れの向き（街の絵の上。長さ1）
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
uniform float uTime, uRipple, uGlint, uSpeed, uSwell, uFlowGlint;
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() {
  vec2 f = (outTexCoord - uArtUv.xy) / (uArtUv.zw - uArtUv.xy); // 四角の中の位置（0〜1・左上が 0,0）
  float m = texture2D(uMask, mix(uMaskUv.xy, uMaskUv.zw, f)).a;
  if (m < 0.01) discard;
  vec2 px = f * uSize, across = vec2(-uFlow.y, uFlow.x);
  float along = dot(px, uFlow), side = dot(px, across), t = uTime;
  float inner = smoothstep(0.35, 1.0, m); // 縁ほど弱く（岸の色を引き込まない）
  float drift = along - t * uSpeed;       // 下流へ進む座標
  vec2 wobble = (uFlow * sin(drift * 0.05 + sin(side * 0.035 + t * 0.4) * 1.6)
               + across * sin(drift * 0.031 + side * 0.06) * 0.8) * uRipple * inner;
  vec3 col = texture2D(uArt, mix(uArtUv.xy, uArtUv.zw, (px + wobble) / uSize)).rgb;
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  float swell = sin(drift * 0.018 + sin(side * 0.02) * 1.5) * 0.5 + 0.5;
  col *= 1.0 + (swell - 0.5) * 2.0 * uSwell * inner; // 流れの濃淡（下流へ進む明暗のうねり）
  float band = sin(side * 0.11 + sin(drift * 0.012) * 2.2) * (0.6 + 0.4 * sin(drift * 0.022 + side * 0.013));
  float streak = pow(max(band, 0.0), 6.0) * 0.28;
  vec2 cell = floor(px / vec2(14.0, 9.0));
  float r = hash(cell);
  float twinkle = step(0.975, r) * pow(max(sin(t * (0.9 + r * 1.2) + r * 40.0), 0.0), 24.0) * 0.3;
  // 下流へ流れていく光のさざ波：流れの向きに細長い明るい斑が、水と同じ速さで進む（どちらへ流れているかが見て分かる）
  float ripples = noise(vec2((along - t * uSpeed * 1.15) * 0.045, side * 0.16)) * 0.6 + noise(vec2((along - t * uSpeed * 1.4) * 0.09, side * 0.3 + 7.0)) * 0.4;
  float flowGlint = smoothstep(0.62, 0.86, ripples) * uFlowGlint;
  col += vec3(1.0, 0.97, 0.88) * (streak * (0.5 + lum) + twinkle * smoothstep(0.35, 0.6, lum) + flowGlint * (0.35 + lum)) * uGlint * inner;
  gl_FragColor = vec4(col * m, m);
}`;

// 水面の範囲を白で塗った画像（縁を少しぼかす）。大きさは四角 × maskScale
function maskCanvas(scale: number): HTMLCanvasElement {
  const b = WATER_BOUNDS, c = document.createElement("canvas");
  c.width = Math.round(b.w * scale); c.height = Math.round(b.h * scale);
  const g = c.getContext("2d")!;
  g.filter = `blur(${EDGE_FEATHER * scale}px)`;
  g.fillStyle = "#fff";
  g.beginPath();
  WATER_POLY.forEach(([x, y], i) => (i ? g.lineTo((x - b.x) * scale, (y - b.y) * scale) : g.moveTo((x - b.x) * scale, (y - b.y) * scale)));
  g.closePath();
  g.fill();
  return c;
}

// 水面を重ねる。WebGL でない（Canvas の描画）ときは何もしない（静止画のまま）。背景の絵の key と、絵を置いた範囲（backdrop）を受け取る
export function makeTownWater(scene: Phaser.Scene, town: Town, backdrop: { x: number; y: number; width: number; height: number }, quality: WaterQuality): Phaser.GameObjects.Shader | null {
  if (scene.sys.renderer.type !== Phaser.WEBGL) return null;
  const look = WATER_LOOK[quality], b = WATER_BOUNDS;
  const art = scene.textures.get(town.background), src = art.getSourceImage() as HTMLImageElement;
  const sx = src.width / backdrop.width, sy = src.height / backdrop.height;
  if (!art.has(REGION)) art.add(REGION, 0, (b.x - backdrop.x) * sx, (b.y - backdrop.y) * sy, b.w * sx, b.h * sy);
  if (scene.textures.exists(MASK)) scene.textures.remove(MASK);
  scene.textures.addCanvas(MASK, maskCanvas(look.maskScale));
  const region = art.get(REGION), mask = scene.textures.get(MASK).get();
  const start = performance.now();
  const shader = scene.add.shader({
    name: "town-water",
    fragmentSource: FRAG,
    setupUniforms: (set: (name: string, value: unknown) => void) => {
      set("uArt", 0); set("uMask", 1);
      set("uArtUv", [region.u0, region.v0, region.u1, region.v1]);
      set("uMaskUv", [mask.u0, mask.v0, mask.u1, mask.v1]);
      set("uSize", [b.w, b.h]); set("uFlow", [FLOW_DIR.x, FLOW_DIR.y]);
      set("uRipple", look.ripple); set("uGlint", look.glint); set("uSpeed", look.speed); set("uSwell", look.swell); set("uFlowGlint", look.flowGlint);
      set("uTime", ((performance.now() - start) / 1000) % PERIOD);
    }
  }, b.x, b.y, b.w, b.h, [town.background, MASK]);
  shader.setOrigin(0, 0).setTextureCoordinatesFromFrame(REGION, town.background);
  return shader;
}
