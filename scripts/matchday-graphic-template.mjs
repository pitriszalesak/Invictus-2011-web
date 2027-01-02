/* The approved black/gold layout; factual text and original crests stay separate from the background. */
export function renderResultGraphic(data, {background:bg, logos}, story=false) {
const e = x => String(x).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const C = {gold:"#d4b568",light:"#ead79e",white:"#f5f2e9",muted:"#afa89b",dark:"#11100d"};
function text(x,y,value,size=24,color=C.white,weight=400,anchor="start",family="Jost",tracking=0){
 return '<text x="'+x+'" y="'+y+'" font-family="'+family+'" font-size="'+size+'" fill="'+color+'" font-weight="'+weight+'" text-anchor="'+anchor+'" letter-spacing="'+tracking+'">'+e(value)+'</text>';
}
const line = (x1,y1,x2,y2,opacity=.4) => '<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" stroke="'+C.gold+'" stroke-opacity="'+opacity+'"/>';
function crest(id,cx,cy,unknown=false){
 if(unknown) return '<circle cx="'+cx+'" cy="'+cy+'" r="51" fill="#15130f" stroke="#76613c" stroke-dasharray="4 7" stroke-width="1.5"/>'+text(cx,cy+18,"?",50,C.gold,400,"middle","Barlow Condensed");
 const href = logos[id]; if(!href) throw new Error("Missing exact club crest: "+id);
 const w = id==="invictus-2011"?145:110;
 const h = id==="invictus-2011"?107:110;
 return '<image href="'+href+'" x="'+(cx-w/2)+'" y="'+(cy-h/2)+'" width="'+w+'" height="'+h+'" preserveAspectRatio="xMidYMid meet"/>';
}
function teamLabel(team,cx,y,template=false,index=1){
 let labels=team.id==="invictus-2011"?["INVICTUS","2011"]:team.id==="tdk-havirov"?["TDK","HAVÍŘOV"]:team.id==="slovan-havirov"?["SLOVAN","HAVÍŘOV"]:["SOUPEŘ "+String(index).padStart(2,"0"),"JMÉNO KLUBU"];
 if (team.id!=="invictus-2011" && team.id!=="tdk-havirov" && team.id!=="slovan-havirov" && !template) {
  const words=team.name.toLocaleUpperCase("cs-CZ").trim().split(/\s+/);
  labels=words.length>1?[words.slice(0,-1).join(" "),words.at(-1)]:[words[0],""];
 }
 return text(cx,y,labels[0],labels[0].length>14?28:36,template?C.muted:C.white,700,"middle","Barlow Condensed",.8)
 +text(cx,y+27,labels[1],team.id==="invictus-2011"?23:20,template?"#847c6e":C.muted,team.id==="invictus-2011"?700:400,"middle","Jost",2);
}
function panel(y,height,match,index,upcoming){
 const extra=height-300, l={id:"invictus-2011",name:data.club}, r={id:match.opponentId || "fixture-"+index,name:match.opponent};
 const home=upcoming?(match.isHome===false?r:l):match.home, away=upcoming?(match.isHome===false?l:r):match.away;
 const placeholder=upcoming && data.upcoming.template;
 const ownHome=home.id==="invictus-2011";
 const scoreOwn=upcoming?0:match.score[ownHome?"home":"away"],scoreOther=upcoming?0:match.score[ownHome?"away":"home"];
 const win=scoreOwn>scoreOther,draw=scoreOwn===scoreOther;
 const state=upcoming?"HFL":win?"VÝHRA":draw?"REMÍZA":"PORÁŽKA";
 const time=match.time;
 let s='<g><rect x="72" y="'+y+'" width="936" height="'+height+'" fill="url(#panel)" stroke="#776035" stroke-opacity=".52"/>';
 s+='<path d="M72 '+(y+70)+'L72 '+y+'L164 '+y+'" fill="none" stroke="'+C.gold+'" stroke-width="3"/>';
 s+='<path d="M820 '+y+'L1008 '+y+'L1008 '+(y+180)+'Z" fill="#c6a960" opacity=".025"/>';
 s+=text(104,y+37,String(index).padStart(2,"0")+" / "+time,20,C.gold,700,"start","Jost",1.3);
 s+='<rect x="837" y="'+(y+14)+'" width="139" height="32" fill="'+(!upcoming&&win?C.gold:"#0b0b09")+'" stroke="#8c7549" stroke-opacity=".8"/>';
 s+=text(906.5,y+37,state,16,!upcoming&&win?"#11100b":C.light,700,"middle","Jost",1.25);
 s+=line(104,y+57,976,y+57,.2);
 s+=crest(home.id,234,y+135+extra/2,!logos[home.id]);
 s+=crest(away.id,846,y+135+extra/2,!logos[away.id]);
 if(upcoming){s+=text(540,y+171+extra/2,"VS",76,C.light,700,"middle","Barlow Condensed",2);}
 else {
  s+=text(500,y+181+extra/2,match.score.home,124,ownHome?C.light:C.white,700,"end","Barlow Condensed");
  s+=text(540,y+171+extra/2,":",98,"#9d8451",400,"middle","Barlow Condensed");
  s+=text(580,y+181+extra/2,match.score.away,124,ownHome?C.white:C.light,700,"start","Barlow Condensed");
 }
 s+=teamLabel(home,234,y+220+extra/2,placeholder && home.id!=="invictus-2011",index);
 s+=teamLabel(away,846,y+220+extra/2,placeholder && away.id!=="invictus-2011",index);
 s+=line(104,y+263+extra,976,y+263+extra,.2);
 const scorer=upcoming?(placeholder?"DOPLŇ SOUPEŘE A ČAS UTKÁNÍ":(match.note || "HFL · SEZONA "+data.season)):"BRANKY: "+(match.scorers.length?match.scorers.map(p=>p.name.split(/\s+/).at(-1).toLocaleUpperCase("cs-CZ")+(p.goals>1?" "+p.goals+"×":"")).join(", "):"BEZ VSTŘELENÉ BRANKY");
 s+=text(540,y+286+extra,scorer,scorer.length>85?13:scorer.length>65?15:18,upcoming?"#978e7e":C.muted,400,"middle","Jost",.6);
 return s+"</g>";
}
function document(mode,story){
 const upcoming=mode==="upcoming";
 const h=story?1920:1350;
 const p=story?{brand:190,kicker:352,title:506,meta:555,card:[620,1005],height:330,slab:1410,slabH:118,line:1625,footer:1670}:{brand:60,kicker:204,title:350,meta:403,card:[458,788],height:300,slab:1123,slabH:102,line:1255,footer:1290};
 const info=upcoming?data.upcoming:data.results;
 let s='<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1080" height="'+h+'" viewBox="0 0 1080 '+h+'">';
 s+='<title>'+e(upcoming?"Invictus 2011 – šablona pozvánky na dva zápasy":"Invictus 2011 – výsledky "+data.results.date)+'</title>';
 s+='<defs><linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#f0dda0"/><stop offset="1" stop-color="#b39245"/></linearGradient><linearGradient id="panel" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#171611" stop-opacity=".96"/><stop offset="1" stop-color="#0a0a09" stop-opacity=".94"/></linearGradient><linearGradient id="veil" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#000" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".32"/></linearGradient></defs>';
 s+='<image href="'+bg+'" width="1080" height="'+h+'" preserveAspectRatio="xMidYMid slice"/><rect width="1080" height="'+h+'" fill="url(#veil)"/>';
 s+='<rect x="28" y="28" width="1024" height="'+(h-56)+'" fill="none" stroke="#b49246" stroke-opacity=".22"/>';
 s+='<image href="'+logos["invictus-2011"]+'" x="72" y="'+p.brand+'" width="121" height="89" preserveAspectRatio="xMidYMid meet"/>';
 s+=text(218,p.brand+42,"INVICTUS",37,C.white,700,"start","Jost",3.3)+text(474,p.brand+42,"2011",37,C.light,700,"start","Jost",3.3);
 s+=text(220,p.brand+74,"FUTSALOVÝ KLUB · HAVÍŘOV",15,C.muted,400,"start","Jost",2);
 s+='<rect x="890" y="'+(p.brand+5)+'" width="118" height="70" fill="'+C.gold+'"/>';
 s+=text(949,p.brand+34,"HFL",23,"#12110b",700,"middle","Jost",2)+text(949,p.brand+59,data.season,16,"#12110b",700,"middle","Jost",.6);
 s+=line(72,p.brand+119,1008,p.brand+119,.58);
 s+=text(72,p.kicker,upcoming?"POZVÁNKA NA DVOJZÁPAS":"DVA ZÁPASY. JEDEN TÝM.",20,C.light,700,"start","Jost",3.4);
 s+=text(67,p.title,upcoming?"PŘÍŠTÍ KOLO":"VÝSLEDKY",story?152:142,"url(#gold)",700,"start","Barlow Condensed",.8);
 s+=text(72,p.meta,info.date,29,C.white,700,"start","Jost",1);
 s+=text(1008,p.meta,data.venue.toLocaleUpperCase("cs-CZ"),19,C.muted,400,"end","Jost",1.1);
 if(info.matches.length!==2)throw new Error("Exactly two games are required.");
 s+=panel(p.card[0],p.height,info.matches[0],1,upcoming);
 s+=panel(p.card[1],p.height,info.matches[1],2,upcoming);
 s+='<rect x="72" y="'+p.slab+'" width="936" height="'+p.slabH+'" fill="'+C.gold+'"/>';
 if(upcoming){
  s+=text(104,p.slab+23,"DVA ZÁPASY. JEDEN TÝM.",15,"#393020",700,"start","Jost",2.5);
  s+=text(103,p.slab+86+(story?6:0),"PŘIJĎ NÁM FANDIT.",57,"#11100b",700,"start","Barlow Condensed",.8);
 }else{
  let wins=0,losses=0,draws=0;
  for(const m of info.matches){const own=m.home.id==="invictus-2011"?"home":"away",other=own==="home"?"away":"home";if(m.score[own]>m.score[other])wins++;else if(m.score[own]<m.score[other])losses++;else draws++;}
  const points=3*wins+draws;
  s+=text(104,p.slab+31,"BODOVÝ ZISK ZA HRACÍ DEN",14,"#393020",700,"start","Jost",1.8);
  const pointLabel=points===1?"BOD":points>=2&&points<=4?"BODY":"BODŮ";
  s+=text(102,p.slab+81+(story?8:0),points+" "+pointLabel,57,"#11100b",700,"start","Barlow Condensed",.8);
  const summary=[wins?`${wins} ${wins===1?'VÝHRA':'VÝHRY'}`:'',draws?`${draws} ${draws===1?'REMÍZA':'REMÍZY'}`:'',losses?`${losses} ${losses===1?'PORÁŽKA':'PORÁŽKY'}`:''].filter(Boolean).join('  ·  ');
  s+=text(976,p.slab+61+(story?10:0),summary,20,"#211b11",700,"end","Jost",.7);
 }
 s+=line(72,p.line,1008,p.line,.3);
 s+=text(72,p.footer,data.handle,18,C.white,700,"start","Jost",.4);
 s+=text(1008,p.footer,data.website,18,C.light,400,"end","Jost",.7);
 if(story) s+=text(540,1740,"AMICITIA · VIRTUS · INVICTUS",14,"#a58c58",400,"middle","Jost",3.2);
 return s+"</svg>";
}

return document("results",story);
}
