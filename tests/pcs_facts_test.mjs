// Runs garcha_facts.mjs against a copy of the live site data with fetch mocked, then checks the results.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import assert from "node:assert";

const HERE = path.dirname(new URL(import.meta.url).pathname);
// SITE_DIR = a checkout of the gh-pages branch (run: git worktree add ../pcs-gh origin/gh-pages)
const SRC = process.env.SITE_DIR || path.join(HERE, "..", "..", "pcs-gh"), SCRIPT = path.join(HERE, "..", "updater", "scripts", "garcha_facts.mjs");
const run = (dir, heads) => {
  fs.writeFileSync(path.join(dir, "_heads.json"), JSON.stringify(heads));
  return execFileSync("node", ["--import", path.join(HERE, "pcs_mock_fetch.mjs"), SCRIPT, dir], { env: { ...process.env, MOCK_HEADS: path.join(dir, "_heads.json") }, encoding: "utf8" });
};
const fresh = () => {
  const d = fs.mkdtempSync("/tmp/pcs-site-");
  for (const f of ["facts.json", "feed.json"]) fs.copyFileSync(path.join(SRC, f), path.join(d, f));
  fs.mkdirSync(path.join(d, "archive"));
  for (const a of fs.readdirSync(path.join(SRC, "archive"))) fs.copyFileSync(path.join(SRC, "archive", a), path.join(d, "archive", a));
  return d;
};
const J = (d, f) => JSON.parse(fs.readFileSync(path.join(d, f), "utf8"));
const today = new Date().toUTCString();

// 1. the correction on live data, with no new headlines
let d = fresh();
let out = run(d, []);
console.log(out.trim());
let f = J(d, "facts.json");
const post = k => f.posts.find(p => p.k === k);
assert.equal(post("coas").name, "Dhiraj Seth"); assert.equal(post("coas").since, "2026-06-30"); assert.ok(!post("coas").prev);
assert.equal(post("cas").name, "Ashutosh Dixit"); assert.equal(post("cas").since, "2026-10-31");
assert.equal(f.posts.findIndex(p => p.k === "cas"), f.posts.findIndex(p => p.k === "coas") + 1, "Air chief listed next to Army chief");
assert.ok(!f.changes.some(c => c.k === "coas" && /Dixit/.test(c.text)), "wrong Army-chief changes removed");
assert.ok(f.changes.some(c => c.k === "cas" && /Ashutosh Dixit/.test(c.text)), "correct Air-chief change added");
assert.ok(f.fixed["2026-12-coas-dixit"]);
const allItems = [J(d, "feed.json").items].concat(fs.readdirSync(path.join(d, "archive")).map(a => J(d, "archive/" + a).items)).flat();
assert.ok(!allItems.some(x => x.fact && /Chief of the Army Staff/.test(x.title) && /Dixit/.test(x.title)), "wrong feed items gone");
const cas = J(d, "feed.json").items.find(x => x.id.startsWith("fact-cas-"));
assert.ok(cas && cas.mcq.length === 1 && cas.mcq[0].o.includes("Ashutosh Dixit") && new Set(cas.mcq[0].o).size === 4, "Air-chief quiz question");
console.log("PASS correction:", cas.title);

// 2. running again changes nothing more (the correction is one-off)
const before = JSON.stringify(J(d, "facts.json").posts);
out = run(d, []);
assert.equal(JSON.stringify(J(d, "facts.json").posts), before);
assert.equal(J(d, "feed.json").items.filter(x => x.id.startsWith("fact-cas-")).length, 1);
console.log("PASS second run is a no-op");

// 3. the headlines that caused the mix-up are now read correctly
out = run(d, [
  "Air Chief Marshal Ashutosh Dixit takes charge as new IAF chief; army chief Gen Dhiraj Seth attends - The Hindu",
  "Ashutosh Dixit takes over as Air Force chief, army chief congratulates - NDTV",
  "Ashutosh Dixit takes charge as army chief - Some Site",
  "Ashutosh Dixit takes charge as army chief - Another Site",
]);
f = J(d, "facts.json");
assert.equal(post("coas").name, "Dhiraj Seth", "Army chief unchanged");
assert.equal(post("cas").name, "Ashutosh Dixit");
assert.ok(/ignored: Ashutosh Dixit as Chief of the Army Staff \(holds Chief of the Air Staff\)/.test(f.log.join("; ")), f.log.join("; "));
console.log("PASS mixed headlines:", f.log.filter(x => x.startsWith("ignored")).join(" | "));

// 4. a real change with two outlets is still accepted
out = run(d, [
  "Gen Pratap Rana takes charge as Chief of the Army Staff - The Hindu",
  "Pratap Rana takes over as army chief - Indian Express",
]);
f = J(d, "facts.json");
assert.equal(post("coas").name, "Pratap Rana"); assert.equal(post("coas").prev, "Dhiraj Seth");
console.log("PASS genuine change accepted");

// 5. flipping straight back needs an official source
out = run(d, [
  "Dhiraj Seth takes charge as army chief - Site A",
  "Dhiraj Seth takes over as army chief - Site B",
]);
f = J(d, "facts.json");
assert.equal(post("coas").name, "Pratap Rana", "flip back refused");
out = run(d, ["Gen Dhiraj Seth takes charge as Chief of the Army Staff - PIB"]);
f = J(d, "facts.json");
assert.equal(post("coas").name, "Dhiraj Seth", "official source accepted");
console.log("PASS flip-back guard");
console.log("ALL PASS");
