/*
 * Jediný zdroj údajů pro zápasové centrum.
 * Po zveřejnění rozpisu stačí doplnit objekt nextMatch; odpočet, mapa
 * a odkazy do kalendáře se na webu aktivují automaticky.
 */
window.MATCH_CENTER_DATA = {
  season: "2026/27",
  updatedAt: "2026-08-15",
  team: {
    name: "Invictus 2011",
    logo: "assets/logo-invictus-2011.webp"
  },
  // CURRENT_HFL_BEGIN
  status: {
    kind: "manual",
    label: "12. místo · HFL",
    text: "6 bodů · 8 zápasů · dodaný přehled"
  },
  // CURRENT_HFL_END
  featuredEvent: {
    completed: true,
    statusLabel: "INVICUP 2026 dokončen",
    statusText: "Joga Bonito vítězem · Invictus druhý",
    start: "2026-08-15T09:20:00+02:00",
    expiresAt: "2026-08-24T00:00:00+02:00",
    kicker: "Konečné pořadí · čtyři týmy",
    title: "INVICUP 2026",
    description: "První ročník vyhrál tým Joga Bonito se sedmi body. Invictus skončil druhý, Slovan Havířov třetí a pořadí uzavřely Ludgeřovice.",
    winner: "Joga Bonito",
    location: "ZŠ Gorkého · Havířov",
    format: "6 zápasů · 26 gólů",
    detailUrl: "invi-cup-2026.html",
    detailLabel: "Výsledky turnaje",
    visual: {
      image: "assets/invicup-2026/pohar-vitez.webp",
      imageAlt: "Pohár pro vítěze prvního ročníku INVICUPU 2026",
      imageWidth: 1152,
      imageHeight: 1536,
      label: "Vítěz · 7 bodů",
      title: "Joga Bonito bere putovní pohár.",
      text: "Čtyři týmy odehrály šest zápasů. Invictus obsadil se ziskem pěti bodů druhé místo.",
      link: "invi-cup-2026.html",
      linkLabel: "Kompletní výsledky →"
    }
  },
  pending: {
    kicker: "Havířovská futsalová liga",
    title: "Termín příštího zápasu ověřujeme",
    description: "Všech osm odehraných utkání sezony 2026/27 najdeš níže i s digitálními zápisy. Termín příštího zápasu doplníme podle zveřejněného rozpisu.",
    officialUrl: "https://www.futsalhavirov.cz/",
    visual: {
      image: "assets/history/vyrocni-logo-invictus-15-let-2026-2027.webp",
      imageAlt: "Výroční logo Invictus 2011 pro sezonu 2026/2027",
      label: "15 let klubu",
      title: "Jedna sezona. Výjimečný znak.",
      text: "Speciální zlaté logo bude klub provázet pouze jubilejním ročníkem 2026/2027.",
      link: "historie.html",
      linkLabel: "Příběh výročního loga →"
    }
  },

  /*
   * Příklad aktivního utkání:
   * nextMatch: {
   *   start: "2026-10-02T21:00:00+02:00",
   *   end: "2026-10-02T21:40:00+02:00",
   *   competition: "Havířovská futsalová liga",
   *   round: "1. kolo",
   *   isHome: true,
   *   opponent: { name: "Soupeř", logo: "assets/teams/souper.png" },
   *   venue: {
   *     name: "Sportovní hala Slavie",
   *     address: "Havířov",
   *     mapUrl: "https://maps.google.com/?q=...",
   *     mapEmbedUrl: "https://www.google.com/maps/embed?..."
   *   },
   *   officialUrl: "https://www.futsalhavirov.cz/",
   *   note: "První utkání jubilejní sezony."
   * }
   */
  nextMatch: null,

  recentResultsTitle: "HFL · sezona 2026/27",
  recentResultsSeason: "2026/27",
  resultsUpdatedAt: "2027-01-02",
  resultsSourceUrl: "sezona-2026-27.html",
  seasonArchiveUrl: "sezona-2026-27.html",
  recentResults: [
    {
      "start": "2026-12-18T22:20:00+01:00",
      "competition": "HFL · základní část",
      "isHome": false,
      "opponent": {
        "id": "slovan-havirov",
        "name": "Slovan Havířov",
        "crestRow": 7
      },
      "invictusScore": 2,
      "opponentScore": 1,
      "detailUrl": "zapasy/2026-12-18-slovan-invictus.html"
    },
    {
      "start": "2026-12-18T21:40:00+01:00",
      "competition": "HFL · základní část",
      "isHome": true,
      "opponent": {
        "id": "tdk-havirov",
        "name": "TDK Havířov",
        "crestRow": 2
      },
      "invictusScore": 2,
      "opponentScore": 5,
      "detailUrl": "zapasy/2026-12-18-invictus-tdk.html"
    },
    {
      "start": "2026-11-28T20:40:00+01:00",
      "competition": "HFL · základní část",
      "isHome": true,
      "opponent": {
        "id": "tinder-surprise",
        "name": "Tinder Surprise",
        "crestRow": 10
      },
      "invictusScore": 0,
      "opponentScore": 4,
      "detailUrl": "zapasy/2026-11-28-invictus-tinder.html"
    },
    {
      "start": "2026-11-28T20:00:00+01:00",
      "competition": "HFL · základní část",
      "isHome": false,
      "opponent": {
        "id": "dynamo-sumbark",
        "name": "DYNAMO Šumbark",
        "crestRow": 3
      },
      "invictusScore": 1,
      "opponentScore": 4,
      "detailUrl": "zapasy/2026-11-28-dynamo-invictus.html"
    },
    {
      "start": "2026-11-21T21:20:00+01:00",
      "competition": "HFL · základní část",
      "isHome": true,
      "opponent": {
        "id": "fk-rapid-havirov",
        "name": "FK Rapid Havířov",
        "crestRow": 9
      },
      "invictusScore": 3,
      "opponentScore": 11,
      "detailUrl": "zapasy/2026-11-21-invictus-rapid.html"
    },
    {
      "start": "2026-11-21T20:40:00+01:00",
      "competition": "HFL · základní část",
      "isHome": false,
      "opponent": {
        "id": "hajduk-sumbark",
        "name": "Hajduk Šumbark",
        "crestRow": 1
      },
      "invictusScore": 0,
      "opponentScore": 3,
      "detailUrl": "zapasy/2026-11-21-hajduk-invictus.html"
    },
    {
      "start": "2026-10-09T22:20:00+02:00",
      "competition": "HFL · základní část",
      "isHome": true,
      "opponent": {
        "id": "real-wonderkids",
        "name": "Real Wonderkids",
        "crestRow": 8
      },
      "invictusScore": 2,
      "opponentScore": 5,
      "detailUrl": "zapasy/2026-10-09-invictus-real-wonderkids.html"
    },
    {
      "start": "2026-10-09T21:00:00+02:00",
      "competition": "HFL · základní část",
      "isHome": false,
      "opponent": {
        "id": "fc-chlebicek",
        "name": "FC Chlebíček",
        "crestRow": 12
      },
      "invictusScore": 4,
      "opponentScore": 0,
      "detailUrl": "zapasy/2026-10-09-chlebicek-invictus.html"
    }
  ]
};
