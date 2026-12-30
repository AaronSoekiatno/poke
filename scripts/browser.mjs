// Exercise a production build in Chromium with an isolated in-memory auth/RPC fixture.
// All network requests are intercepted, including Pokémon artwork.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { build } from "vite";

const origin = "http://127.0.0.1:4174";
const fakeAuth = `
  let session = null;
  let notify;
  window.counts = [];
  export const client = {
    auth: {
      onAuthStateChange(cb) {
        notify = cb;
        cb("INITIAL_SESSION", session);
        return { data: { subscription: { unsubscribe() {} } } };
      },
      async signOut() { session = null; notify("SIGNED_OUT", null); return { error: null }; },
    },
    async rpc(method, args) {
      if (method === "count_client_error") window.counts.push(args);
      const rows = ["Alpha","Beta"].map((name,index) => ({
        id: name, wins: 2, losses: 1, global_rank: 1, total: 2,
        snapshot: { data: [1,name,[[1],[2],[3],[4],[5],[6]],0,0,90,index,true] }
      }));
      return {data: {
        saved_library: [], my_ranked_teams: rows, next_matchup: null,
        daily_vote_count: 0, has_ranking_pool: true,
      }[method]};
    },
  };
  export async function startGuest() {
    session = { user: { id: "guest", is_anonymous: true } };
    notify("SIGNED_IN",session);
  }
  export async function emailAuth() {
    session = { user: { id: "member", email: "sample@example.com", is_anonymous: false } };
    notify("SIGNED_IN",session);
    return { data: {session}, error: null };
  }
`;
const built = await build({
  logLevel: "error", build: { write: false },
  plugins: [{ name: "test-session", enforce: "pre", load(id) {
    if (id.replaceAll("\\","/").endsWith("/src/services/auth.ts")) return fakeAuth;
  }}],
});
const files = new Map(built.output.map(file => ["/" + file.fileName, file.type === "chunk" ? file.code : file.source]));
const headers = Object.fromEntries(String(files.get("/_headers")).split("\n")
  .filter(line => line.startsWith("  ") && !line.includes("Cache-Control"))
  .map(line => [line.slice(2, line.indexOf(":")), line.slice(line.indexOf(":") + 2)]));
assert.match(headers["Content-Security-Policy"], /frame-ancestors 'none'/);
const types = { js: "text/javascript", html: "text/html", css: "text/css", svg: "image/svg+xml", json: "application/json", webp: "image/webp" };
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  context.setDefaultTimeout(15000);
  const errors = [];
  context.on("page", page => page.on("pageerror", error => errors.push(error.message)));
  const artwork = await readFile("public/pikachu.png");
  await context.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.hostname === "raw.githubusercontent.com") return route.fulfill({
      body: artwork, contentType: "image/png", headers: { "access-control-allow-origin": "*" },
    });
    if (url.origin !== origin) return route.abort();
    const path = url.pathname === "/" ? "/index.html" : url.pathname;
    const body = files.get(path) ?? (/^\/(?:[a-z]+\.(?:svg|json)|thumbnails\/v1\/\d+\.webp)$/.test(path)
      ? await readFile("public" + path) : null);
    if (!body) return route.abort();
    await route.fulfill({ body, contentType: types[path.split(".").at(-1)], headers });
  });
  const a = await context.newPage();
  const b = await context.newPage();
  const button = (page, name) => page.getByRole("button", { name, exact: true });
  const teamUrl = name => origin + "/#team=" + Buffer.from(JSON.stringify([
    1, name, [[1],[2],[3],[4],[5],[6]], 0, 0, 90, 1, true,
  ])).toString("base64url");
  for (const [page,name] of [[a,"Alpha"],[b,"Beta"]]) {
    await page.goto(teamUrl(name));
    await button(page, "Save team").waitFor();
  }
  await Promise.all([a,b].map(async page => {
    await button(page, "Save team").click();
    await button(page, "Saved").waitFor();
  }));
  assert.deepEqual(await a.evaluate(() => JSON.parse(localStorage.pokemonTeams).map(t => t.name).sort()), ["Alpha","Beta"]);
  await b.close();
  console.log("Concurrent guest saves retained both teams");
  for (const width of [320, 390, 1280]) {
    await a.setViewportSize({width,height:844});
    await button(a,"Lock team").click();
    assert.equal(await a.locator(".portrait .member:is(button)").count(),0);
    assert.equal(await button(a,"Customize trainer").isDisabled(),true);
    assert.equal(await a.evaluate(() => document.body.scrollWidth <= innerWidth),true);
    await button(a,"Unlock team").click();
    assert.equal(await a.locator(".portrait button.member").count(),6);
  }
  await button(a,"Customize trainer").click();
  await a.getByRole("slider").waitFor();
  await a.keyboard.press("Escape");
  await button(a,"Slot 1, Bulbasaur").click();
  await a.getByRole("searchbox").waitFor();
  await a.keyboard.press("Escape");
  console.log("Responsive lock, avatar editor and picker passed");
  await button(a,"Publish team").click();
  await a.getByLabel("Email").fill("sample@example.com");
  await a.getByLabel("Password").fill("test-password");
  await button(a,"Sign in").click();
  const name = a.getByLabel("Public team name");
  assert.equal(await name.inputValue(),"Alpha");
  await a.locator(".save-menu h2 button").click();
  await a.getByText("Import from this browser").click();
  await a.locator("details").getByText("Beta",{exact:true}).click();
  assert.equal(await name.count(),0);
  await button(a,"Publish team").click();
  assert.equal(await name.inputValue(),"Beta");
  console.log("Guest publishing resumed after login and switched teams correctly");
  await button(a,"Profile").click();
  await a.getByText("My published teams").waitFor();
  assert.equal(await a.getByText("sample@example.com").count(),0);
  await button(a,"Share").nth(1).click();
  const url = await a.getByLabel("Team link").inputValue();
  assert.equal(JSON.parse(Buffer.from(url.split("#team=")[1],"base64url"))[1],"Beta");
  const [download] = await Promise.all([a.waitForEvent("download"),button(a,"Download PNG").click()]);
  assert.equal(download.suggestedFilename(),"Beta.png");
  assert.equal((await readFile(await download.path())).readUInt32BE(16),1400);
  await button(a,"Close").click();
  for (const width of [320,390,1280]) {
    await a.setViewportSize({width,height:844});
    const settings = button(a,"Settings");
    await settings.hover();
    const highlight = item => button(a,item).evaluate(el => getComputedStyle(el).backgroundColor);
    await button(a,"Delete account").hover();
    assert.equal(await highlight("Delete account"),"rgb(255, 232, 236)");
    await button(a,"Change password").hover();
    assert.equal(await highlight("Change password"),"rgb(255, 245, 210)");
    assert.equal(await highlight("Delete account"),"rgba(0, 0, 0, 0)");
    await button(a,"Rank").hover();
    await a.locator(".settings-actions").waitFor({state:"detached"});
    await settings.click();
    const bounds = await a.locator(".settings-actions").boundingBox();
    assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width);
    await a.keyboard.press("Tab");
    assert.equal(await a.evaluate(() => document.activeElement.textContent),"Change password");
    assert.equal(await highlight("Change password"),"rgb(255, 245, 210)");
    await a.keyboard.press("Escape");
    assert.equal(await settings.getAttribute("aria-expanded"),"false");
    await settings.click();
    await button(a,"Change password").click();
    await a.getByLabel("Current password").waitFor();
    await a.keyboard.press("Escape");
    await a.locator(".account-dialog").waitFor({state:"detached"});
  }
  await button(a,"Settings").click();
  await button(a,"Sign out").click();
  await a.getByLabel("Email").waitFor();
  console.log("Profile privacy, sharing, PNG and sign-out passed");
  assert.deepEqual(errors,[]);
  assert.deepEqual(await a.evaluate(() => window.counts),[]);
  await a.evaluate(() => {
    for (let i=0;i<2;i++) window.dispatchEvent(new ErrorEvent("error",{message:"never upload this"}));
  });
  assert.deepEqual(await a.evaluate(() => window.counts),[{p_kind:"script"}]);
  console.log("Monitoring sends a single category without error content");
} finally {
  await browser.close();
}
