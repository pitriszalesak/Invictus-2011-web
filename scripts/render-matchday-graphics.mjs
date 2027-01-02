import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { renderResultGraphic } from "./matchday-graphic-template.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHECK = process.argv.includes("--check");
const MANIFEST = "data/matchday-graphics.json";
const DIRECTORY = "assets/matchday-graphics";
const read = file => fs.readFile(path.join(ROOT,file));
const json = async file => JSON.parse(await read(file));
const hash = value => createHash("sha256").update(value).digest("hex");
const config = await json("data/matchday-graphic-config.json");
const records = await json("data/match-records-2026-27.json");
if (config.matchesPerDay !== 2 || config.timezone !== "Europe/Prague") throw new Error("Neplatné nastavení hracího dne.");
if (!records.matches.length) throw new Error("Chybí zápisy o utkání.");
const normalize = s => String(s).normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().replace(/[^a-z0-9]/g,"");
const byId = new Map(), byName = new Map();
for (const team of config.teams) {
  byId.set(team.id,team);
  for (const name of [team.name,...(team.aliases || [])]) byName.set(normalize(name),team);
}
const resolveTeam = team => {
  const found = byId.get(team.id) || byName.get(normalize(team.name));
  if (!found) throw new Error("Doplňte skutečný znak soupeře do konfigurace: " + team.name);
  return {id:found.id,name:team.name};
};
const localParts = value => Object.fromEntries(new Intl.DateTimeFormat("en-CA",{
  timeZone:config.timezone,year:"numeric",month:"2-digit",day:"2-digit"
}).formatToParts(new Date(value)).map(p=>[p.type,p.value]));
const dayKey = value => {const d=localParts(value);return d.year+"-"+d.month+"-"+d.day;};
const label = key => {const [y,m,d]=key.split("-");return Number(d)+". "+Number(m)+". "+y;};
const clock = value => new Intl.DateTimeFormat("cs-CZ",{timeZone:config.timezone,hour:"2-digit",minute:"2-digit",hour12:false}).format(new Date(value));
const groups = new Map(), ids = new Set(), games = new Set();
for (const m of records.matches) {
  if (!/^[a-z0-9-]+$/.test(m.id) || ids.has(m.id)) throw new Error("Duplicitní nebo neplatné ID zápisu: "+m.id);
  ids.add(m.id);
  if (!Number.isFinite(Date.parse(m.start))) throw new Error("Neplatný termín: "+m.id);
  if ([m.home.id,m.away.id].filter(id=>id===config.club.id).length !== 1) throw new Error("Utkání musí zahrnovat Invictus.");
  const gameKey = Date.parse(m.start)+":"+m.home.id+":"+m.away.id;
  if (games.has(gameKey)) throw new Error("Stejné utkání je vložené dvakrát: "+m.id);
  games.add(gameKey);
  for (const side of ["home","away"]) {
    if (!Number.isInteger(m.score[side]) || m.score[side]<0 || !Number.isInteger(m.halfTime[side]) || m.halfTime[side]<0 || m.halfTime[side]>m.score[side]) throw new Error("Neplatné skóre: "+m.id);
    const players=m[side+"Players"];
    if (!Array.isArray(players) || new Set(players.map(p=>p.name)).size!==players.length) throw new Error("Neplatná sestava: "+m.id);
    for (const p of players) {
      for (const key of ["goals","yellowCards","redCards"]) if (!Number.isInteger(p[key]) || p[key]<0) throw new Error("Neplatné statistiky: "+m.id);
      if (p.birth || p.birthDate || p.signature) throw new Error("Veřejný přepis nemá obsahovat data narození ani podpisy.");
    }
    if (players.reduce((n,p)=>n+p.goals,0)!==m.score[side]) throw new Error("Střelci nesouhlasí s výsledkem: "+m.id);
  }
  resolveTeam(m.home);resolveTeam(m.away);
  const day=dayKey(m.start);
  if (!groups.has(day)) groups.set(day,[]);
  groups.get(day).push(m);
}
for (const [day,matches] of groups) if (matches.length>2) throw new Error("Hrací den "+day+" obsahuje více než dvě utkání.");

const assetPaths = [...new Set([config.background,...config.fonts,...config.teams.map(t=>t.logo)])].sort();
const assets = new Map();
for (const file of assetPaths) {
  if (!file.startsWith("assets/social-template/") || file.includes("..")) throw new Error("Neplatná cesta podkladu.");
  assets.set(file,await read(file));
}
const engine = ["inkscape","convert"].map(cmd=>execFileSync(cmd,[cmd==="convert"?"-version":"--version"],{encoding:"utf8",stdio:["ignore","pipe","pipe"]}).split("\n")[0]).join("\n");
const material = createHash("sha256").update(await read("scripts/matchday-graphic-template.mjs")).update(await read("scripts/render-matchday-graphics.mjs")).update(JSON.stringify(config)).update(engine);
for (const [file,bytes] of assets) material.update(file).update(bytes);
const materialRevision=material.digest("hex");
const background="data:image/jpeg;base64,"+assets.get(config.background).toString("base64");
const logos=Object.fromEntries(config.teams.map(t=>[t.id,"data:image/png;base64,"+assets.get(t.logo).toString("base64")]));
const previous=await json(MANIFEST).catch(()=>({days:[]}));
const pending=[], jobs=[], days=[];
for (const [date,matches] of [...groups].sort(([a],[b])=>a.localeCompare(b))) {
  if (matches.length!==2) {pending.push({date,label:label(date),matchCount:matches.length});continue;}
  matches.sort((a,b)=>Date.parse(a.start)-Date.parse(b.start));
  let wins=0,draws=0,losses=0;
  const data={
    season:records.season,club:config.club.name,handle:config.club.handle,website:config.club.website,
    venue:records.venue.includes(config.club.city)?records.venue:records.venue+" · "+config.club.city,
    results:{date:label(date),matches:matches.map(m=>{
      const own=m.home.id===config.club.id?"home":"away",other=own==="home"?"away":"home";
      if(m.score[own]>m.score[other])wins++;else if(m.score[own]<m.score[other])losses++;else draws++;
      return {time:clock(m.start),home:resolveTeam(m.home),away:resolveTeam(m.away),score:m.score,
        scorers:m[own+"Players"].filter(p=>p.goals).map(p=>({name:p.name,goals:p.goals}))};
    })}
  };
  const revision=hash(materialRevision+JSON.stringify(data)).slice(0,20);
  const old=previous.days.find(d=>d.date===date && d.revision===revision);
  const entry={date,label:label(date),matchIds:matches.map(m=>m.id),wins,draws,losses,points:wins*3+draws,revision,files:{}};
  let cached=Boolean(old);
  const definitions=[["instagram","png",1080,1350],["story","png",1080,1920],["preview","webp",360,450]];
  for (const [kind,ext,width,height] of definitions) {
    const file=DIRECTORY+"/"+date+"-"+kind+"."+ext;
    const desc={path:file,url:file+"?v="+revision,width,height,
      downloadName:"Invictus-vysledky-"+date+"-"+kind+"."+ext};
    entry.files[kind]=desc;
    const oldFile=old?.files?.[kind];
    const bytes=await read(file).catch(()=>null);
    if (!oldFile || oldFile.path!==file || !bytes || hash(bytes)!==oldFile.sha256) cached=false;
    if (bytes) Object.assign(desc,{bytes:bytes.length,sha256:hash(bytes)});
  }
  if (!cached) jobs.push({entry,data});
  days.push(entry);
}
const expected={schemaVersion:1,season:records.season,timeZone:config.timezone,matchesPerDay:2,
  updatedAt:records.updatedAt,days,incompleteDays:pending};
const owned = file => /^assets\/matchday-graphics\/\d{4}-\d{2}-\d{2}-(?:instagram\.png|story\.png|preview\.webp)$/.test(file);
const wanted=new Set(days.flatMap(d=>Object.values(d.files).map(f=>f.path)));
const stale=(await fs.readdir(path.join(ROOT,DIRECTORY)).catch(()=>[]))
  .map(name=>DIRECTORY+"/"+name).filter(file=>owned(file)&&!wanted.has(file));

if (CHECK) {
  if (jobs.length || stale.length || JSON.stringify(previous)!==JSON.stringify(expected)) throw new Error("Výsledkové grafiky potřebují aktualizaci: "+jobs.length+" hracích dnů.");
  console.log("Ověřeno: "+days.length+" výsledkových grafik pro dvojzápasy.");
  process.exit(0);
}
const writes=new Map();
if (jobs.length) {
  const tmp=await fs.mkdtemp(path.join(os.tmpdir(),"invictus-matchday-"));
  try {
    const esc=s=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll('"',"&quot;");
    const fontDir=path.join(ROOT,"assets/social-template/fonts");
    const fontconfig='<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig><dir>'+esc(fontDir)+'</dir><cachedir>'+esc(path.join(tmp,"font-cache"))+'</cachedir></fontconfig>';
    const configPath=path.join(tmp,"fonts.conf");
    await fs.writeFile(configPath,fontconfig);
    const env={...process.env,FONTCONFIG_FILE:configPath,INKSCAPE_PROFILE_DIR:path.join(tmp,"inkscape-profile")};
    for (const {entry,data} of jobs) {
      for (const [kind,story] of [["instagram",false],["story",true]]) {
        const svg=path.join(tmp,"graphic.svg"),raw=path.join(tmp,"raw.png"),clean=path.join(tmp,kind+".png");
        await fs.writeFile(svg,renderResultGraphic(data,{background,logos},story));
        execFileSync("inkscape",[svg,"--export-type=png","--export-dpi=96","--export-filename="+raw],{env,stdio:"pipe"});
        execFileSync("convert",[raw,"-alpha","off","-strip","-define","png:exclude-chunks=date,time","-define","png:compression-level=9",clean],{stdio:"pipe"});
        const bytes=await fs.readFile(clean),desc=entry.files[kind];
        if (bytes.subarray(0,8).toString("hex")!=="89504e470d0a1a0a"||bytes.readUInt32BE(16)!==desc.width||bytes.readUInt32BE(20)!==desc.height) throw new Error("Neplatný export PNG.");
        Object.assign(desc,{bytes:bytes.length,sha256:hash(bytes)});
        writes.set(desc.path,bytes);
      }
      const thumb=path.join(tmp,"preview.webp");
      execFileSync("convert",[path.join(tmp,"instagram.png"),"-resize","360x450!","-quality","83","-strip",thumb],{stdio:"pipe"});
      const bytes=await fs.readFile(thumb),desc=entry.files.preview;
      Object.assign(desc,{bytes:bytes.length,sha256:hash(bytes)});writes.set(desc.path,bytes);
    }
  } finally {await fs.rm(tmp,{recursive:true,force:true});}
}
writes.set(MANIFEST,Buffer.from(JSON.stringify(expected,null,2)+"\n"));
for (const [file,value] of writes) {
  if ((await read(file).catch(()=>null))?.equals(value)) continue;
  await fs.mkdir(path.dirname(path.join(ROOT,file)),{recursive:true});
  await fs.writeFile(path.join(ROOT,file),value);
}
for (const file of stale) await fs.unlink(path.join(ROOT,file));
console.log("Výsledkové grafiky: "+days.length+" hotových dvojzápasů, "+pending.length+" dnů čeká na druhý zápis, nově vykresleno "+jobs.length+".");
