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
    description: "Průběžnou ligovou tabulku a klubové střelce pro sezonu 2026/27 najdeš níže podle dodaného přehledu. Nové termíny a jednotlivé výsledky doplníme po ověření rozpisu.",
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

  recentResultsTitle: "Archiv · sezona 2025/26",
  recentResultsSeason: "2025/26",
  resultsUpdatedAt: "2026-07-26",
  resultsSourceUrl: "https://www.futsalhavirov.cz/klub/invictus-2011/",
  seasonArchiveUrl: "havirovska-liga.html",
  recentResults: [
    {
      start: "2026-04-03T22:20:00+02:00",
      competition: "HFL · skupina o udržení",
      isHome: true,
      opponent: {
        name: "Slovan Havířov",
        logo: "assets/teams/slovan-havirov.png"
      },
      invictusScore: 3,
      opponentScore: 2,
      note: "Ligovou sezonu uzavřel Invictus domácím vítězstvím nad Slovanem Havířov."
    },
    {
      start: "2026-04-03T21:00:00+02:00",
      competition: "HFL · skupina o udržení",
      isHome: false,
      opponent: {
        name: "Tinder Surprise",
        logo: "assets/teams/tinder-surprise.png"
      },
      invictusScore: 4,
      opponentScore: 6
    },
    {
      start: "2026-03-27T22:20:00+01:00",
      competition: "HFL · skupina o udržení",
      isHome: true,
      opponent: {
        name: "FK Slavoj Houfnice",
        logo: "assets/teams/fk-slavoj-houfnice.png"
      },
      invictusScore: 1,
      opponentScore: 3
    },
    {
      start: "2026-03-27T21:00:00+01:00",
      competition: "HFL · skupina o udržení",
      isHome: false,
      opponent: {
        name: "DYNAMO Šumbark",
        logo: "assets/teams/dynamo-sumbark.png"
      },
      invictusScore: 2,
      opponentScore: 1
    },
    {
      start: "2026-03-01T09:40:00+01:00",
      competition: "HFL · skupina o udržení",
      isHome: true,
      opponent: {
        name: "FO3 Havířov",
        logo: "assets/teams/fo3-havirov.png"
      },
      invictusScore: 0,
      opponentScore: 4
    }
  ]
};
