import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  growthStageArtUrl,
  mascotArtUrl,
  outfitStageArtUrl,
  resolveMascotArtPose,
  shouldUseMascotArt,
} from "./mascot-art";

describe("mascot-art", () => {
  test("mascotArtUrl points at the first fit stage for the bare mascot", () => {
    assert.equal(mascotArtUrl("idle"), "/mascot/art/stage-fit1/idle.webp");
    assert.equal(mascotArtUrl("pet"), "/mascot/art/stage-fit1/pet.webp");
  });

  test("mascotArtUrl uses seasonal folders for all poses", () => {
    assert.equal(mascotArtUrl("idle", "winter"), "/mascot/art/winter/idle.webp");
    assert.equal(mascotArtUrl("cheer", "winter"), "/mascot/art/winter/cheer.webp");
    assert.equal(mascotArtUrl("pet", "autumn"), "/mascot/art/autumn/pet.webp");
    assert.equal(mascotArtUrl("streak", "winter"), "/mascot/art/winter/streak.webp");
    assert.equal(mascotArtUrl("empty", "spring"), "/mascot/art/spring/empty.webp");
    assert.equal(mascotArtUrl("tip", "summer"), "/mascot/art/summer/tip.webp");
  });

  test("mascotArtUrl uses remaining event packs that are not wardrobe items", () => {
    assert.equal(mascotArtUrl("pet", "valentine"), "/mascot/art/valentine/pet.webp");
    assert.equal(mascotArtUrl("tip", "cosmonaut"), "/mascot/art/cosmonaut/tip.webp");
    assert.equal(mascotArtUrl("streak", "victory"), "/mascot/art/victory/streak.webp");
    assert.equal(mascotArtUrl("goal", "knowledge"), "/mascot/art/knowledge/goal.webp");
  });

  test("базовый маскот без наряда берёт stage-fit", () => {
    assert.equal(mascotArtUrl("streak", "default"), "/mascot/art/stage-fit1/streak.webp");
    assert.equal(mascotArtUrl("goal", "default", "fit1"), "/mascot/art/stage-fit1/goal.webp");
    assert.equal(mascotArtUrl("cheer", "default", "fit2"), "/mascot/art/stage-fit2/cheer.webp");
    assert.equal(mascotArtUrl("empty", "default", "fit3"), "/mascot/art/stage-fit3/empty.webp");
    assert.equal(mascotArtUrl("pet", "default", "fit4"), "/mascot/art/stage-fit4/pet.webp");
    assert.equal(mascotArtUrl("tip", "default", "fit4"), "/mascot/art/stage-fit4/tip.webp");
  });

  test("нет кадра позы — idle той же стадии, потом база", () => {
    assert.equal(growthStageArtUrl("fit2", "goal", ["idle", "cheer"]), "/mascot/art/stage-fit2/idle.webp");
    assert.equal(growthStageArtUrl("fit3", "pet", []), "/mascot/art/pet.webp");
    assert.equal(growthStageArtUrl("fit4", "streak", ["streak"]), "/mascot/art/stage-fit4/streak.webp");
  });

  test("наряд берёт кадр своей стадии, сезон остаётся в своей папке", () => {
    assert.equal(mascotArtUrl("pet", "winter", "fit4"), "/mascot/art/winter/pet.webp");
    assert.equal(mascotArtUrl("idle", "chef", "fit2"), "/mascot/art/chef/stage-fit2/idle.webp");
    assert.equal(mascotArtUrl("goal", "chef", "fit3"), "/mascot/art/chef/stage-fit3/goal.webp");
    assert.equal(mascotArtUrl("cheer", "earlybird", "fit2"), "/mascot/art/earlybird/stage-fit2/cheer.webp");
    assert.equal(mascotArtUrl("pet", "cashier", "fit4"), "/mascot/art/cashier/stage-fit4/pet.webp");
    assert.equal(mascotArtUrl("idle", "newyear", "fit1"), "/mascot/art/newyear/stage-fit1/idle.webp");
    assert.equal(mascotArtUrl("cheer", "march8", "fit2"), "/mascot/art/march8/stage-fit2/cheer.webp");
    assert.equal(mascotArtUrl("goal", "birthday", "fit3"), "/mascot/art/birthday/stage-fit3/goal.webp");
    assert.equal(mascotArtUrl("empty", "feb23", "fit4"), "/mascot/art/feb23/stage-fit4/empty.webp");
    assert.equal(mascotArtUrl("cheer", "default", "fit1"), "/mascot/art/stage-fit1/cheer.webp");
  });

  test("нет кадра наряда — idle стадии, старый idle, затем тело", () => {
    assert.equal(outfitStageArtUrl("chef", "fit2", "goal", ["idle", "cheer"]), "/mascot/art/chef/stage-fit2/idle.webp");
    assert.equal(outfitStageArtUrl("sport", "fit3", "pet", []), "/mascot/art/sport/idle.webp");
    assert.equal(outfitStageArtUrl("birthday", "fit4", "streak", [], false), "/mascot/art/stage-fit4/streak.webp");
    assert.equal(mascotArtUrl("cheer", "winter"), "/mascot/art/winter/cheer.webp");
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
