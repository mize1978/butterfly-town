// @vitest-environment jsdom
// 地図に、住民の居場所を名前付きで出す。地図の外（家など）にいる住民は「Ren：家」。時間帯が進んだら最新の場所に変わる
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mapPoint } from "../game/landmarks";
import { placeResidents, residentMarks } from "../game/residents";
import { TOWN } from "../test/town";
import { TownMap } from "./TownMap";

const at = (a: string, b: string, c: string) => placeResidents(TOWN, [{ key: "a", locationKey: a }, { key: "b", locationKey: b }, { key: "c", locationKey: c }]);
let host: HTMLDivElement, root: Root;
const show = (p: ReturnType<typeof at>) => act(async () => { root.render(createElement(TownMap, { town: TOWN, here: TOWN.spawn, residents: p, onClose: () => {} })); });
const marks = () => [...host.querySelectorAll(".map-mark.resident")].map((e) => e.textContent);

beforeEach(() => { Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true }); host = document.body.appendChild(document.createElement("div")); root = createRoot(host); });
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });

describe("地図の住民", () => {
  it("街にいる住民は名前付きの印、家にいる住民は「Tetsu：家」と書く", async () => {
    await show(at("plaza", "home_b", "shop"));
    expect(marks()).toEqual(["Ren", "Yuki"]);
    const ren = host.querySelector<HTMLElement>(".map-mark.resident")!, p = mapPoint(TOWN, TOWN.places.plaza.stands[0]);
    expect(parseFloat(ren.style.left)).toBeCloseTo(p.left, 3);
    expect(parseFloat(ren.style.top)).toBeCloseTo(p.top, 3);
    expect(host.querySelector(".map-away")!.textContent).toContain("Tetsu：家");
  });

  it("同じ場所の住民は、札が重ならないよう1つの印にまとめる", async () => {
    await show(at("plaza", "plaza", "plaza"));
    expect(marks()).toEqual(["Ren・Tetsu・Yuki"]);
    expect(host.querySelector(".map-away")).toBeNull();
    expect(residentMarks(at("plaza", "shop", "plaza").onMap).map((m) => m.label)).toEqual(["Ren・Yuki", "Tetsu"]);
  });

  it("開いている間に時間帯が進んだら、最新の居場所に変わる", async () => {
    await show(at("plaza", "home_b", "shop"));
    await show(at("home_a", "shop", "home_c"));
    expect(marks()).toEqual(["Tetsu"]);
    expect(host.querySelector(".map-away")!.textContent).toContain("Ren：家");
    expect(host.querySelector(".map-away")!.textContent).toContain("Yuki：家");
  });
});
