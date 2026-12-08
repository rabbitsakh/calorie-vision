import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  growthStageArtUrl,
  mascotArtUrl,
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
    assert.equal(mascotArtUrl("goal", "halloween"), "/mascot/art/halloween/goal.webp");
    assert.equal(mascotArtUrl("empty", "spring"), "/mascot/art/spring/empty.webp");
    assert.equal(mascotArtUrl("tip", "summer"), "/mascot/art/summer/tip.webp");
  });

  test("mascotArtUrl uses holiday event packs", () => {
    assert.equal(mascotArtUrl("idle", "feb23"), "/mascot/art/feb23/idle.webp");
    assert.equal(mascotArtUrl("cheer", "march8"), "/mascot/art/march8/cheer.webp");
    assert.equal(mascotArtUrl("pet", "valentine"), "/mascot/art/valentine/pet.webp");
    assert.equal(mascotArtUrl("tip", "cosmonaut"), "/mascot/art/cosmonaut/tip.webp");
    assert.equal(mascotArtUrl("streak", "victory"), "/mascot/art/victory/streak.webp");
    assert.equal(mascotArtUrl("goal", "knowledge"), "/mascot/art/knowledge/goal.webp");
    assert.equal(mascotArtUrl("empty", "feb23"), "/mascot/art/feb23/empty.webp");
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

  test("наряд и сезон не подменяются телом стадии", () => {
    assert.equal(mascotArtUrl("pet", "winter", "fit4"), "/mascot/art/winter/pet.webp");
    assert.equal(mascotArtUrl("idle", "chef", "fit2"), "/mascot/art/chef/idle.webp");
    assert.equal(mascotArtUrl("goal", "chef", "fit3"), "/mascot/art/chef/idle.webp");
    assert.equal(mascotArtUrl("idle", "earlybird", "fit2"), "/mascot/art/earlybird/idle.webp");
    assert.equal(mascotArtUrl("cheer", "default", "fit1"), "/mascot/art/stage-fit1/cheer.webp");
  });

  test("наряд без позы остаётся в своём idle", () => {
    assert.equal(mascotArtUrl("idle", "chef"), "/mascot/art/chef/idle.webp");
    assert.equal(mascotArtUrl("cheer", "chef"), "/mascot/art/chef/idle.webp");
    assert.equal(mascotArtUrl("pet", "sport"), "/mascot/art/sport/idle.webp");
    assert.equal(mascotArtUrl("streak", "rain"), "/mascot/art/rain/idle.webp");
    assert.equal(mascotArtUrl("goal", "dedmoroz"), "/mascot/art/dedmoroz/idle.webp");
    assert.equal(mascotArtUrl("empty", "skier"), "/mascot/art/skier/idle.webp");
    assert.equal(mascotArtUrl("tip", "hero"), "/mascot/art/hero/idle.webp");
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
