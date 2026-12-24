import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  displayedAutoSkin,
  growthStageArtUrl,
  mascotArtUrl,
  outfitStageArtUrl,
  resolveMascotArtPose,
  shouldUseMascotArt,
} from "./mascot-art";

const V = "?v=stage4";

describe("mascot-art", () => {
  test("mascotArtUrl points at the first fit stage for the bare mascot", () => {
    assert.equal(mascotArtUrl("idle"), `/mascot/art/stage-fit1/idle.webp${V}`);
    assert.equal(mascotArtUrl("pet"), `/mascot/art/stage-fit1/pet.webp${V}`);
  });

  test("сезон и датовый пак берут кадр своей стадии", () => {
    assert.equal(mascotArtUrl("idle", "winter"), `/mascot/art/winter/stage-fit1/idle.webp${V}`);
    assert.equal(mascotArtUrl("cheer", "winter"), `/mascot/art/winter/stage-fit1/cheer.webp${V}`);
    assert.equal(mascotArtUrl("pet", "autumn", "fit2"), `/mascot/art/autumn/stage-fit2/pet.webp${V}`);
    assert.equal(mascotArtUrl("streak", "winter", "fit4"), `/mascot/art/winter/stage-fit4/streak.webp${V}`);
    assert.equal(mascotArtUrl("empty", "spring", "fit3"), `/mascot/art/spring/stage-fit3/empty.webp${V}`);
    assert.equal(mascotArtUrl("tip", "summer"), `/mascot/art/summer/stage-fit1/tip.webp${V}`);
    assert.equal(mascotArtUrl("pet", "valentine", "fit2"), `/mascot/art/valentine/stage-fit2/pet.webp${V}`);
    assert.equal(mascotArtUrl("tip", "cosmonaut"), `/mascot/art/cosmonaut/stage-fit1/tip.webp${V}`);
    assert.equal(mascotArtUrl("streak", "victory", "fit3"), `/mascot/art/victory/stage-fit3/streak.webp${V}`);
    assert.equal(mascotArtUrl("goal", "knowledge", "fit4"), `/mascot/art/knowledge/stage-fit4/goal.webp${V}`);
    assert.equal(displayedAutoSkin(new Date(2026, 11, 24)), "winter");
    assert.equal(displayedAutoSkin(new Date(2026, 11, 31)), "winter");
    assert.equal(displayedAutoSkin(new Date(2026, 0, 15)), "winter");
    assert.equal(displayedAutoSkin(new Date(2026, 1, 14)), "valentine");
    assert.equal(displayedAutoSkin(new Date(2026, 5, 1)), "summer");
    assert.equal(mascotArtUrl("idle", "winter").includes("/winter/stage-fit1/"), true);
  });

  test("базовый маскот без наряда берёт stage-fit", () => {
    assert.equal(mascotArtUrl("streak", "default"), `/mascot/art/stage-fit1/streak.webp${V}`);
    assert.equal(mascotArtUrl("goal", "default", "fit1"), `/mascot/art/stage-fit1/goal.webp${V}`);
    assert.equal(mascotArtUrl("cheer", "default", "fit2"), `/mascot/art/stage-fit2/cheer.webp${V}`);
    assert.equal(mascotArtUrl("empty", "default", "fit3"), `/mascot/art/stage-fit3/empty.webp${V}`);
    assert.equal(mascotArtUrl("pet", "default", "fit4"), `/mascot/art/stage-fit4/pet.webp${V}`);
    assert.equal(mascotArtUrl("tip", "default", "fit4"), `/mascot/art/stage-fit4/tip.webp${V}`);
  });

  test("нет кадра позы — idle той же стадии, потом база", () => {
    assert.equal(growthStageArtUrl("fit2", "goal", ["idle", "cheer"]), "/mascot/art/stage-fit2/idle.webp");
    assert.equal(growthStageArtUrl("fit3", "pet", []), "/mascot/art/pet.webp");
    assert.equal(growthStageArtUrl("fit4", "streak", ["streak"]), "/mascot/art/stage-fit4/streak.webp");
  });

  test("наряд берёт кадр своей стадии", () => {
    assert.equal(mascotArtUrl("pet", "winter", "fit4"), `/mascot/art/winter/stage-fit4/pet.webp${V}`);
    assert.equal(mascotArtUrl("idle", "chef", "fit2"), `/mascot/art/chef/stage-fit2/idle.webp${V}`);
    assert.equal(mascotArtUrl("goal", "chef", "fit3"), `/mascot/art/chef/stage-fit3/goal.webp${V}`);
    assert.equal(mascotArtUrl("cheer", "earlybird", "fit2"), `/mascot/art/earlybird/stage-fit2/cheer.webp${V}`);
    assert.equal(mascotArtUrl("pet", "cashier", "fit4"), `/mascot/art/cashier/stage-fit4/pet.webp${V}`);
    assert.equal(mascotArtUrl("idle", "newyear", "fit1"), `/mascot/art/newyear/stage-fit1/idle.webp${V}`);
    assert.equal(mascotArtUrl("cheer", "march8", "fit2"), `/mascot/art/march8/stage-fit2/cheer.webp${V}`);
    assert.equal(mascotArtUrl("goal", "birthday", "fit3"), `/mascot/art/birthday/stage-fit3/goal.webp${V}`);
    assert.equal(mascotArtUrl("empty", "feb23", "fit4"), `/mascot/art/feb23/stage-fit4/empty.webp${V}`);
    assert.equal(mascotArtUrl("cheer", "default", "fit1"), `/mascot/art/stage-fit1/cheer.webp${V}`);
  });

  test("нет кадра наряда — idle стадии, старый idle, затем тело", () => {
    assert.equal(outfitStageArtUrl("chef", "fit2", "goal", ["idle", "cheer"]), "/mascot/art/chef/stage-fit2/idle.webp");
    assert.equal(outfitStageArtUrl("sport", "fit3", "pet", []), "/mascot/art/sport/idle.webp");
    assert.equal(outfitStageArtUrl("birthday", "fit4", "streak", [], false), "/mascot/art/stage-fit4/streak.webp");
    assert.equal(mascotArtUrl("cheer", "winter"), `/mascot/art/winter/stage-fit1/cheer.webp${V}`);
  });

  test("resolveMascotArtPose maps pet/react gestures", () => {
    assert.equal(resolveMascotArtPose("idle", "none"), "idle");
    assert.equal(resolveMascotArtPose("idle", "pet"), "pet");
    assert.equal(resolveMascotArtPose("tip", "react"), "cheer");
    assert.equal(resolveMascotArtPose("goal", "look"), "goal");
  });

  test("shouldUseMascotArt prefers art in auto for all sizes", () => {
    assert.equal(shouldUseMascotArt({ mode: "auto", size: "sm", reducedMotion: false }), true);
    assert.equal(shouldUseMascotArt({ mode: "auto", size: "md", reducedMotion: false }), true);
    assert.equal(shouldUseMascotArt({ mode: "art", size: "sm", reducedMotion: false }), true);
    assert.equal(shouldUseMascotArt({ mode: "rive", size: "xl", reducedMotion: false }), false);
  });
});
