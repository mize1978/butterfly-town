// Phaser 4 で街と人物を描く。移動と衝突は Phaser の物理エンジンを使わず、共通の多角形判定（core/world.ts）で行う。
import Phaser from "phaser";
import { measuredRects, SPRITE_FILES, WALK_HEIGHT } from "../core/appearance";
import { NPC_ART_FILES, npcArt, npcHeight, RESIDENT_ART_FILES, RESIDENT_SCALE, residentArt, type ResidentArt } from "../core/resident-art";
import { LUKA, type FixedNpc } from "../game/fixed-npcs";
import { waterMotion, waterQuality } from "../game/water";
import { makeTownWater } from "./TownWater";
import { savedWaterChoice } from "../title/TitleWater";
import { WALK_RADIUS, type Point, type Poly, type Town } from "../core/world";
import type { Session, Tags } from "../game/session";
import { BENCH, isResidentSpot, PART_IDS, PARTS, partSpotId, partsInTown, residentSpotId, SHOP, type PartId, type Repair, type ResidentSpotId, type SpotId } from "../game/errand";
import type { PlacedResident } from "../game/residents";
import { VIEW_SIZE, type ViewSize } from "../core/camera";
import { PHONE_QUERY, phoneViewSize, RESIDENT_TAG_FLOOR, RESIDENT_TAG_GAP, residentTagY, tagBelowHud, tagStyle } from "../game/view-size";
import { effectFrame, FLOCK_TONES } from "../game/butterfly";
// 背景（街全体の絵）は軽くした WebP を読む（game/art.ts）。人物の絵は PNG のまま
import { ART_BASE, BG_EXT } from "../game/art";

const MARGIN_BLEND = 40; // 余白を絵の上に重ねてなじませる高さ（論理座標。裏道より上の茂みの中だけ）
const MARGIN_BAND = 40; // 絵の上の余白の色に使う、絵の上の端の帯の高さ（論理座標。木の茂みとカフェの屋根の上の端だけ）

// 住民の立ち絵は住民ごとに別（core/resident-art.ts）。足元を住民の位置に合わせて描く
const LABEL_GAP = 12; // 頭頂と名札の間（論理座標）
// 名札の下端の中央（論理座標）。スクーター修理は店の上に下がっている無地の木の看板に重ね、部品は印の少し上に出す
const SHOP_TAG = { x: 1500, y: 1000 } as const; // スクーターの上あたり（開始地点から見える高さ。看板の上だと画面の外になる）
const BENCH_TAG = { x: BENCH.pos.x, y: BENCH.pos.y - 150 }; // 作業台の名札（作業台の絵の少し上）
// スマホで情報欄に隠れるとき、スクーター修理の名札を下げてよい限度（名札の下端・店先の地面からの高さ）（#70）
const SHOP_TAG_FLOOR = 60;
const PART_TAG_GAP = 40;
// 体験見本の頭上の表示。街の拡大率に関係なく、画面上でこの大きさ（CSS px）に保つ
const NAME_PX = 12;
const GREET_PX = 12;
const GREET_MS = 2200; // 近づいた瞬間から、あいさつを出しておく時間（最後の 300ms で消えていく）
// 開発サーバーだけの確認用（本番のビルドでは import.meta.env.DEV が false になり、何もしない）。
// ?at=x,y …人物をその地点に立たせて始める／?feet …移動座標（sim.pos）に十字と足元の円（半径 WALK_RADIUS）を描く
const DEV_PARAMS = import.meta.env.DEV ? new URLSearchParams(window.location.search) : null;
const DEV_AT = DEV_PARAMS?.get("at")?.split(",").map(Number);
const DEV_FEET = DEV_PARAMS?.has("feet") ?? false;

type Tag = { box: Phaser.GameObjects.Container; label: Phaser.GameObjects.Text; plate: Phaser.GameObjects.Graphics };

type SceneData = { session: Session; encounter?: boolean; onReady: () => void; onError: (e: Error) => void };

class TownScene extends Phaser.Scene {
  private session!: Session;
  private hooks!: SceneData;
  private failed = false;
  private sprites = new Map<string, { img: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Ellipse }>();
  private ring!: Phaser.GameObjects.Graphics;
  private residents = new Map<ResidentSpotId, Phaser.GameObjects.Container>(); // 街の絵の上にいる住民（#31）
  private shownResidents: readonly PlacedResident[] | null = null; // 描いている住民の並び（Session が置き直したら描き直す）
  private npcs: Phaser.GameObjects.Container[] = []; // 固定NPC（#107）。決まった場所に立ったまま動かない
  private feet: Phaser.GameObjects.Graphics | null = null; // 開発用：移動座標の印（?feet）
  private tags = new Map<SpotId, Tag>(); // 名札（人物より手前の層に置き、主人公に隠れないようにする）
  private greet: Tag | null = null; // 体験見本：近づくと住民の名札の上に出す「あ、こんにちは！」（名前とは別に出す）
  private parts = new Map<PartId, Phaser.GameObjects.Container>(); // 部品の印。依頼を受けてから拾うまでの間だけ見せる
  private shownFor: Repair | null = null; // 部品の見せ方を合わせた時点の状態（変わったときだけ合わせ直す）
  private compact = false; // スマホ表示（名札を小さくし、拡大して描く）
  private zoom = 1; // 描く倍率。PC は 1。スマホは画面の細かさに合わせて上げ、文字や絵をぼやけさせない
  private overheadK = 0; // 体験見本：頭上の表示を整えたときの「画面上の px ÷ 論理座標」（変わったときだけ整え直す）
  private talkIcon: Phaser.GameObjects.Graphics | null = null; // 体験見本：近くにいるとき、住民の名前の横に出す「話せる」吹き出しアイコン
  private flock: Phaser.GameObjects.Graphics[] = []; // 介入で放つ蝶の群れ（#65・#109）。飛んでいる間だけ見せる
  private light!: Phaser.GameObjects.Graphics; // 介入の光（放つ光・届いたときの光の輪・光の粒の軌跡・#109）
  private wash!: Phaser.GameObjects.Graphics; // 介入の間、画面に差す薄い金色の光（#109）
  private wasNear = false;
  private greetUntil = 0;
  created = false;

  constructor() { super("town"); }
  init(data: SceneData) { this.hooks = data; this.session = data.session; }

  private files() { return [this.session.town.background, ...SPRITE_FILES, ...RESIDENT_ART_FILES, ...(this.session.npcs.length ? NPC_ART_FILES : [])]; }
  private fileName(name: string) { return `${name}.${name === this.session.town.background ? BG_EXT : "png"}`; }

  preload() {
    this.load.on("loaderror", (f: Phaser.Loader.File) => this.fail(`素材の読み込みに失敗：${this.fileName(f.key)}`));
    for (const name of this.files()) this.load.image(name, `${ART_BASE}${this.fileName(name)}`);
  }

  private fail(message: string) {
    if (this.failed) return;
    this.failed = true;
    this.hooks.onError(new Error(message));
  }

  create() {
    // 開発サーバーは存在しないファイルに index.html を返すため、loaderror にならず画像として読めないことがある
    const missing = this.files().filter((n) => !this.textures.exists(n));
    if (missing.length) this.fail(`素材の読み込みに失敗：${missing.map((n) => this.fileName(n)).join("、")}`);
    if (this.failed) return;
    const { town } = this.session;
    // 歩行シートの各コマを m0, m1, … として登録する
    for (const key of SPRITE_FILES) {
      const tex = this.textures.get(key);
      measuredRects(key).forEach((r, i) => tex.add(`m${i}`, 0, r[0], r[1], r[2], r[3]));
    }
    // 絵のない場所（通り・裏道・仮の建物）を先に描き、その上に背景の絵を置く（街全体の絵なら、仮の絵はすべて隠れる）
    drawPlaceholders(this, town);
    const bd = backdropOf(town);
    this.add.image(bd.x, bd.y, town.background).setOrigin(0, 0).setDisplaySize(bd.width, bd.height).setDepth(0);
    // 水路の水面だけを流れて見せる（#108）。動きを減らす設定・タイトルの「水の動き：オフ」では置かない（静止画のまま）。
    // 背景のすぐ上の層（人物・名札・手前の植え込みより奥）。体験見本でも同じ街なので置く
    if (waterMotion({ reduced: window.matchMedia("(prefers-reduced-motion: reduce)").matches, saved: savedWaterChoice() })) {
      makeTownWater(this, town, bd, waterQuality({ narrowOrTouch: window.matchMedia("(max-width: 640px), (pointer: coarse)").matches }))?.setDepth(0.02);
    }
    for (const key of ["settle", "player"]) {
      this.sprites.set(key, {
        shadow: this.add.ellipse(0, 0, 40, 14, 0x243e35, 0.27).setDepth(1).setVisible(false),
        img: this.add.image(0, 0, SPRITE_FILES[0]).setDepth(2).setVisible(false)
      });
    }
    for (const id of PART_IDS) this.parts.set(id, makePart(this, id));
    this.syncResidents();
    // 体験見本は住民1人だけ（その住民の頭上にあいさつを出す）
    const r = this.session.residents[0];
    if (this.hooks.encounter && r) {
      this.greet = makeTag(this, { x: r.pos.x, y: r.pos.y - WALK_HEIGHT - LABEL_GAP }, "あ、こんにちは！");
      this.talkIcon = this.add.graphics().setDepth(3.5).setVisible(false);
    }
    // 固定NPC（#107・本編の街だけ）：ルカはスクーター修理の店先に立つ（名札は店の名札。押すと店の会話）。ミント・ソラは名札を付ける
    if (this.session.npcs.length) {
      const all: FixedNpc[] = [LUKA, ...this.session.npcs];
      this.npcs = all.map((n) => makeFigure(this, n.pos, npcArt(n.art)));
      for (const n of this.session.npcs) this.tags.set(n.id, makeTag(this, { x: n.pos.x, y: n.pos.y - npcHeight(n.art) - RESIDENT_TAG_GAP }, n.name));
    }
    this.tags.set("shop", makeTag(this, SHOP_TAG, SHOP.name));
    this.tags.set("bench", makeTag(this, BENCH_TAG, BENCH.name));
    // 部品の名札は地面に置いた物の札なので、人物より奥の層に描く（そばに立つと主人公が札の手前に来る）
    for (const id of PART_IDS) {
      const { pos, name } = PARTS[id];
      this.tags.set(partSpotId(id), makeTag(this, { x: pos.x, y: pos.y - PART_TAG_GAP }, name));
      this.tags.get(partSpotId(id))!.box.setDepth(1.3);
    }
    this.showParts();
    this.applyLook();
    const src = this.textures.get(town.background).getSourceImage() as HTMLImageElement;
    // 手前に重ねる範囲（植栽・屋根の上の煙突など）は、範囲ごとに必要な大きさだけ切り抜く（絵全体の大きさで作ると、スマホで重い）
    town.foreground.forEach((poly, i) => {
      const f = makeForeground(src, town, poly);
      this.textures.addCanvas(`foreground-${i}`, f.canvas);
      this.add.image(f.x, f.y, `foreground-${i}`).setOrigin(0, 0).setDepth(3);
    });
    // 絵の上の余白：絵の上の端の色（木の茂み）を、ぼかして上へ続け、上ほど暗い茂みの陰にする。
    // そのまま折り返すと上下逆の家や木が見えるので、絵の上の端の帯を小さく縮めてから、2倍ずつなめらかに引き伸ばしてぼかす
    // （一度に大きく引き伸ばすと、ぼかしがモザイク状に見える）。絵との境目は、余白の下の端を絵の上に少し重ね、だんだん透明にしてなじませる
    const top = town.margin?.top ?? 0;
    if (top > 0) {
      const H = top + MARGIN_BLEND, W = Math.ceil(bd.width / 2), h = Math.ceil(H / 2); // 半分の細かさで十分（ぼかした絵なので）
      let m = document.createElement("canvas");
      m.width = Math.ceil(src.width / 32); m.height = 6;
      const smooth = (c: HTMLCanvasElement) => { const g = c.getContext("2d")!; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high"; return g; };
      smooth(m).drawImage(src, 0, 0, src.width, MARGIN_BAND * (src.height / bd.height), 0, 0, m.width, m.height);
      while (m.width < W || m.height < h) {
        const n = document.createElement("canvas");
        n.width = Math.min(W, m.width * 2); n.height = Math.min(h, m.height * 2);
        smooth(n).drawImage(m, 0, 0, n.width, n.height);
        m = n;
      }
      const g = m.getContext("2d")!;
      const shade = g.createLinearGradient(0, 0, 0, h);
      shade.addColorStop(0, "rgba(22, 36, 20, 0.9)"); shade.addColorStop(0.55, "rgba(30, 48, 26, 0.45)"); shade.addColorStop(top / H, "rgba(30, 48, 26, 0)");
      g.fillStyle = shade; g.fillRect(0, 0, W, h);
      const fade = g.createLinearGradient(0, 0, 0, h); // 下の端（絵に重ねる帯）をだんだん透明に
      fade.addColorStop(0, "rgba(0,0,0,1)"); fade.addColorStop(top / H, "rgba(0,0,0,1)"); fade.addColorStop(1, "rgba(0,0,0,0)"); // 絵の上の端までは不透明（境目に線が出ない）
      g.globalCompositeOperation = "destination-in"; g.fillStyle = fade; g.fillRect(0, 0, W, h);
      this.textures.addCanvas("margin-top", m);
      this.textures.get("margin-top").setFilter(Phaser.Textures.FilterMode.LINEAR);
      this.add.image(bd.x, bd.y - top, "margin-top").setOrigin(0, 0).setDisplaySize(bd.width, H).setDepth(0.05);
    }
    this.ring = this.add.graphics().setDepth(4);
    this.flock = FLOCK_TONES.map((tone) => makeButterfly(this, tone).setDepth(3.8).setVisible(false)); // 名札より手前・目標の輪より奥
    this.light = this.add.graphics().setDepth(3.75).setBlendMode(Phaser.BlendModes.ADD); // 光は足し合わせて明るくする
    this.wash = this.add.graphics().setDepth(3.45).setBlendMode(Phaser.BlendModes.ADD); // 人物・手前の植栽より上、名札より下
    if (DEV_AT?.length === 2 && DEV_AT.every(Number.isFinite)) this.session.sim.pos = { x: DEV_AT[0], y: DEV_AT[1] };
    if (DEV_FEET) this.feet = this.add.graphics().setDepth(5);
    // 映す範囲の制限（街の外を映さない・上の余白だけ映す）は session.view（core/camera.ts）で行う。
    // Phaser の setBounds も使うと、スマホの拡大表示で制限の掛け方がずれ、絵のいちばん上でタップした位置と映っている位置が食い違う
    this.cameras.main.removeBounds();
    this.created = true;
    this.hooks.onReady();
  }

  // 名札がいま描かれている範囲（論理座標）。住民・スクーター修理・部品を選ぶタップの当たり判定に使う（見えている名札だけ）
  tagBounds(): Tags {
    const out: Tags = {};
    this.tags.forEach((t, id) => {
      if (!t.box.visible) return;
      const b = t.label.getBounds();
      out[id] = { x: b.x, y: b.y, w: b.width, h: b.height };
    });
    // あいさつの吹き出しと「話せる」アイコンも住民の一部として押せる（名札とまとめた範囲）
    const extra: Phaser.Geom.Rectangle[] = [];
    if (this.greet?.box.visible) extra.push(this.greet.label.getBounds());
    if (this.talkIcon?.visible) extra.push(this.talkIconBounds());
    const rid = this.firstResident();
    for (const b of extra) {
      const r = rid && out[rid];
      if (!rid || !r) break;
      const x = Math.min(r.x, b.x), y = Math.min(r.y, b.y);
      out[rid] = { x, y, w: Math.max(r.x + r.w, b.x + b.width) - x, h: Math.max(r.y + r.h, b.y + b.height) - y };
    }
    return out;
  }

  private firstResident(): ResidentSpotId | null {
    const r = this.session.residents[0];
    return r ? residentSpotId(r.key) : null;
  }

  // 住民を Session の並びに合わせる（#31）。時間帯を進めて場所が変わったら、その場で置き直す（歩く演出はしない）。
  // いなくなった住民（家・場所不明）は絵と名札を消し、新しく来た住民は絵と名札を作る
  private syncResidents() {
    const list = this.session.residents;
    this.shownResidents = list;
    const keep = new Set(list.map((r) => residentSpotId(r.key)));
    this.residents.forEach((c, id) => {
      if (keep.has(id)) return;
      c.destroy();
      this.tags.get(id)?.box.destroy();
      this.tags.delete(id);
      this.residents.delete(id);
    });
    for (const r of list) {
      const id = residentSpotId(r.key), at = { x: r.pos.x, y: r.pos.y - WALK_HEIGHT - LABEL_GAP };
      const c = this.residents.get(id);
      if (c) {
        c.setPosition(r.pos.x, r.pos.y);
        this.tags.get(id)!.box.setPosition(at.x, at.y);
      } else {
        this.residents.set(id, makeResident(this, r.pos, r.key));
        const tag = makeTag(this, at, r.name);
        this.tags.set(id, tag);
        if (this.created) this.styleTag(id, tag);
      }
    }
  }

  // 部品は依頼を受けてから、拾うまでの間だけ置く（拾ったら消す）
  private showParts() {
    const r = this.session.repair, inTown = partsInTown(r);
    this.shownFor = r;
    for (const id of PART_IDS) {
      const on = inTown.includes(id);
      this.parts.get(id)!.setVisible(on);
      this.tags.get(partSpotId(id))!.box.setVisible(on);
    }
  }

  // スマホとPCで見た目を切り替える（倍率が変わったときも呼ぶ）。描き始める前に呼んでもよい
  setLook(compact: boolean, zoom: number) {
    this.compact = compact;
    this.zoom = zoom;
    if (this.created) this.applyLook();
  }

  // スマホ：小さめの文字を角丸の札に載せる（街の看板になじむ色）。PC：これまでの名札
  private applyLook() {
    this.overheadK = 0;
    const all: [SpotId | "greet", Tag][] = [...this.tags.entries(), ...(this.greet ? [["greet", this.greet] as [ "greet", Tag ]] : [])];
    all.forEach(([id, tag]) => this.styleTag(id, tag));
  }

  private styleTag(id: SpotId | "greet", tag: Tag) {
    const t = tag.label;
    t.setResolution(this.zoom);
    if (this.compact) {
      const st = tagStyle(true);
      t.setFontSize(st.font).setBackgroundColor("rgba(0,0,0,0)").setPadding(st.padX, st.padY, st.padX, st.padY);
      tag.plate.setVisible(true);
      this.drawPlate(tag, this.session.nearSpot === id);
    } else {
      const st = tagStyle(false);
      t.setFontSize(st.font).setPadding(st.padX, st.padY, st.padX, st.padY);
      tag.plate.clear().setVisible(false);
    }
  }

  private drawPlate(tag: Tag, near: boolean) {
    const t = tag.label, w = t.width, h = t.height, g = tag.plate;
    g.clear().fillStyle(near ? 0xf3d88f : 0xfbf7ec, near ? 0.95 : 0.82).fillRoundedRect(-w / 2, t.y - h, w, h, h / 2)
      .lineStyle(1.5, 0x254b43, 0.55).strokeRoundedRect(-w / 2, t.y - h, w, h, h / 2);
  }

  // 「話せる」アイコンの押せる範囲（論理座標）。絵は約18×14pxと小さいまま、指で押しやすいよう画面上で 44×44px を取る（絵の中心に合わせる）
  private talkIconBounds() {
    const k = this.overheadK || 1, i = this.talkIcon!, half = 22 / k;
    return new Phaser.Geom.Rectangle(i.x + 9 / k - half, i.y - 8 / k - half, half * 2, half * 2);
  }

  // 体験見本の頭上の表示。住民の名前だけを、札にせず小さな白文字＋控えめな影で出す（店・部品の札は出さない）。
  // あいさつは近づいた瞬間だけ短く出して消す。会話中（止めている間）は名前もあいさつも隠し、人物を見やすくする
  private overhead(now: number) {
    const s = this.session, cam = this.cameras.main;
    const k = cam.zoom * (this.scale.displaySize.width / this.scale.gameSize.width); // 画面上の px ÷ 論理座標
    const rid = this.firstResident(), name = rid && this.tags.get(rid), g = this.greet;
    if (!rid || !name || !g) return;
    if (k > 0 && Math.abs(k - this.overheadK) > 0.001) {
      this.overheadK = k;
      name.plate.clear().setVisible(false);
      name.label.setFontSize(NAME_PX / k).setColor("#fffaf0").setBackgroundColor("rgba(0,0,0,0)")
        .setPadding(8 / k, 6 / k, 8 / k, 6 / k) // 文字は小さくても、押せる範囲は少し広めに
        .setShadow(0, 1 / k, "#0b221d", 4 / k, false, true);
      g.label.setFontSize(GREET_PX / k).setColor("#254b43").setBackgroundColor("rgba(0,0,0,0)").setPadding(10 / k, 4 / k, 10 / k, 4 / k).setShadow(0, 0, "#000", 0);
      const w = g.label.width, h = g.label.height;
      g.plate.clear().setVisible(true).fillStyle(0xfffaf0, 0.92).fillRoundedRect(-w / 2, -h, w, h, h / 2);
      // 吹き出しアイコン（約 18×14 px）：白い角丸に小さなしっぽと3つの点。原点は左下
      const u = 1 / k, ic = this.talkIcon!;
      ic.clear().fillStyle(0xfffaf0, 0.95).fillRoundedRect(0, -14 * u, 18 * u, 12 * u, 5 * u)
        .fillTriangle(4 * u, -3 * u, 9 * u, -3 * u, 3 * u, 1 * u)
        .fillStyle(0x254b43, 1).fillCircle(5 * u, -8 * u, 1.3 * u).fillCircle(9 * u, -8 * u, 1.3 * u).fillCircle(13 * u, -8 * u, 1.3 * u);
    }
    this.tags.forEach((tag, id) => tag.box.setVisible(isResidentSpot(id) && !s.isPaused));
    const near = s.nearSpot === rid;
    if (near && !this.wasNear) this.greetUntil = now + GREET_MS;
    this.wasNear = near;
    const left = this.greetUntil - now;
    const show = near && !s.isPaused && left > 0;
    if (s.isPaused) this.greetUntil = 0; // 会話が始まったら消す（閉じた後に出し直さない）
    const nb = name.label.getBounds();
    // 近くにいる間は、名前の右に「話せる」アイコン（会話中は隠す）
    this.talkIcon!.setVisible(near && !s.isPaused).setPosition(nb.right - 4 / k, nb.bottom - 6 / k);
    g.box.setVisible(show).setAlpha(Math.min(1, left / 300)).setPosition(name.box.x, nb.y + 2 / k);
  }

  // スクーター修理の名札の位置（#70）。スマホ：街の絵に重ねた情報欄に隠れるなら、情報欄の下まで下げる。
  // 情報欄の下端（画面の px）を、いま映している範囲（Session.view）の街の座標に直して比べる。
  // PC：情報欄は重ならないので看板の位置（SHOP_TAG.y）。スマホから PC へ幅を広げたときも、ここで看板の位置に戻す
  // 住民の名札も同じように、情報欄に隠れるなら下げる（390px で住民c の名札が「時間帯を進める」に隠れた）
  private placeShopTag() {
    const tag = this.tags.get("shop")!, s = this.session, r = this.game.canvas.getBoundingClientRect();
    const hud = this.compact && r.height > 0 && s.hudBottom > 0 ? s.view.y + ((s.hudBottom - r.top) * s.view.h) / r.height : -Infinity;
    tag.box.setY(tagBelowHud(SHOP_TAG.y, tag.label.height, hud, SHOP.pos.y - SHOP_TAG_FLOOR));
    if (this.hooks.encounter) return; // 体験見本の住民の名札は overhead が置く
    for (const res of s.residents) {
      const t = this.tags.get(residentSpotId(res.key));
      if (t) t.box.setY(residentTagY(res.pos, t.label.height, hud));
    }
    for (const n of s.npcs) {
      const t = this.tags.get(n.id);
      if (t) t.box.setY(tagBelowHud(n.pos.y - npcHeight(n.art) - RESIDENT_TAG_GAP, t.label.height, hud, n.pos.y - Math.min(RESIDENT_TAG_FLOOR, npcHeight(n.art) / 2)));
    }
  }

  update(_time: number, delta: number) {
    if (!this.created) return;
    const s = this.session, sim = s.sim;
    s.tick(delta / 1000);
    const cam = this.cameras.main;
    if (this.zoom === 1) cam.setScroll(s.view.x, s.view.y);
    else { cam.setZoom(this.zoom); cam.centerOn(s.view.x + s.view.w / 2, s.view.y + s.view.h / 2); }
    this.sprites.forEach((o) => { o.img.setVisible(false); o.shadow.setVisible(false); });
    s.actors().forEach((a, i) => {
      const o = this.sprites.get(a.key)!, p = a.pose;
      o.img.setTexture(p.texture, `m${p.frame}`);
      // 反転は flipX ではなく負の倍率で行う（flipX はコマの中央を軸に反転するため、体の中心に合わせた点がずれる）
      const k = p.height / o.img.frame.height;
      o.img.setOrigin(p.originX, p.originY).setScale(p.flip ? -k : k, k).setPosition(p.x, p.y).setAlpha(a.alpha).setDepth(2 + i / 10).setVisible(true);
      if (a.shadow) o.shadow.setPosition(a.shadow.x, a.shadow.y - 3).setSize(a.shadow.rx * 2, a.shadow.ry * 2).setVisible(true);
    });
    // 住民は足元の y で前後を決める（人物より奥なら人物の後ろに描く）。話せる距離では名札を強調する
    if (this.shownResidents !== s.residents) this.syncResidents();
    this.residents.forEach((c) => c.setDepth(c.y < sim.pos.y ? 1.5 : 2.9));
    this.npcs.forEach((c) => c.setDepth(c.y < sim.pos.y ? 1.5 : 2.9));
    if (this.shownFor !== s.repair) this.showParts();
    if (this.hooks.encounter) this.overhead(_time);
    this.placeShopTag();
    if (!this.hooks.encounter) this.tags.forEach((tag, id) => {
      const near = s.nearSpot === id;
      if (this.compact) this.drawPlate(tag, near);
      else tag.label.setBackgroundColor(near ? "#f3d88f" : "#fbf7ec");
    });
    // 介入の蝶：羽の開きは横方向の倍率で表す（真上から見た羽ばたき）。向きは進む向きに合わせる。
    // 群れ・光・画面の色（#109）は butterfly.ts の effectFrame が決め、ここは描くだけ
    const f = s.butterfly;
    this.light.clear(); this.wash.clear();
    const fr = f ? effectFrame(f) : null;
    this.flock.forEach((g, i) => {
      const b = fr?.flock[i];
      if (!b || b.alpha <= 0) { g.setVisible(false); return; }
      const k = b.scale * BIRD_SIZE; g.setVisible(true).setPosition(b.x, b.y).setRotation(b.angle + Math.PI / 2).setScale((0.2 + 0.8 * b.flap) * k, k).setAlpha(b.alpha);
    });
    if (fr) {
      for (const gl of fr.glows) {
        if (gl.ring) this.light.lineStyle(6, 0xffe08a, gl.alpha).strokeCircle(gl.x, gl.y, gl.r).lineStyle(14, 0xffc861, gl.alpha * 0.25).strokeCircle(gl.x, gl.y, gl.r);
        else for (const k of [1, 0.7, 0.45]) this.light.fillStyle(0xffd27a, gl.alpha * 0.22).fillCircle(gl.x, gl.y, gl.r * k); // 重ねて、中ほどほど明るい柔らかい光
      }
      for (const p of fr.sparks) this.light.fillStyle(0xfff1b8, p.alpha).fillCircle(p.x, p.y, p.r);
      if (fr.tint > 0) this.wash.fillStyle(0xffc96b, fr.tint).fillRect(s.view.x - 50, s.view.y - 50, s.view.w + 100, s.view.h + 100);
    }
    this.ring.clear();
    if (sim.target) this.ring.lineStyle(3, sim.blocked ? 0xeab86b : 0xfff9d2, 1).strokeCircle(sim.target.x, sim.target.y, 13);
    if (this.feet) {
      const { x, y } = sim.pos;
      this.feet.clear().lineStyle(1.5, 0xff00ff, 1).strokeCircle(x, y, WALK_RADIUS).lineBetween(x - 20, y, x + 20, y).lineBetween(x, y - 20, x, y + 20);
    }
  }
}

// 住民。立ち絵1枚と足元の影。前後関係は足元の y で主人公と比べて決める（update）
// 住民ごとの立ち絵（resident-art.ts）。3人とも同じ倍率で描く
function makeResident(scene: Phaser.Scene, pos: Point, key: string): Phaser.GameObjects.Container {
  return makeFigure(scene, pos, residentArt(key));
}
// 立ち絵（住民・固定NPC）：足元を pos に合わせ、住民と同じ倍率で描く
function makeFigure(scene: Phaser.Scene, pos: Point, a: ResidentArt): Phaser.GameObjects.Container {
  const shadow = scene.add.ellipse(0, -3, 40, 14, 0x243e35, 0.27);
  const img = scene.add.image(0, 0, a.file);
  img.setOrigin(a.footX / img.width, a.footY / img.height).setScale(RESIDENT_SCALE);
  return scene.add.container(pos.x, pos.y, [shadow, img]).setDepth(1.5);
}

// 部品の印。本番の絵ができるまでの仮で、地面に置いた真鍮色の歯車と、ゆっくり明滅する輪を描く（人物より奥の層）。
// 4つとも同じ印で、名札（後輪・駆動ベルトなど）で見分ける
function makePart(scene: Phaser.Scene, id: PartId): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  const teeth: Phaser.Math.Vector2[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8, r = i % 2 ? 15 : 21;
    teeth.push(new Phaser.Math.Vector2(Math.cos(a) * r, Math.sin(a) * r * 0.6 - 10));
  }
  g.fillStyle(0x243e35, 0.27).fillEllipse(0, 0, 50, 16)
    .fillStyle(0xc0903a, 1).fillPoints(teeth, true).lineStyle(2, 0x5a3d16, 0.95).strokePoints(teeth, true)
    .fillStyle(0x5a3d16, 1).fillEllipse(0, -10, 12, 7);
  const glow = scene.add.graphics().lineStyle(2, 0xfff3c4, 1).strokeEllipse(0, -6, 66, 34);
  scene.tweens.add({ targets: glow, alpha: { from: 0.9, to: 0.15 }, duration: 900, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
  const { pos } = PARTS[id];
  return scene.add.container(pos.x, pos.y, [glow, g]).setDepth(1.2);
}

// 介入で放つ蝶（#65）。本番の絵ができるまでの仮で、上向き（頭が -y）の羽を開いた姿を描く。
// 羽は街の暖色になじむ山吹色、縁と体は部品の印と同じ焦げ茶。羽ばたきと向きは update で倍率・回転として与える
const BIRD_SIZE = 1.6; // 介入の蝶を描く大きさ（#109：1375×825 の画面でも群れが見えるように、#65 の1匹の 1.6 倍）

// tone：羽の色の濃さ（0 明るい金色〜1 濃い橙・群れの1匹ずつを変える・#109）
function makeButterfly(scene: Phaser.Scene, tone = 0): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  const mix = (a: number, b: number) => Math.round(a + (b - a) * tone);
  const wing = (mix(0xf6, 0xf0) << 16) | (mix(0xcf, 0xa0) << 8) | mix(0x5c, 0x48); // 明るい金色〜明るい橙（石畳の上で茶色に沈まない）
  for (const s of [-1, 1]) {
    g.fillStyle(wing, 1).fillEllipse(s * 10, -5, 18, 15).fillEllipse(s * 7, 7, 12, 11) // 上の羽・下の羽
      .fillStyle(0xfff3c4, 0.9).fillEllipse(s * 11, -6, 7, 6) // 上の羽の明るい斑
      .lineStyle(1.5, 0x8a5a20, 0.75).strokeEllipse(s * 10, -5, 18, 15).strokeEllipse(s * 7, 7, 12, 11)
      .lineStyle(1, 0x3b2a14, 0.9).lineBetween(s * 1, -9, s * 4, -15); // 触角
  }
  return g.fillStyle(0x3b2a14, 1).fillEllipse(0, 0, 4, 18); // 体
}

// 名札。人物・手前の植栽より上の層（深さ 3.5）に描くので、主人公が手前に来ても隠れない（目標の輪は 4 で、さらに上）。
// at は名札の下端の中央
function makeTag(scene: Phaser.Scene, at: { x: number; y: number }, name: string): Tag {
  const label = scene.add.text(0, 0, name, {
    fontFamily: '"Noto Sans JP", "Hiragino Sans", sans-serif', fontSize: `${tagStyle(false).font}px`, color: "#254b43", backgroundColor: "#fbf7ec",
    padding: { x: tagStyle(false).padX, y: tagStyle(false).padY }
  }).setOrigin(0.5, 1);
  const plate = scene.add.graphics().setVisible(false); // スマホの角丸の名札（文字の後ろ）
  return { box: scene.add.container(at.x, at.y, [plate, label]).setDepth(3.5), label, plate };
}

// 背景から手前の植栽・煙突などを1つの多角形の範囲だけ切り抜いた透過画像。人物の上に重ねて「その奥にいる」ように見せる。
// 大きさは多角形を囲む四角だけ（絵全体の大きさで作ると、スマホで重い）。x, y はその四角の左上（街の座標）
function makeForeground(bg: HTMLImageElement, town: Town, poly: Poly) {
  const bd = backdropOf(town), xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
  const x = Math.floor(Math.min(...xs)), y = Math.floor(Math.min(...ys));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(Math.max(...xs)) - x); c.height = Math.max(1, Math.ceil(Math.max(...ys)) - y);
  const g = c.getContext("2d")!;
  g.beginPath();
  poly.forEach(([px, py], i) => (i ? g.lineTo(px - x, py - y) : g.moveTo(px - x, py - y)));
  g.closePath();
  g.clip();
  // 絵の画素と街の座標の比（WebP と PNG で同じ大きさだが、念のため絵の実寸から求める）
  const kx = bg.width / bd.width, ky = bg.height / bd.height;
  g.drawImage(bg, (x - bd.x) * kx, (y - bd.y) * ky, c.width * kx, c.height * ky, 0, 0, c.width, c.height);
  return { canvas: c, x, y };
}

const backdropOf = (t: Town) => t.backdrop ?? { x: 0, y: 0, width: t.size.width, height: t.size.height };

// 絵がまだ無い場所の仮の絵。地面の外は屋根と植え込みの色で塗り、歩ける通り（paths）を石畳の色で描く。
// 仮の建物は名前の札つきの箱、祭りの通りには提灯の列、場所の名前は地面に書く（どれも「仮の絵」と分かる見た目にとどめる）
function drawPlaceholders(scene: Phaser.Scene, town: Town) {
  const { width: W, height: H } = town.size;
  const g = scene.add.graphics().setDepth(-1);
  g.fillStyle(0x8d9f78, 1).fillRect(0, 0, W, H); // 植え込み・庭の色
  for (const p of town.paths ?? []) {
    const pts = p.map(([x, y]) => new Phaser.Math.Vector2(x, y));
    g.fillStyle(0xe6d3ad, 1).fillPoints(pts, true).lineStyle(4, 0xb79e74, 1).strokePoints(pts, true);
  }
  // 石畳の目地（細い線を格子に引く。通りの範囲だけに見えるよう、通りの上に薄く重ねる）
  const grid = scene.add.graphics().setDepth(-0.9);
  for (const p of town.paths ?? []) {
    const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    grid.lineStyle(1, 0xc9b38a, 0.6);
    for (let x = Math.ceil(x0 / 40) * 40; x < x1; x += 40) grid.lineBetween(x, y0 + 4, x, y1 - 4);
    for (let y = Math.ceil(y0 / 40) * 40; y < y1; y += 40) grid.lineBetween(x0 + 4, y, x1 - 4, y);
  }
  const mask = scene.make.graphics({}, false);
  for (const p of town.paths ?? []) mask.fillStyle(0xffffff).fillPoints(p.map(([x, y]) => new Phaser.Math.Vector2(x, y)), true);
  grid.setMask(mask.createGeometryMask());

  const text = (x: number, y: number, s: string, size: number, color: string) =>
    scene.add.text(x, y, s, { fontFamily: '"Noto Sans JP", "Hiragino Sans", sans-serif', fontSize: `${size}px`, color }).setOrigin(0.5, 0.5);
  for (const s of town.scenery ?? []) {
    if (s.kind === "building") {
      const [x, y, w, h] = s.rect, roof = Math.min(70, h * 0.35);
      const b = scene.add.graphics().setDepth(-0.8);
      b.fillStyle(0xf1e6cf, 1).fillRect(x, y, w, h).lineStyle(3, 0x8a6f4a, 1).strokeRect(x, y, w, h)
        .fillStyle(0xc4683f, 1).fillRect(x, y, w, roof); // 屋根（瓦の色）
      text(x + w / 2, y + roof + (h - roof) / 2, s.name, 24, "#5b4630").setDepth(-0.7);
    } else if (s.kind === "slope") {
      // 坂道：通りより少し濃い石の色に、上り坂の向きへ「く」の字の矢印を並べる
      const [x, y, w, h] = s.rect, v = s.up === "n" || s.up === "s";
      const g = scene.add.graphics().setDepth(-0.85);
      g.fillStyle(0xd4bb8e, 1).fillRect(x, y, w, h).lineStyle(4, 0xb79e74, 1); // 両側の縁石（坂の向きに沿って引く）
      if (v) g.lineBetween(x + 4, y, x + 4, y + h).lineBetween(x + w - 4, y, x + w - 4, y + h);
      else g.lineBetween(x, y + 4, x + w, y + 4).lineBetween(x, y + h - 4, x + w, y + h - 4);
      const sign = s.up === "n" || s.up === "w" ? -1 : 1, len = v ? h : w, a = 18;
      g.lineStyle(5, 0x9c8358, 0.8);
      for (let d = 50; d < len - 30; d += 70) {
        const c = v ? { x: x + w / 2, y: sign < 0 ? y + h - d : y + d } : { x: sign < 0 ? x + w - d : x + d, y: y + h / 2 };
        // 矢印の先（c）が上り坂の向き。両端は先から反対向きへ a 下がった所
        if (v) g.lineBetween(c.x - a * 1.6, c.y - sign * a, c.x, c.y).lineBetween(c.x, c.y, c.x + a * 1.6, c.y - sign * a);
        else g.lineBetween(c.x - sign * a, c.y - a * 1.6, c.x, c.y).lineBetween(c.x, c.y, c.x - sign * a, c.y + a * 1.6);
      }
      text(x + w / 2, y + h / 2, s.name, 20, "#6b5535").setDepth(-0.7).setRotation(v ? -Math.PI / 2 : 0);
    } else if (s.kind === "lanterns") {
      const [ax, ay] = s.from, [bx, by] = s.to, len = Math.hypot(bx - ax, by - ay), n = Math.max(2, Math.floor(len / 70));
      const l = scene.add.graphics().setDepth(-0.6);
      l.lineStyle(2, 0x6b4a2a, 0.9).lineBetween(ax, ay, bx, by);
      const colors = [0xe0533c, 0xf2b33d, 0xf7efe0];
      for (let i = 0; i <= n; i++) {
        const x = ax + ((bx - ax) * i) / n, y = ay + ((by - ay) * i) / n;
        l.fillStyle(colors[i % 3], 1).fillEllipse(x, y + 6, 16, 20).lineStyle(1, 0x6b4a2a, 0.8).strokeEllipse(x, y + 6, 16, 20);
      }
    } else if (s.onArt) {
      // 絵の上の案内札（絵と地図が違う所）。人物・植栽より手前、名札より奥
      text(s.at[0], s.at[1], s.name, 22, "#5b4630").setBackgroundColor("rgba(251,247,236,0.92)").setPadding(10, 5, 10, 5).setDepth(3.2);
    } else {
      text(s.at[0], s.at[1], s.name, 20, "#7a6545").setAlpha(0.9).setDepth(-0.7);
    }
  }
}

// 歩く操作（本編・体験見本で共通）：短く押して離す（タップ・クリック）と、その場所まで歩いて止まる。
// 押し続けている間は、毎フレーム「いま指の下にある地点」を目標にし直す（カメラが動いても指の方向へ歩き続ける）。離すと減速して止まる。
// 途中で別の場所を押せば、行き先が変わる。取り消し・フォーカス喪失では止まる。
// 住民・スクーター修理・部品（絵と名札）を押したときは、歩く入力にせず「選ぶ・開く」だけにする（PC・スマホ共通）
const TAP_MS = 250; // これより短く押して離したらタップ
const TAP_MOVE = 12; // 押してから離すまでにこれより動かなければタップ（px）

function bindPointer(el: HTMLCanvasElement, s: Session, tagBounds: () => Tags): () => void {
  let id: number | null = null;
  let start = { t: 0, x: 0, y: 0 }, last = { x: 0, y: 0 }, raf = 0;
  const toWorld = (p: { clientX: number; clientY: number }): Point => {
    const r = el.getBoundingClientRect(), v = s.view;
    return { x: v.x + ((p.clientX - r.left) / r.width) * v.w, y: v.y + ((p.clientY - r.top) / r.height) * v.h };
  };
  // 押し続けている間、指の下の地点を毎フレーム目標にし直す
  const follow = () => {
    if (id === null) return;
    s.press(toWorld({ clientX: last.x, clientY: last.y }));
    raf = requestAnimationFrame(follow);
  };
  const down = (e: PointerEvent) => {
    if (id !== null || e.button !== 0) return;
    e.preventDefault();
    // 住民・スクーター修理・部品を押したら、近ければ開き、遠ければ選ぶだけ。歩き出さない
    if (s.tapSpot(toWorld(e), tagBounds())) return;
    id = e.pointerId;
    try { el.setPointerCapture(e.pointerId); } catch { /* 合成イベントではキャプチャできない場合がある */ }
    s.press(toWorld(e));
    start = { t: performance.now(), x: e.clientX, y: e.clientY };
    last = { x: e.clientX, y: e.clientY };
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(follow);
  };
  const move = (e: PointerEvent) => {
    if (id !== e.pointerId) return;
    last = { x: e.clientX, y: e.clientY };
  };
  const up = (e: PointerEvent) => {
    if (id !== e.pointerId) return;
    id = null;
    cancelAnimationFrame(raf);
    const tap = e.type === "pointerup"
      && performance.now() - start.t < TAP_MS && Math.hypot(e.clientX - start.x, e.clientY - start.y) < TAP_MOVE;
    if (tap) s.goTo(toWorld(e)); // タップ：離しても、その場所まで歩く
    else s.release();
  };
  const cancelAll = () => { id = null; cancelAnimationFrame(raf); s.release(); };
  const onVis = () => { if (document.hidden) cancelAll(); };
  el.addEventListener("pointerdown", down);
  el.addEventListener("pointermove", move);
  for (const t of ["pointerup", "pointercancel", "lostpointercapture"] as const) el.addEventListener(t, up);
  window.addEventListener("blur", cancelAll);
  document.addEventListener("visibilitychange", onVis);
  return () => {
    cancelAnimationFrame(raf);
    el.removeEventListener("pointerdown", down);
    el.removeEventListener("pointermove", move);
    for (const t of ["pointerup", "pointercancel", "lostpointercapture"] as const) el.removeEventListener(t, up);
    window.removeEventListener("blur", cancelAll);
    document.removeEventListener("visibilitychange", onVis);
  };
}

// 枠の大きさから、映す大きさ（街の座標）と描く倍率を決める。PC は 1375×825（camera.ts）・倍率1のまま。
// スマホは枠と同じ形で映し、画面の点の細かさ（最大2倍）まで拡大して描く（キャンバスが粗く、小さい文字がぼやけるのを防ぐ）
function layoutFor(host: HTMLElement, s: Session): { view: ViewSize; zoom: number; phone: boolean } {
  if (!window.matchMedia(PHONE_QUERY).matches) return { view: VIEW_SIZE, zoom: 1, phone: false };
  const r = host.getBoundingClientRect(), view = phoneViewSize(r.width, r.height, s.town);
  const zoom = Math.max(1, (r.width / view.w) * Math.min(window.devicePixelRatio || 1, 2));
  return { view, zoom, phone: true };
}

// React から生成・破棄する窓口。mount は最初のフレームを描き終えたら解決し、destroy は破棄の完了で解決する
export class PhaserTown {
  constructor(private encounter = false) {}
  private game: Phaser.Game | null = null;
  private unbind: (() => void) | null = null;
  private observer: ResizeObserver | null = null;
  private dead = false;
  private destroyed: Promise<void> | null = null;

  mount(parent: HTMLElement, session: Session): Promise<void> {
    return new Promise((ready, reject) => {
      const scene = new TownScene();
      let layout = layoutFor(parent, session);
      session.setViewSize(layout.view);
      scene.setLook(layout.phone, layout.zoom);
      const game = new Phaser.Game({
        type: Phaser.AUTO, parent, width: Math.round(session.view.w * layout.zoom), height: Math.round(session.view.h * layout.zoom), backgroundColor: "#ece8dc",
        // 中央寄せは外側の CSS（.world-host の flex）で行う。Phaser の autoCenter も使うと余白が二重につき、左にずれる
        scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.NO_CENTER },
        banner: false, audio: { noAudio: true }, scene: []
      });
      this.game = game;
      let first = false;
      game.events.once(Phaser.Core.Events.READY, () => {
        if (this.dead) return; // 起動中に破棄された
        game.canvas.classList.add("world-canvas");
        game.scene.add("town", scene, true, {
          session,
          encounter: this.encounter,
          onReady: () => {
            if (this.dead) return;
            this.unbind = bindPointer(game.canvas, session, () => scene.tagBounds());
            // 画面の回転・大きさの変更に合わせて、映す大きさと描く大きさを揃え直す（人物の位置と街の状態はそのまま）
            this.observer = new ResizeObserver(() => {
              const next = layoutFor(parent, session);
              if (next.view.w === layout.view.w && next.view.h === layout.view.h && next.zoom === layout.zoom && next.phone === layout.phone) return;
              layout = next;
              const w = Math.round(next.view.w * next.zoom), h = Math.round(next.view.h * next.zoom);
              session.setViewSize(next.view);
              scene.setLook(next.phone, next.zoom);
              game.scale.setGameSize(w, h);
              const cam = scene.cameras.main.setSize(w, h);
              if (next.zoom === 1) cam.setZoom(1);
            });
            this.observer.observe(parent);
          },
          onError: (e: Error) => reject(e)
        } satisfies SceneData);
      });
      game.events.on(Phaser.Core.Events.POST_RENDER, () => {
        if (!first && !this.dead && scene.created) { first = true; ready(); }
      });
    });
  }

  destroy(): Promise<void> {
    if (this.destroyed) return this.destroyed;
    this.dead = true;
    this.unbind?.();
    this.observer?.disconnect();
    const game = this.game;
    this.destroyed = new Promise((done) => {
      if (!game) { done(); return; }
      game.events.once(Phaser.Core.Events.DESTROY, () => done());
      game.destroy(true); // 次のフレームで破棄され、DESTROY が発火する
    });
    return this.destroyed;
  }
}
