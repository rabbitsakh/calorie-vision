import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { APP_SCREEN_ROBOTS, PRIVATE_APP_LAYOUTS, PRIVATE_APP_PATHS } from "./app-robots.ts";
import { pageMetadata, publicSitemap } from "./seo.ts";
import { absoluteSiteUrl } from "./site-url.ts";

test("экраны приложения закрыты от индекса и не входят в sitemap", () => {
  assert.equal(APP_SCREEN_ROBOTS.index, false);
  assert.equal(APP_SCREEN_ROBOTS.follow, false);
  const login = pageMetadata("login").robots;
  assert.equal(typeof login, "object");
  assert.ok(login && typeof login === "object" && "index" in login);
  assert.equal(login.index, false);

  for (const path of PRIVATE_APP_PATHS) {
    const source = readFileSync(join(process.cwd(), PRIVATE_APP_LAYOUTS[path]), "utf8");
    if (path === "/login/") {
      assert.match(source, /robots:\s*login\.robots/);
    } else {
      assert.match(source, /appScreenMetadata/);
    }
  }

  const urls = publicSitemap().map((item) => item.url);
  for (const path of PRIVATE_APP_PATHS) {
    assert.equal(urls.includes(absoluteSiteUrl(path)), false, path);
  }
  for (const id of ["home", "try", "install", "go", "privacy", "terms", "disclaimer"] as const) {
    const robots = pageMetadata(id).robots;
    assert.equal(typeof robots === "object" && robots && "index" in robots ? robots.index : null, true, id);
  }
});
