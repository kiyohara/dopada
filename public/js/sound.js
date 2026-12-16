// 星の航路。ゲームの時計とは独立し、次の一打を音楽の拍に待たせない。
(() => {
  "use strict";
  const tick = 60 / 132 / 4;
  const limit = 24;
  const live = new Set();
  let audio, output, waves, timer, next, step, level;
  let enabled = false, playing = false, finished = false, unlocked = false;
  let finale, lastHit, lastMiss;

  // ニ短調の四小節を二度。後半は同じ出発点から一段上へ抜ける。
  // ベース、内声、主旋律 [16分音符での位置, MIDI, 長さ]。
  const bars = [
    [38,[53,57,64],[[0,74,3],[3,69,2],[6,72,3],[10,76,3],[14,77,3]]],
    [34,[53,57,62],[[2,74,4],[7,72,2],[10,69,5]]],
    [41,[57,60,67],[[0,69,3],[3,72,3],[6,79,4],[12,77,4]]],
    [36,[55,62,64],[[0,76,4],[6,72,3],[11,67,2],[14,69,2]]],
    [38,[53,57,64],[[0,74,3],[3,69,2],[6,72,3],[10,76,3],[14,81,4]]],
    [34,[53,57,62],[[3,77,3],[7,74,2],[10,72,5]]],
    [31,[53,58,62],[[0,70,4],[5,74,3],[8,79,3],[12,77,3]]],
    [33,[55,61,64],[[0,76,4],[5,73,2],[8,69,5]]]
  ];

  function open() {
    if (!audio || audio.state === "closed") {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return false;
      if (audio) silence();
      audio = new Context();
      // 穏やかな飽和。連打や同時発音でも出力を ±0.56 に制限。
      output = audio.createWaveShaper();
      output.curve = Float32Array.from({length:2049}, (_,i) => .56 * Math.tanh((i-1024)/640));
      output.connect(audio.destination);
      const wave = partials => audio.createPeriodicWave(new Float32Array(partials.length),Float32Array.from(partials));
      waves = {
        glass:wave([0,1,.17,.04,0,.095,0,.05]),
        sail:wave([0,1,.42,.22,.12,.08,.025,.04]),
        drive:wave([0,1,.63,.25,.18,0,.09])
      };
    }
    // iPadでの初回操作と割り込み後の操作で同期的に再開を要求する。
    if (audio.state !== "running") {
      // 割り込み中は時計が止まる。古い打鍵を再開時にまとめて鳴らさない。
      if (!finished) silence();
      audio.resume().catch(() => {});
    }
    return true;
  }

  function cut(v) {
    live.delete(v);
    v.osc.onended = null;
    v.osc.disconnect();
    try { v.osc.stop(); } catch { /* 終了済みの音源 */ }
  }
  function silence() {
    clearInterval(timer);
    timer = null;
    for (const v of live) cut(v);
    lastHit = lastMiss = -Infinity;
  }

  // 予約分を含めて上限を設ける。速い入力では古い打鍵の余韻から譲る。
  function note(at, pitch, length, peak, timbre = "glass", pan = 0, attack = .004, sweep = 0, hold = 0) {
    if (live.size >= limit) {
      const now = audio.currentTime;
      let first = null;
      for (const v of live) {
        if (v.start > now-.045) continue;
        if (!first || v.end < first.end) first = v;
      }
      cut(first || live.values().next().value);
    }
    const osc = audio.createOscillator(), env = audio.createGain();
    const hz = 440 * 2 ** ((pitch-69)/12);
    if (timbre !== "sine") osc.setPeriodicWave(waves[timbre]);
    osc.frequency.setValueAtTime(hz * 2 ** (sweep/12),at);
    if (sweep) osc.frequency.exponentialRampToValueAtTime(hz,at + Math.min(.085,length/2));
    env.gain.setValueAtTime(0,at);
    env.gain.linearRampToValueAtTime(peak,at + attack);
    if (hold) env.gain.linearRampToValueAtTime(peak*.58,at + length*hold);
    env.gain.exponentialRampToValueAtTime(.0001,at + length);
    osc.connect(env);
    if (pan && audio.createStereoPanner) {
      const space = audio.createStereoPanner();
      space.pan.value = pan;
      env.connect(space).connect(output);
    } else env.connect(output);
    const voice = {osc, start:at, end:at+length};
    live.add(voice);
    osc.onended = () => live.delete(voice);
    osc.start(at);
    osc.stop(voice.end);
  }

  // 低音は中央。高い打鍵音の居場所を残し、反射音と分散和音は左右へ。
  function orbit(t, n) {
    const [bass, chord, melody] = bars[Math.floor(n/16)%bars.length];
    const s = n%16, wide = level === 5;
    if (!s) {
      note(t,chord[0],2.25,.038,"sine",-.55,.32,0,.65);
      note(t,chord[2],2.5,.03,"glass",.55,.44,0,.58);
      if (level >= 3) note(t,chord[1],2.1,.035,"sail",.24,.23,0,.66);
    }
    if (level < 3 && s === 9) note(t,chord[1]+12,1.18,.023,"glass",-.36,.065);
    if (level >= 2 && (s === 0 || s === 10 || (level >= 4 && s%4 === 0))) {
      note(t,bass,.57,.078,"drive",0,.012,0,wide ? .45 : .2);
      if (level >= 4) note(t,33,.21,.092,"sine",0,.003,21);
    }
    if (level >= 3 && (s%4 === 2 || (level >= 4 && s%2 === 0) || wide)) {
      const index = [0,2,1,2,0,1,2,1][s%8];
      note(t,chord[index] + (wide && s%4 === 3 ? 12 : 0),.26,
        s%2 ? .025 : .036,"glass",s%4 < 2 ? -.66 : .66);
      if (wide && s%4 === 2) note(t,bass+12,.25,.055,"drive");
    }
    if (level >= 3) {
      for (const [offset,pitch,beats] of melody) {
        if (s !== offset || (level === 3 && beats < 3)) continue;
        const length = (beats+2)*tick;
        note(t,pitch,length,wide ? .077 : .055,level === 3 ? "glass" : "sail",-.19,.016,0,wide ? .6 : .22);
        if (wide) {
          note(t,pitch-12+.07,length,.058,"drive",.47,.018,0,.57);
          note(t+3*tick,pitch,.41,.026,"glass",.67);
        }
      }
    }
  }

  function schedule() {
    if (!playing || !enabled || document.hidden) return silence();
    if (audio.state !== "running") return;
    const now = audio.currentTime;
    // 描画が詰まったら、過去の音をまとめて鳴らさず次の拍へ進む。
    if (step === 0 && next < now) next = now;
    if (next < now) {
      const skipped = Math.ceil((now-next)/tick);
      next += skipped*tick;
      step += skipped;
    }
    while (next < now + .135) {
      orbit(next,step++);
      next += tick;
    }
  }
  function begin() {
    silence();
    next = audio.currentTime + .022;
    step = 0;
    schedule();
    timer = setInterval(() => {
      try { schedule(); } catch { silence(); }
    },55);
  }

  function strike(t, data) {
    const dense = t-lastHit < .095;
    lastHit = t;
    const pitch = [74,77,81,84,79,81][(data.count || 0)%6];
    // 打鍵の芯は即時。コンボは時間を計らず、受け取った連続正解数だけで鳴らす。
    note(t,pitch,.145,dense ? .078 : .124,"glass",0,.002,1);
    const combo = data.combo || 0;
    const accent = combo > 0 && combo%5 === 0;
    if (accent || (combo >= 3 && !dense && !data.up && !data.word)) {
      // 連続するほど低い共鳴が上がり、5打ごとに一瞬だけ上のオクターブへ。
      const tone = [50,53,57,60,62,65,69][Math.min(6,Math.floor(combo/5))];
      if (accent) note(t+.019,tone+12,.19,dense ? .035 : .063,"glass",-.24);
      else note(t,tone,.115,.036,"sine");
    }
    // 語の完成は従来と同じ3音枠。3文字は上昇、想起は高い音からの応答。
    if (data.word && data.romaji === 18) {
      note(t,62,.32,.078,"sail",-.38);
      note(t+.055,69,.24,.071,"glass");
      note(t+.11,86,.33,.064,"glass",.38);
    } else if (data.word && (data.romaji === 19 || data.romaji === 20)) {
      note(t,86,.23,.067,"sine",.38);
      note(t+.048,81,.24,.061,"glass");
      note(t+.096,74,.37,.073,"sail",-.38);
    } else {
      if (data.kana || data.word) note(t+.038,86,.24,.064,"sine",.23);
      if (data.word) {
        note(t,62,.49,.084,"sail",-.33);
        note(t+.088,81,.46,.061,"glass",.5);
      }
    }
    if (data.up) {
      note(t,38,.38,.115,"drive",0,.006,12);
      [69,72,76,81].slice(0,level).forEach((p,i) =>
        note(t+.06+i*.057,p,.48,.067,"sail",i*.32-.48));
      if (level === 5) {
        note(t+.21,86,.91,.054,"glass",.63);
        note(t+.21,50,1.05,.091,"drive",-.35,.032,0,.46);
        note(t+.21,69,1.22,.059,"sail",.41,.07,0,.51);
      }
    }
  }

  function finish(t, data) {
    // 打鍵の直後に一瞬空け、短調の旅から長調の祝奏へ解決。
    note(t,81,.083,.134,"glass",0,.002,3);
    note(t,40,.093,.097,"drive",0,.003,18);
    // MAXの短い返しは最後の打鍵内に収め、語・昇格の音を重ねない。
    if (data.drive > 0 && (data.boss ? data.count : data.drive) === data.total) note(t+.026,90,.065,.081,"glass",.21,.002);
    const down = t+.225;
    [38,57,62,66].forEach((p,i) => note(down,p,1.65,i ? .06 : .134,
      i ? "sail" : "drive",i ? (i-2)*.48 : 0,.018,0,.42));
    [74,69,73,76,81,86].forEach((p,i) => {
      const at = down + [0,.12,.24,.36,.56,.91][i];
      note(at,p,i === 5 ? 1.65 : .53,.1,"glass",i%2 ? .28 : -.28);
      note(at+.19,p-12,.74,.037,"sail",i%2 ? -.61 : .61);
    });
    note(down+.91,50,1.72,.106,"drive",0,.021,0,.24);
    note(down+.91,66,1.68,.063,"sine",-.41,.034,0,.34);
  }

  function cue(type, data) {
    if (type === "disable") enabled = false;
    if (type === "stop" || type === "start") {
      finished = unlocked = false;
      finale = null;
      playing = type === "start";
      silence();
    }
    if (type === "pause") playing = false;
    if (type === "resume" && !finished) playing = data.active !== false;
    if (type === "enable") {
      enabled = true;
      if (data.active != null) playing = data.active && !finished;
    }
    if (type === "finish") {
      if (finished) return;
      finished = true;
      playing = false;
      silence();
    }
    if (data.level >= 1 && data.level <= 5) level = data.level;
    else if (type === "start" || !level) level = 1;
    if (!enabled || document.hidden || ["pause","stop","disable"].includes(type)) return silence();
    if ((type === "hit" || type === "miss" || type === "resume") && !playing) return;
    if (!open()) return;
    const t = audio.currentTime;
    if (playing && !timer) begin();
    switch (type) {
      case "enable":
        if (!playing) note(t,74,.25,.074);
        break;
      case "start":
        note(t,62,.64,.064,"glass",-.33);
        note(t+.13,69,.73,.049,"glass",.33);
        break;
      case "hit":
        strike(t,data);
        break;
      case "miss":
        if (t-lastMiss >= .12) note(t,52,.087,.048,"sine",0,.005,4);
        lastMiss = t;
        break;
      case "finish":
        finale = t;
        finish(t,data);
        break;
      case "unlock":
        if (finished && finale != null && !unlocked) {
          unlocked = true;
          [81,85,90].forEach((p,i) => note(Math.max(t,finale+1.29)+.085*i,p,.96,.048,"glass",.6-i*.6));
        }
        break;
      case "travel":
        note(t,64,.31,.045,"sine",-.38,.022,-7);
        note(t+.094,data.opened ? 81 : 74,.39,.044,"glass",.38);
        break;
    }
  }

  window.dopadaSound = (type, data = {}) => {
    try { cue(type,data); } catch { silence(); }
  };
  document.addEventListener("visibilitychange",() => { if (document.hidden) silence(); });
  window.addEventListener("pagehide",silence);
})();
