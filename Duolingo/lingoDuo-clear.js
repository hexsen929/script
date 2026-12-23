// Original author: Takagivegeta
// Original source: https://github.com/TAKAGIVEGETA/MyScripts/blob/main/lingoDuo/lingoDuo-clear.js
// Compatibility maintenance: https://github.com/hexsen929/script/tree/main/Duolingo

(function () {
  try {
    const input = typeof $argument === "undefined" ? {} : $argument;
    const args = typeof input === "string" ? JSON.parse(input) : (input || {});
    if (args.instant_clear !== true && args.instant_clear !== "true") {
      $done({});
      return;
    }
    const obj = JSON.parse($response.body);
    const type = obj.type;
    const skipTypes = ["SIDE_QUEST_RAMP_UP_PRACTICE", "MATCH_PRACTICE"];
    if (type && !skipTypes.includes(type)) {
      const pools = [
        "challenges",
        "adaptiveChallenges",
        "adaptiveInterleavedChallenges",
        "mistakesReplacementChallenges"
      ];
      pools.forEach(pool => {
        if (obj[pool] && obj[pool].length > 0) obj[pool] = [];
      });
    }
    if (obj.elements && obj.elements.length > 0) obj.elements = [];
    $done({ body: JSON.stringify(obj) });
  } catch (e) {
    $done({});
  }
})();
