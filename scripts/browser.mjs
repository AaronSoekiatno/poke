// Exercise a production build in Chromium with an isolated in-memory auth/RPC fixture.
// All network requests are intercepted, including Pokémon artwork.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { build } from "vite";

const origin = "http://127.0.0.1:4174";
const fakeAuth = `
  let session = null;
  let library = [];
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
      if (method === "change_save") {
        if (session?.user.id !== "member" || args.p_owner !== "member") throw Error("Account required");
        library = [{ ...args.p_data, version: 1, revision: 1, id: "saved" }];
        return { data: library };
      }
      const rows = ["Alpha","Beta"].map((name,index) => ({
        id: name, wins: 2, losses: 1, global_rank: 1, total: 2,
        snapshot: { data: [1,name,[[1],[2],[3],[4],[5],[6]],0,0,90,index,true] }
      }));
      return {data: {
        saved_library: library, my_ranked_teams: rows, next_matchup: null,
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
    if (url.hostname === "raw.githubusercontent.com" || url.href === origin + "/pikachu.png") return route.fulfill({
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
  const openDraft = async (page, name) => {
    await page.goto(teamUrl(name));
    await page.locator(".shared-view .member").first().waitFor();
    assert.equal(await page.locator(".shared-view button").count(),0);
    await page.evaluate(name => {
      localStorage.setItem("pokemonDraft.v1",JSON.stringify({source:"",name,scene:1,avatarSize:90,
        formation:{name:"Smart",variant:0},team:["Bulbasaur","Ivysaur","Venusaur","Charmander","Charmeleon","Charizard"]
          .map((name,i) => ({id:i+1,name,imageUrl:"/pikachu.png"}))}));
    }, name);
    await page.goto(origin);
    await page.reload();
    await button(page, "Save team").waitFor();
  };
  await openDraft(a,"Alpha");
  await openDraft(b,"Beta");
  const signIn = async page => {
    await button(page,"Already have an account? Sign in").click();
    await page.getByLabel("Email").fill("sample@example.com");
    await page.getByLabel("Password").fill("test-password");
    await button(page,"Sign in").click();
  };
  const signup = page => page.getByRole("dialog", {name:"Create account"});
  await button(b,"Save team").click();
  await signup(b).getByText(/Save this team privately/).waitFor();
  await b.keyboard.press("Escape");
  await b.locator(".save-menu h2 button").click();
  await button(b,"Save Team").click();
  await signup(b).waitFor();
  assert.equal(await b.evaluate(() => localStorage.getItem("pokemonTeams")),null);
  await b.getByLabel("Email").fill("sample@example.com");
  await b.getByLabel("Password").fill("test-password");
  await button(b,"Create account").click();
  await b.locator(".team-editor input:focus").waitFor();
  assert.equal(await b.getByLabel("Team name",{exact:true}).inputValue(),"Beta");
  await button(b,"Save Team").click();
  await button(b,"Saved").waitFor();
  await b.locator(".save-menu h2 button").click();
  await b.getByText("Cloud saves").waitFor();
  await b.locator(".saved-list").getByText("Beta").waitFor();
  assert.equal(await b.evaluate(() => localStorage.getItem("pokemonTeams")),null);
  // Simulate a team created locally before account-only saves.
  await b.evaluate(() => {
    const team = ["Bulbasaur","Ivysaur","Venusaur","Charmander","Charmeleon","Charizard"]
      .map((name,i) => ({ id:i+1, name, imageUrl:"/pikachu.png" }));
    localStorage.pokemonTeams = JSON.stringify([{ name:"Beta", team }]);
  });
  console.log("Both save buttons require an account and resume the selected team");
  await b.goto("about:blank");
  await openDraft(b,"Gamma");
  await a.bringToFront();
  await a.evaluate(() => {
    Object.defineProperty(navigator,"clipboard",{value:{write:async items => { if (!items[0].types.includes("image/png")) throw Error("Expected PNG"); window.copies = (window.copies || 0) + 1; }}});
  });
  await button(a,"Share").click();
  await button(a,"Close").click();
  await button(a,"Share").click();
  await button(a,"Copy").click();
  await a.getByText("Graphic copied.").waitFor();
  await button(a,"Copy").click();
  await signup(a).getByText(/used your free share/).waitFor();
  assert.equal(await a.evaluate(() => window.copies),1);
  await a.keyboard.press("Escape");
  await button(b,"Share").click();
  await signup(b).waitFor();
  await signIn(b);
  const [resumed] = await Promise.all([b.waitForEvent("download"),button(b,"Download Desktop wallpaper").click()]);
  assert.equal(resumed.suggestedFilename(),"Gamma.png");
  await button(b,"Close").click();
  await b.close();
  console.log("One guest share across tabs, then sign-up and share resumption");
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
  await signup(a).getByText(/Publish this team/).waitFor();
  await signIn(a);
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
  await a.evaluate(() => {
    navigator.canShare = data => !!data.files;
    navigator.share = async data => {
      window.sharedImage = [Object.keys(data), data.files[0].name, data.files[0].type];
    };
  });
  await button(a,"Share").nth(1).click();
  await a.getByRole("dialog").getByRole("button", {name:"Share",exact:true}).click();
  assert.deepEqual(await a.evaluate(() => window.sharedImage),[["files"],"Beta.png","image/png"]);
  assert.equal(await a.getByLabel("Team link").count(),0);
  const [download] = await Promise.all([a.waitForEvent("download"),button(a,"Download Desktop wallpaper").click()]);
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
