// Original author: Takagivegeta
// Original source: https://github.com/TAKAGIVEGETA/MyScripts/blob/main/lingoDuo/lingoDuo-time-modifier.js
// Compatibility maintenance: https://github.com/hexsen929/script/tree/main/Duolingo

(function () {
  try {
    const input = typeof $argument === "undefined" ? {} : $argument;
    const args = typeof input === "string" ? JSON.parse(input) : (input || {});
    if (args.timer_switch !== true && args.timer_switch !== "true") {
      $done({});
      return;
    }
    const obj = JSON.parse($response.body);
    const seconds = parseInt(args.timer_mins, 10) * 60;
    if (!isNaN(seconds) && seconds > 0 && obj.liveOpsChallenges) {
      obj.liveOpsChallenges.forEach(challenge => {
        if (challenge.initialTime) challenge.initialTime = seconds;
        if (challenge.initialLevelTimes) challenge.initialLevelTimes = challenge.initialLevelTimes.map(() => seconds);
        if (challenge.initialSessionTimes) challenge.initialSessionTimes = challenge.initialSessionTimes.map(() => seconds);
      });
    }
    $done({ body: JSON.stringify(obj) });
  } catch (e) {
    $done({});
  }
})();
