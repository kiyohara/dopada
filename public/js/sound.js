// 拍を刻む伴奏と打鍵に即応するベルは別の音源で鳴らす。
(() => {
  "use strict";
  const {PI, cos, exp, min, max, abs, sqrt, tanh} = Math;
  const rate = 24000, block = rate/16, tick = block/rate; // 120 BPM の32分音符
  const tau = 2*PI, hz = n => 440*2**((n-69)/12);
  const live = new Set(), bells = new Map();
  const tide = window.dopadaTide;
  const score = window.dopadaScore;
  const techniques = window.dopadaTideSound;
  const lionRank = data => data.levels?.lion ?? (Number.isFinite(data.stars) ? itemLevel("lion",data.stars) : 0);
  const tones = tide?.tones ?? [];
  const comboSteps = [3,7,12,16,40,100];
  // 光剣の振り始めだけを3半音上げ、120msで各コンボの音程へ滑らかに戻す。
  const bladeAttack = Float32Array.from({length:121},(_,i) => 2**((1+cos(PI*i/120))/8));
  const bladeRates = Array.from({length:comboSteps.length+1},(_,step) =>
    bladeAttack.map(rate => rate*2**(step/12)));
  window.dopadaTones = Object.freeze(["classic",...tones]);
  let warnedTone = false;
  let onMap = false, lastArrival, lastVoice;
  let audio, output, timer, next, bar, step, level, ending;
  let enabled = false, playing = false, finished = false, unlocked = false;
  let finale, lastHit, lastMiss;
  let amber = false, world = 2, drive = 1, inFinale = false;
  let nextBlock, finalBlocks, theme, backing, warmup;
  let nightSession, nightOffset = 0;
  const nightPositions = new WeakMap();
  // 世界番号は地図と同じ0始まり。アリーナと指定なしは星の航路。
  function select(data) {
    theme = score && data.music === "orrery" ? "orrery" :
      score && techniques?.night && !data.boss && data.world === 7 && data.music !== "signal" ? "night" :
      score && (data.music === "signal" || (!data.boss && (data.world === 6 || data.world === 7 || data.music === "twin"))) ? "twin" : null;
    world = data.boss ? 2 : data.music === "amber" ? 5 :
      [0,1,2,3,4,5].includes(data.world) ? data.world : 2;
    amber = world === 5 && !!tide?.amber;
  }

  // 多重奏の倍音は同じ正弦波テーブルを参照する。
  const table = Float32Array.from({length:16384}, (_,i) => Math.sin(tau*i/16384));
  const sin = angle => table[(angle*(16384/tau)) & 16383];
  let seed = 24681;
  function noise() {
    seed = Math.imul(seed,1664525)+1013904223 | 0;
    return seed/2147483648;
  }

  function open(keepMusic = false) {
    if (!audio || audio.state === "closed") {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return false;
      silence();
      audio = new Context();
      output = audio.createWaveShaper();
      output.curve = Float32Array.from({length:4097}, (_,i) => {
        const x = (i-2048)/2048;
        return abs(x) < .324 ? x : Math.sign(x)*(.324+.209*tanh((abs(x)-.324)/.209));
      });
      output.connect(audio.destination);
      techniques?.prepare(audio);
      if (score) {
        backing = audio.createGain();
        backing.connect(output);
      }
    }
    if (audio.state !== "running") {
      // 地図の操作や再開直後のキーボの声で、復帰待ちの伴奏を取り消さない。
      if (!finished && !onMap && !keepMusic) silence();
      const context = audio;
      context.resume().catch(() => {
        if (audio === context && audio.state !== "running") silence();
      });
    }
    return true;
  }

  function cut(v) {
    live.delete(v);
    v.node.onended = null;
    v.node.disconnect();
    try { v.node.stop(); } catch { /* 終了済み */ }
  }
  function silence() {
    if (nightSession?.buffer) {
      nightOffset = (nightOffset+audio.currentTime-nightSession.at)%nightSession.buffer.duration;
    }
    nightSession = null;
    tide?.cancel();
    if (warmup != null) clearTimeout(warmup);
    warmup = null;
    if (backing) {
      backing.gain.cancelScheduledValues(audio.currentTime);
      backing.gain.setValueAtTime(1,audio.currentTime);
    }
    clearInterval(timer);
    timer = null;
    nextBlock = null;
    for (const v of live) cut(v);
    parts.length = 0;
    lastHit = lastMiss = -Infinity;
    lastVoice = null;
  }

  function play(buffer, at, bg = false, volume = 1, kind = "", offset = 0, speed = 1, attack = null) {
    // 連打時は伴奏を残し、先に発音した打鍵の余韻を譲る。
    if (live.size >= 24) cut([...live].find(v => !v.bg && (!v.kind || v.kind === "key")) ||
      [...live].find(v => !v.bg) || live.values().next().value);
    const node = audio.createBufferSource();
    node.buffer = buffer;
    if (attack && node.playbackRate?.setValueCurveAtTime) {
      node.playbackRate.value = attack[0];
      node.playbackRate.setValueCurveAtTime(attack,at,.12);
    } else if (speed !== 1 && node.playbackRate) node.playbackRate.value = speed;
    node.loop = kind === "map" || kind === "night";
    const bus = bg && kind !== "map" && backing ? backing : output;
    let gain;
    if (volume === 1 && !node.loop) node.connect(bus);
    else {
      gain = audio.createGain();
      gain.gain.value = volume;
      if (node.loop) {
        gain.gain.setValueAtTime(0,at);
        gain.gain.linearRampToValueAtTime(volume,at+.1);
      } else if (kind === "finalKey") {
        // 長めの打鍵音も、祝奏の直前の静寂には残さない。
        gain.gain.setValueAtTime(volume,at+.105);
        gain.gain.linearRampToValueAtTime(0,at+.211);
      }
      node.connect(gain).connect(bus);
    }
    const v = {node, at, bg, kind, gain:gain?.gain, end:at+buffer.duration/speed};
    live.add(v);
    node.onended = () => live.delete(v);
    node.start(at,offset);
    if (!node.loop) node.stop(v.end);
    return v;
  }

  function stopKind(kind) {
    for (const v of live) if (v.kind === kind) cut(v);
  }
  function nightMusic() {
    if (nightSession) return;
    const session = nightSession = {};
    const current = () => session === nightSession && playing && enabled && !document.hidden;
    techniques.night(audio).then(buffer => {
      if (!current()) return;
      session.at = audio.currentTime;
      session.buffer = buffer;
      play(buffer,session.at,true,.68,"night",nightOffset);
    }).catch(() => {
      if (!current()) return;
      nightSession = null;
      theme = "twin";
      begin(audio.currentTime);
    });
  }
  // 実際に技が開いた瞬間だけ。登場声とは別に、描画前の予熱では鳴らさない。
  window.tideSound = (kind,view) => {
    if (kind === "stop") return stopKind("technique");
    if (!enabled || !techniques || document.hidden || inFinale || audio?.state !== "running") return;
    if (view === "practice") {
      if (!playing) return;
    } else {
      // 結果から開いたショーでも地図曲は始めず、開いている間だけ技音を許可する。
      if (!["show","cinema"].includes(view)) return;
      if (!onMap && !(finished && document.getElementById("cinema")?.open)) return;
    }
    if (kind !== "whale" && kind !== "manta") return;
    try {
      const buffer = techniques.get(audio,kind);
      if ([...live].some(v => v.kind === "technique" && v.node.buffer === buffer && audio.currentTime-v.at < 1.68)) return;
      stopKind("technique");
      play(buffer,audio.currentTime,false,1,"technique");
    } catch { /* 技の音だけ省き、打鍵と伴奏は続ける。 */ }
  };
  function mapMusic() {
    if (!onMap || inFinale || !enabled || document.hidden || !tide || !open()) return;
    for (const v of live) if (v.kind === "map") return;
    tide.map(audio,buffer => {
      if (onMap && enabled && !document.hidden) play(buffer,audio.currentTime,true,.9,"map");
    });
  }
  function speak(voice) {
    if (!tide || !["hello","cheer","win"].includes(voice)) return;
    const t = audio.currentTime;
    if (lastVoice?.name === voice && (t-lastVoice.at < .42 || (finished && voice === "win"))) return;
    lastVoice = {name:voice,at:t};
    stopKind("kiibo");
    const at = voice === "win" && finale != null ? max(t,finale+.32) : t;
    play(tide.get(audio,voice),at,false,.64,"kiibo");
  }

  // 各声部は小節内の発音位置と、次に合成するサンプルの位置だけを持つ。
  const parts = [];
  const bus = () => [new Float32Array(block), new Float32Array(block)];
  const music = bus(), bass = bus(), drum = bus(), impact = bus(), cues = bus();
  const send = new Float32Array(block), pump = new Float32Array(block);
  function voice(track, start, duration, gain, pan, wet, sample) {
    parts.push({track, start:Math.round(start*rate), size:Math.round(duration*rate),
      left:sqrt(1-pan)*gain, right:sqrt(1+pan)*gain, wet:wet*gain, sample});
  }
  function mixParts(queue = parts, frames = block) {
    for (const track of [music,bass,drum,impact,cues]) for (const channel of track) channel.fill(0);
    send.fill(0);
    pump.fill(0);
    let keep = 0;
    for (const part of queue) {
      const {track,start,size,left,right,wet,sample} = part;
      const end = min(frames,start+size);
      for (let i=max(0,start); i<end; i++) {
        const j = i-start;
        const v = sample(j/rate)*min(1,j/17,(size-j)/165);
        if (track === pump) pump[i] = max(pump[i],v);
        else {
          track[0][i] += left*v;
          track[1][i] += right*v;
          send[i] += wet*v;
        }
      }
      part.start -= frames;
      if (part.start+size > 0) queue[keep++] = part;
    }
    queue.length = keep;
  }

  function timbre(n,d,style, offset = 0) {
    const w = hz(n)*tau, bend = offset*w*.045;
    const attacks = {bow:.094,halo:.24,horn:.043,jet:.013,pluck:.003,bell:.0017};
    const attack = min(d*.32,attacks[style]);
    return x => {
      let y = x*w+bend*(1-exp(-x/.045)), u = x/d;
      const a = min(1,x/attack);
      if (style === "bell" || style === "pluck") {
        const e = exp(-5*u);
        return a*e*(sin(y+.85*e*sin(y*(style === "bell" ? 2.009 : 1)))+
          .24*e*sin(y*2.003)+.15*exp(-26*x)*sin(y*(style === "bell" ? 3.71 : 4.02)));
      }
      const rel = min(1,(1-u)*(style === "halo" ? 2.7 : 4.6));
      const env = a*rel*(.83+.17*cos(5*u));
      if (style === "halo") return env*(sin(y+.32*sin(3.8*x))+.24*sin(y*2.003)+.085*sin(3*y));
      const vib = .00185*w/33*sin(33*x)*min(1,4*x);
      y += vib;
      const edge = style === "jet" ? .82*exp(-3*u)+.18 : style === "bow" ? .5 : .6*min(1,x*12);
      let z = sin(y)+edge*(.61*sin(2*y)+.41*sin(3*y)+.28*sin(4*y)+.21*sin(5*y)+.12*sin(6*y)+.08*sin(8*y));
      if (style === "bow") z += .31*sin(1.006*y+.34*sin(4.2*x))+.16*sin(y*3.013);
      if (style === "horn") z = tanh(z*1.5)+.16*sin(y*2.001)+.06*sin(y*5);
      return env*z;
    };
  }

  function tone(t,n,d,g,p,style, wet = .22, offset = 0) {
    voice(music,t,d,g,p,wet,timbre(world===4 ? n+2 : n,d,style,offset));
  }

  function haze(t,notes,d,g, kind = "halo") {
    notes.forEach((n,k) => {
      for (const s of [-1,1]) tone(t+.008*k,n+s*(.035+k*.008),d,g*(1-.04*k),s*(.38+k*.135),kind,.27);
    });
  }

  function line(t,n,d,g) {
    if (world === 4) tone(t,n+12,d*.88,g*.84,0,"bell",.42,-.016);
    else tone(t,n,d,g,0,"jet",.32,-.016);
    for (const s of [-1,1]) tone(t+.008,n+s*.112,d+.031,.3*g,s*.71,"jet",.2);
    tone(t+.375,n,d*.88,.24*g,.62,"pluck",.3);
  }

  function low(t,n,d,g, dirty = 0, glide = 0) {
    const f = hz(world===4 ? n+2 : n)*tau;
    voice(bass,t,d,g,0,.013,x => {
      const y = f*x+glide*f*.062*(1-exp(-x/.062)), h = .42+.29*exp(-x*14);
      const env = min(1,x/.009,(d-x)/min(.1,.4*d))*(.8+.2*exp(-x*7));
      const core = sin(y)+h*sin(2*y)+.31*sin(3*y)+.2*sin(4*y)+.085*sin(5*y);
      const growl = sin(y*3+.65*sin(y*2)+.8*sin(x*20))+.5*sin(y*4.022);
      return env*tanh(core*1.19+dirty*growl)*1.04;
    });
  }

  function air(t,d,g,pan) {
    let f = 0, s = 0;
    voice(drum,t,d,g,pan,.21,x => {
      const n = noise();
      f += .62*(n-f);
      s += .043*(n-s);
      return (f-s)*exp(-4*x/d);
    });
  }

  // 低い胴鳴り、倍音、ビーターを専用の中央バスにまとめる。
  // 裏拍のキックは短く軽く、次の主拍までに低域を開ける。
  function kick(t, g = 1, deep = false, quick = false) {
    const nebula = world === 4;
    const d = deep ? .62 : quick ? .182 : .37;
    const base = nebula ? (deep ? 43 : quick ? 66 : 47) : (deep ? 46 : quick ? 61 : 52);
    const decay = nebula ? (quick ? 19 : deep ? 6.9 : 8.2) : (quick ? 16.8 : deep ? 7.7 : 9.1);
    const weight = g*(quick ? 1.06 : 1.21);
    let tap = 0, body = 0;
    voice(impact,t,d,weight,0,0,x => {
      const fundamental = tau*(base*x+1.22*(1-exp(-x*115))+.87*(1-exp(-x*23)));
      const head = tau*(211*x+.73*(1-exp(-120*x)));
      const env = exp(-decay*x);
      const core = .82*sin(fundamental)+.365*sin(2*fundamental)+.25*sin(3*fundamental)+.17*sin(4*fundamental);
      const knock = exp(-x*48)*(.57*sin(head)+.21*sin(2.02*head));
      const n = noise();
      tap += .42*(n-tap);
      body += .08*(n-body);
      const snap = exp(-240*x)*(.62*(tap-body)+.24*sin(tau*(1380*x+1.9*(1-exp(-220*x)))));
      return env*(tanh(core*1.42)+.23*sin(fundamental))+
        (nebula ? 1.04*knock+.72*snap+.23*env*sin(2*fundamental+.21) : .9*knock+.95*snap);
    });
    const release = nebula ? (quick ? .041 : .101) : (quick ? .048 : .082);
    voice(pump,t,.32,1,0,0,x => min(1,x*480)*exp(-x/release)*min(1,g*1.26));
  }

  // 16分の隙間に金属の粒、フレーズの端だけ32分の短い折り返し。
  function ticks(t,level,side) {
    let hi = 0, lo = 0;
    voice(drum,t,.073,level,side,.09,x => {
      const n = noise();
      hi += .51*(n-hi);
      lo += .24*(n-lo);
      return exp(-66*x)*((hi-lo)*1.68+.18*sin(tau*3793*x)+.11*sin(tau*5248*x));
    });
  }

  function rapid(t,g) {
    kick(t,g,false,true);
  }

  function rush(bar) {
    const peak = bar >= 10;
    const wrap = bar === 13 || bar === 9;
    const beats = wrap ? 3 : 4;
    for (let b = 0;b<beats;b++) {
      const at = b*.5, strength = peak ? 1 : .78;
      if (peak || b%2 === 1 || bar === 9) rapid(at+.25,strength*(b%2 ? .80 : .70));
      if (peak || b%2 === 0) rim(at+.25,strength*.102,-.32);
      for (const [i,offset] of [.125,.25,.375].entries()) {
        ticks(at+offset,strength*[.135,.095,.185][i],i === 0 ? -.53 : .47);
      }
      if ((b === 3 || wrap && b === 2) && bar !== 7) {
        for (const offset of [.1875,.3125,.4375]) ticks(at+offset,.102,-.32);
      }
    }
    if (wrap) {
      for (const [i,offset] of [1.5,1.625,1.75].entries()) rapid(offset,.51+.084*i);
    }
  }

  function rim(t,g, p = 0) {
    voice(drum,t,.195,g,p,.28,x => exp(-x*28)*(sin(tau*(192*x+.48*(1-exp(-x*120))))+.32*sin(tau*344*x)));
    for (const delay of [0,.009,.017]) air(t+delay,.14+delay*2,g*.98,p+.09*(delay>0 ? 1 : -1));
  }

  function hat(t,g, p = .2, d = .073) {
    let old = 0;
    voice(drum,t,d,g,p,.05,x => {
      const v = noise(), z = v-old;
      old = v;
      return exp(-x*5/d)*(.54*z+.19*sin(tau*8312*x)+.17*sin(tau*5793*x));
    });
  }

  function tom(t,n,g, p = 0) {
    const f = hz(world===4 ? n+2 : n);
    voice(drum,t,.64,g,p,.35,x => {
      const y = tau*(f*x+.48*(1-exp(-x*65)));
      return exp(-7.6*x)*(sin(y)+.39*sin(y*1.512)+.28*sin(y*2.052)+.2*noise()*exp(-110*x));
    });
  }

  function sweep(t,d,g, rev = false, p = 0) {
    let slow = 0, fast = 0;
    voice(drum,t,d,g,p,.37,x => {
      const u = rev ? x/d : 1-x/d, n = noise();
      fast += (.033+.48*u*u)*(n-fast);
      slow += .027*(n-slow);
      return (fast-slow)*u**1.7;
    });
  }

  function beast(t,power) {
    const d = power ? 1.17 : .97;
    voice(cues,t,d,power ? .32 : .295,0,.17,x => {
      const p = tau*(40*x+4.75*(1-exp(-14*x))+.12*sin(19*x));
      return min(1,x*64)*exp(-x*3.8)*(tanh(1.8*sin(p)+.72*sin(2*p)+.61*sin(3*p+1.9*sin(39*x))+.4*sin(5.023*p)));
    });
    for (const side of [-1,1]) {
      let filter = 0;
      voice(cues,t+.038,d,.103,side*.58,.22,x => {
        const y = tau*(73*x+5.3*(1-exp(-7*x))+.23*sin(34*x))+side*.05;
        filter += .19*(noise()-filter);
        return min(1,x*22)*exp(-3.62*x)*(filter*1.32+sin(2*y+2.5*filter)+.36*sin(4*y+sin(y*1.46)));
      });
    }
    sweep(t+.016,.88,.16,false,.24);
  }

  // 仲間は小節途中でも登場する。曲の区間が変わるときも同じ声を一度だけ鳴らす。
  function companion(t,data,opening) {
    const {arrival,stars,encore} = data;
    // 通常音と代替音で、録画を含めて映像と同じ編成を使う。
    if (!arrival || !Number.isFinite(stars) || !drivePartners(stars).includes(arrival)) return;
    // 天冠は飛龍の進化音を維持する。技と打鍵の音量は動かさない。
    if (backing && window.dopadaSamples && techniques?.clip) {
      if (arrival === lastArrival && !encore) return;
      if (arrival === "lion" && !lionRank(data)) return;
      const voice = arrival === "crown" ? tide?.get(audio,arrival) : techniques.clip(audio,arrival);
      if (voice) {
        lastArrival = arrival;
        stopKind("partner");
        const at = max(t,audio.currentTime), gain = backing.gain, before = gain.value;
        gain.cancelScheduledValues(at);
        gain.setValueAtTime(before,at);
        gain.linearRampToValueAtTime(.42,at+.05);
        gain.setValueAtTime(.42,at+max(.12,voice.duration-.12));
        gain.linearRampToValueAtTime(1,at+voice.duration+.2);
        const loud = arrival === "lion" && lionRank(data) >= 4;
        play(voice,at,false,arrival === "crown" ? 1.24 : loud ? .98 : .88,"partner");
        return;
      }
    }
    if (arrival === "lion") {
      const rank = lionRank(data);
      if (!score || !rank || (arrival === lastArrival && !encore)) return;
      lastArrival = arrival;
      stopKind("partner");
      const voice = score.get(audio,"lion");
      const at = max(t,audio.currentTime), eclipse = rank >= 4;
      // 咆哮だけを手前に出す。キー、正誤、コンボの音量は保つ。
      const gain = backing.gain;
      gain.cancelScheduledValues(at);
      gain.setValueAtTime(1,at);
      gain.linearRampToValueAtTime(eclipse ? .44 : .55,at+.25);
      gain.setValueAtTime(eclipse ? .44 : .55,at+1.73);
      gain.linearRampToValueAtTime(1,at+2.59);
      play(voice,at,false,eclipse ? 1.19 : 1,"partner");
      return;
    }
    if (tide) {
      if (arrival === lastArrival && !encore) return;
      lastArrival = arrival;
      stopKind("partner");
      play(tide.get(audio,arrival),t,false,.74,"partner");
      return;
    }
    // 追加音源が読み込めないときだけ、従来の登場音を使う。
    const first = parts.length;
    if (arrival === "dragon") beast(0,false);
    else if (arrival === "crown") beast(0,true);
    else if (arrival === "whale" || arrival === "manta") {
      // マンタにはクジラと共通の風だけを使う。
      if (arrival === "whale") for (const side of [-1,1]) {
        voice(cues,0,1.65,.077,side*.51,.51,x =>
          sin(tau*(237*x+41*x*x)+side*.03*x)*sin(PI*x/1.65)**2);
      }
      sweep(0,1.2,.132,false,-.32);
    } else return;
    if (opening) return;
    const size = Math.round((next-t)*rate);
    if (size <= 0) return;
    const layers = parts.splice(first);
    const buffer = audio.createBuffer(2,size,rate);
    for (let offset=0; offset<size; offset += block) {
      const frames = min(block,size-offset);
      mixParts(layers,frames);
      for (let ch=0; ch<2; ch++) {
        const out = buffer.getChannelData(ch);
        for (let i=0; i<frames; i++) out[offset+i] = .372*cues[ch][i]+.332*drum[ch][i];
      }
    }
    parts.push(...layers);
    play(buffer,t);
  }

  // 和音は最低音と四つの内声。主旋律は小節ごとの [16分音符位置, MIDI, 秒数]。
  const D = [38,53,57,60,64], Bb = [34,53,57,62,65], F = [41,53,57,60,67];
  const C = [36,55,60,62,64], G = [31,53,58,62,69], A = [33,52,55,61,64];
  const chords = [D,Bb,D,C,Bb,C,D,D,G,A,Bb,C,D,F];
  const melody = [
    [],
    [],
    [[2,62,0.4], [5,65,0.28], [7,69,0.57], [13,64,0.31]],
    [[2,67,0.32], [5,64,0.32], [8,60,0.58]],
    [[0,74,0.51], [3,77,0.36], [6,81,0.62], [12,79,0.31], [14,77,0.28]],
    [[0,76,0.49], [4,72,0.35], [7,76,0.35], [10,79,0.69]],
    [[0,77,0.68], [6,74,0.6]],
    [[3,69,0.41], [6,72,0.35], [8,74,0.41], [11,77,0.52]],
    [[0,79,0.52], [4,77,0.3], [7,74,0.48], [12,70,0.57]],
    [[0,69,0.41], [3,73,0.36], [6,76,0.53]],
    [[0,74,0.43], [3,77,0.41], [6,81,0.71], [12,84,0.44]],
    [[0,81,0.3], [2,79,0.55], [7,76,0.32], [10,79,0.71]],
    [[0,81,0.58], [5,77,0.37], [8,74,0.47], [12,76,0.36]],
    [[0,77,0.37], [3,81,0.43], [6,84,0.61]],
  ];

  function arrange(b) {
    const [root,...notes] = chords[b];
    const run = b >= 4, peak = b >= 10, breaks = [6,9,13].includes(b);
    haze(0,notes,2.25,b<2 ? .025 : peak ? .032 : .026);
    if (b<2) {
      if (world === 4) {
        tone(.17,notes[1],1.47,.11,-.34,"bow",.41);
        tone(.92,notes[3]+12,.81,.072,.43,"pluck",.25);
      }
      low(.11,root,1.57,.14,0,.07);
      for (const [j,m] of [[0,1],[3,3],[6,2],[9,0],[11,2]]) {
        const n = notes[m]+12;
        tone(.125*j,n,.79,.121,j%2 ? .44 : -.52,"bell",.57);
        tone(.125*j+.375,n,.72,.045,j%2 ? -.65 : .54,"bell",.46);
      }
      if (b === 1) {
        kick(1,.37);
        kick(1.5,.49);
        sweep(.88,1.12,.178,true);
      }
      return;
    }
    for (let j = 0;j<16;j++) {
      if (breaks && j >= 12) break;
      const at = j*.125, beat = j%4;
      if (beat === 0 && (run || j === 0 || j === 8)) kick(at,peak ? .98 : run ? .84 : .63);
      if (j%8 === 4) rim(at,peak ? .131 : .114);
      if (beat === 2) hat(at,peak ? .103 : .096,-.16,.142);
      if (run && j%2 === 1) hat(at,j%4 === 3 ? .069 : .042,j%4 === 3 ? .45 : -.49);
      if (beat === 2 || (run && beat === 1) || (peak && beat === 3)) {
        const octave = beat === 3 || (j === 9 && b%2 === 1);
        const weight = octave ? .174 : peak && beat === 2 ? .145 : .226;
        low(at,root+(octave ? 12 : 0),run ? .121 : .229,weight,peak ? .47 : .24,j === 1 ? .067 : 0);
      }
      if (!beat) low(at+.021,root,.093,.072,.34);
      const m = [0,2,1,3,2,1,3,1][j%8];
      if (run || j%2 === 0) tone(at,notes[m]+(j%4 === 3 ? 12 : 0),.213,j%2 ? .074 : .058,j%2 ? .58 : -.58,"pluck",.22);
      if (run && [2,6,11,14].includes(j)) {
        for (const n of notes.slice(0,3)) tone(at,n,.206,peak ? .056 : .039,.26,"jet",.15);
      }
    }
    if (b >= 7) rush(b);
    if (world === 4 && run) {
      for (const [j,m] of [[1,0],[4,2],[7,1],[10,3],[13,1]]) {
        if (breaks && j>11) break;
        tone(.125*j+.031,notes[m]+12,.164,peak ? .093 : .063,j%2 ? -.37 : .44,"bell",.28);
      }
      for (const j of (peak ? [3,7,11,13,19,23,27,29,31] : [7,15,23,31])) {
        if (!breaks || j<24) ticks(j*.0625,.082,j%4===3 ? .34 : -.32);
      }
      if (peak) for (const [j,n,d] of melody[b]) {
        tone(j*.125+.19,n-12,d+.12,.093,.23,"bow",.27);
      }
    }
    if (breaks) {
      for (let i = 0;i<4;i++) tom(1.5+i*.116,50-3*i,.105+i*.024,.39-i*.26);
      sweep(.83,1.17,.194,true,-.24);
    }
    if ([4,7,10,12].includes(b)) sweep(0,.81,.164,false,.28);
    for (const [beat,n,d] of melody[b]) {
      const at = beat*.125;
      line(at,n,d,b<4 ? .095 : b<10 ? .117 : .148);
      if (peak) tone(at+.01,n-12,d,.082,-.21,"horn",.19);
    }
  }

  function resolve() {
    kick(.255,1,true);
    if (world === 4) for (const [i,n] of [50,57,64,69,73,81].entries()) {
      tone(.26+i*.086,n,1.46,.129,i%2 ? .43 : -.43,"bow",.42);
      tone(1.27+i*.14,n+12,.72,.083,i%2 ? -.48 : .48,"bell",.31);
    }
    low(.255,38,1.84,.235,.23,.19);
    haze(.27,[54,57,61,64],2.74,.048,"bow");
    sweep(.26,1.28,.2);
    for (const [j,n] of [62,69,73,76,81,86].entries()) {
      const at = .27+[0,.13,.26,.39,.68,1.04][j];
      line(at,n,j===5?1.39:.49,.099);
      tone(at+.37,n,.82,.064,.58,"bell",.56);
    }
  }

  // 反射の長さが異なる8本の遅延線で、低音の中央定位を保ったまま左右に広げる。
  const lines = [683,847,939,1081,1239,1347,1479,1685].map(n => new Float32Array(n));
  const echoes = new Float32Array(8);
  const filters = [{},{}];
  let cursor;
  function resetMix() {
    cursor = 0;
    echoes.fill(0);
    for (const line of lines) line.fill(0);
    for (const f of filters) f.hp = f.prev = f.sub = f.hi = 0;
    parts.length = 0;
    seed = 24681;
  }
  function mix() {
    mixParts();
    const buffer = audio.createBuffer(2,block,rate);
    const channels = [buffer.getChannelData(0),buffer.getChannelData(1)];
    for (let i=0; i<block; i++,cursor++) {
      let sum = 0;
      for (let j=0; j<8; j++) {
        const l = lines[j];
        echoes[j] += .72*(l[cursor%l.length]-echoes[j]);
        sum += echoes[j];
      }
      for (let j=0; j<8; j++) {
        const l = lines[j];
        l[cursor%l.length] = send[i]+.807*(sum*.25-echoes[j]);
      }
      const boost = ending || level === 1 ? 1.27 : 1;
      const fade = ending ? min(1,(48-step-i/block)/6) : 1;
      for (let ch=0; ch<2; ch++) {
        const k = ch*2;
        const room = .21*(echoes[k]-echoes[k+1]+echoes[k+4]-echoes[k+5]);
        const wide = .2*(music[ch][i]-music[1-ch][i]);
        const x = (1-.32*pump[i])*(music[ch][i]+room)+(1-.79*pump[i])*1.26*bass[ch][i]
          +drum[ch][i]+1.12*cues[ch][i];
        const f = filters[ch];
        f.hp = .9958*f.hp+x-f.prev;
        f.prev = x;
        f.sub += .024*(f.hp-f.sub);
        f.hi += .96*(f.hp-f.hi);
        const bed = tanh(1.16*(f.hi+.36*f.sub+wide));
        channels[ch][i] = .28635*fade*(boost*bed+impact[ch][i]);
      }
    }
    return buffer;
  }

  // 各段階で同じ区間を反復する。時間だけでは次の展開を先取りしない。
  const sections = [0,2,4,7,10,14];
  function schedule(initial = false, previous) {
    if ((!playing && !ending) || !enabled || document.hidden) return silence();
    if (audio.state !== "running") return;
    const now = audio.currentTime;
    if (next < now) {
      // 長い描画停止を取り戻すために過去の拍を連続再生しない。
      if (ending && now-next > .2) return silence();
      next = now+.008;
    }
    while (next < now+.14) {
      if (nextBlock) {
        const buffer = nextBlock(drive);
        next = max(next,audio.currentTime);
        play(buffer,next,true);
        next += buffer.duration;
        if (ending && --finalBlocks === 0) {
          clearInterval(timer);
          timer = nextBlock = null;
          return;
        }
        if (initial) return;
        continue;
      }
      if (step === 0) {
        if (ending) resolve();
        else arrange(bar);
      }
      const buffer = mix();
      if (previous) {
        // 任意の位置で区間を切り替えても波形に段差を残さない。
        for (let ch=0; ch<2; ch++) {
          const edge = previous.getChannelData(ch)[block-1];
          const out = buffer.getChannelData(ch);
          for (let i=0; i<72; i++) out[i] += edge*(1-i/72);
        }
        previous = null;
      }
      next = max(next,audio.currentTime);
      play(buffer,next,true);
      next += tick;
      step++;
      if (ending && step === 48) {
        clearInterval(timer);
        timer = null;
        parts.length = 0;
        return;
      }
      if (!ending && step === 32) {
        step = 0;
        if (++bar >= sections[level]) bar = sections[level-1];
      }
      // 入力処理中の合成は1ブロックに抑え、以降の先読みはタイマーに任せる。
      if (initial) return;
    }
  }
  function begin(t, promotion) {
    // すでに鳴っている短いブロックは最後まで流し、未発音の予約だけを入れ替える。
    next = t;
    let previous;
    for (const v of live) if (v.bg) {
      if (v.at >= t) cut(v);
      else if (v.at+tick >= next) {
        next = v.at+tick;
        previous = v.node.buffer;
      }
    }
    ending = finished;
    if (theme) {
      nextBlock = score.music(audio,theme);
    } else if (amber) {
      nextBlock = tide.amber(audio);
    } else if (tide?.route && (world === 0 || world === 1 || (world === 3 && !ending))) {
      nextBlock = tide.route(audio,world,ending);
      finalBlocks = 48;
    } else {
      resetMix();
      // 星雲の彼方は各段の第2小節から入り、一周後は頭の小節も鳴らす。
      bar = sections[level-1]+Number(world===4);
      step = 0;
      if (promotion) {
        sweep(0,.61,.091);
        companion(t,promotion,true);
      }
    }
    if (timer == null) timer = setInterval(() => {
      try { schedule(); } catch { silence(); }
    },45);
    schedule(true,previous);
  }

  // 打鍵の短い波形だけを音程ごとに再利用する。キャッシュのキーは譜面内の定数に限定。
  function stamp(t,n,g,p=0,d=.23,pluck=false,kind="",color={}) {
    const {stem="detail",frequency,up,final,rapid} = color;
    const key = [n,p,d,pluck,stem,frequency,up,final,rapid].join("/");
    let buffer = bells.get(key);
    if (!buffer) {
      const size = Math.round(rate*d);
      buffer = audio.createBuffer(2,size,rate);
      const sample = timbre(n,d,pluck ? "pluck" : "bell",pluck ? .12 : 0);
      const l = buffer.getChannelData(0), r = buffer.getChannelData(1);
      for (let i=0; i<size; i++) {
        const v = sample(i/rate)*.372*min(1,i/17,(size-i)/165);
        l[i] = sqrt(1-p)*v;
        r[i] = sqrt(1+p)*v;
      }
      if (tide?.color)
        buffer = tide.color(audio,buffer,stem,{note:n,frequency,up},final,rapid);
      bells.set(key,buffer);
    }
    play(buffer,t,false,g,kind,0,color.speed);
  }
  function fadeBlade(t) {
    for (const v of live) {
      if (!v.blade || v.end <= t+.074) continue;
      v.end = t+.074;
      v.gain.setValueAtTime(v.gain.value,t);
      v.gain.linearRampToValueAtTime(0,v.end);
      v.node.stop(v.end);
    }
  }
  function keySound(t,data,gain,preview=false) {
    const id = data.tone ?? "classic";
    // 録画でも各打の連続正解数だけを参照し、試聴と誤打は基準音にする。
    const combo = preview || data.miss || !Number.isInteger(data.combo) ? 0 : data.combo;
    const step = comboSteps.filter(n => combo >= n).length;
    const speed = 2**(step/12);
    fadeBlade(t);
    if (window.dopadaTones.includes(id)) {
      const clip = techniques?.clip?.(audio,id+(data.miss ? "Soft" : ""));
      if (clip) {
        const blade = id === "blade";
        const voice = play(clip,t,false,.76,preview ? "preview" : "key",0,speed,blade ? bladeRates[step] : null);
        voice.blade = blade;
        return;
      }
    }
    if (data.miss) return stamp(t,52,.112,0,.087,true,preview ? "preview" : "",{stem:"miss"});
    const final = !preview && finished, rapid = !preview && !final && gain < 1;
    const pitch = data.tone == null ? [81,79,86,81,76,79,81,86][((data.count || 1)-1)%8] : 81;
    // 区間内の昇格では拍を戻さず、打鍵の高音を少しずつ前に出す。
    const presence = .8+.2*(data.od?.intensity ?? 1);
    if (tones.includes(data.tone)) {
      const kind = preview ? "preview" : finished ? "finalKey" : "key";
      const keys = [...live].filter(v => v.kind === "key");
      if (kind === "key" && keys.length >= 3) cut(keys[0]);
      const volume = amber && !preview ? .82*gain : .76*gain*presence;
      const variant = final ? "final" : rapid ? "rapid" : "";
      play(tide.get(audio,data.tone,variant),t,false,volume,kind,0,speed);
    } else {
      if (data.tone != null && data.tone !== "classic" && !warnedTone) {
        warnedTone = true;
        console.warn("指定の打鍵音を読み込めないため、クラシックで再生します。");
      }
      const kind = preview ? "preview" : "";
      const color = {stem:"key",final,rapid,speed};
      stamp(t,pitch,.262*gain*presence,0,.148,false,kind,color);
      stamp(t,62,.125*gain,0,.115,true,kind,color);
    }
  }
  function strike(t,data) {
    const gain = t-lastHit < .095 ? .54 : 1;
    lastHit = t;
    keySound(t,data,gain);
    if (amber) {
      if (!finished && data.up) play(tide.get(audio,"amberGear"),t,false,.068*gain);
      return;
    }
    if (finished) {
      if (data.drive > 0 && data.drive === data.total)
        stamp(t+.032,90,.154,.25,.073,false,"",{frequency:1175,final:true});
      return;
    }
    const combo = data.combo || 0;
    const frequency = data.word ? 784 : data.kana ? 1175 : combo ? 587 : 880;
    const color = {frequency,up:!!data.up};
    const high = {...color,frequency:frequency*1.5};
    if (combo && combo%5 === 0) stamp(t+.024,69+min(5,combo/5)*3,.122*gain,-.22,.28,false,"",color);
    else if (combo >= 3 && gain === 1) stamp(t,combo < 10 ? 50 : 57,.042,0,.115,true,"",color);
    if (data.kana || data.word) {
      const notes = !data.word ? [86] : data.romaji === 18 ? [69,81,86] :
        data.romaji >= 19 ? [86,81,74] : [86,81,88];
      notes.forEach((n,i) => stamp(t+[.052,.106,.187][i],n,[.117,.126,.096][i]*gain,
        [.28,-.4,.44][i],[.209,.425,.46][i],false,"",i ? high : color));
    }
    if (data.up) [62,69,76,81].forEach((n,i) => stamp(t+i*.066,n,.106,-.51+i*.34,.46,false,"",i>1 ? high : color));
  }

  function cue(type, data) {
    // 地図曲はタイトルの出入りを通して同じループを使う。
    if (type === "opening") {
      if (enabled && !playing && score && !document.hidden && open(true)) {
        const sound = score.get(audio,"opening");
        play(sound,audio.currentTime,false,1,"opening");
      }
      return;
    }
    if (type === "openingLeave") return stopKind("opening");
    // 成績画面からの復習は基準音のみ。試聴の停止や曲・コンボの制御を通さない。
    if (type === "encore") {
      if (enabled && !document.hidden && !inFinale && open(true))
        keySound(audio.currentTime,data,1,true);
      return;
    }
    if (type === "purchase") {
      if (enabled && onMap && !inFinale && !document.hidden && score && open(true)) {
        stopKind("purchase");
        const sound = score.get(audio,"purchase");
        play(sound,audio.currentTime,false,1,"purchase");
      }
      return;
    }
    // 終幕の表示と発音を分け、消音・非表示から戻っても勝手に鳴らし直さない。
    if (type === "finale") {
      if ((inFinale && !data.restart) || !["clear","perfect"].includes(data.kind)) return;
      inFinale = true;
      playing = false;
      const name = data.kind === "perfect" ? "amberCrown" : "amberFinish";
      if (!data.restart && name === "amberFinish" && [...live].some(v => v.kind === name)) return;
      silence();
      if (enabled && !document.hidden && tide?.amber && open()) {
        const buffer = tide.get(audio,name);
        play(buffer,audio.currentTime,false,1,name);
      }
      return;
    }
    // スキップ後も終景は開いているため、地図曲への復帰は閉じるまで保留する。
    if (type === "finaleSkip") {
      if (inFinale) silence();
      return;
    }
    if (type === "finaleClose") {
      if (!inFinale) return;
      inFinale = false;
      silence();
      return mapMusic();
    }
    if (type === "mapLeave") {
      if (onMap || inFinale) silence();
      onMap = inFinale = false;
      return;
    }
    if (type === "start" || type === "stop") inFinale = false;
    if (inFinale && !["enable","disable","pause"].includes(type)) return;
    if (type === "resume" && onMap && !data.active) return mapMusic();
    if (type === "mapEnter") {
      if (!onMap) {
        silence();
        amber = playing = finished = unlocked = false;
        finale = null;
        onMap = true;
      }
      return mapMusic();
    }
    if (type === "disable") enabled = false;
    if (type === "stop" || type === "start") {
      select(type === "start" ? data : {});
      drive = 1;
      onMap = false;
      lastArrival = null;
      finished = unlocked = false;
      finale = null;
      playing = type === "start";
      silence();
      if (type === "stop" && data.musicToken) nightPositions.set(data.musicToken,nightOffset);
      nightOffset = 0;
    }
    if (type === "resume" && nightPositions.has(data.musicToken)) {
      nightOffset = nightPositions.get(data.musicToken);
      nightPositions.delete(data.musicToken);
    }
    if (type === "pause") playing = false;
    if (type === "resume" && !finished) playing = data.active !== false;
    if (type === "enable") {
      enabled = true;
      if (inFinale) return;
      if (data.active != null) playing = data.active && !finished;
      if (onMap && !playing && tide) return mapMusic();
    }
    if (playing && (type === "resume" || type === "enable") &&
        (data.world != null || data.boss || data.music)) select(data);
    if (Number.isInteger(data.od?.level)) {
      const stage = data.boss && theme ? 1+Math.floor(7*(data.od.intensity ?? (data.od.level-1)/19)) : data.od.level;
      drive = max(1,min(8,stage));
    }
    if (playing && onMap) {
      onMap = false;
      silence();
    }
    if (type === "finish") {
      if (finished) return;
      finished = true;
      playing = false;
      silence();
    }
    const previous = level;
    if (data.level >= 1 && data.level <= 5) level = data.level;
    else if (type === "start" || !level) level = 1;
    if (!enabled || document.hidden || ["pause","stop","disable"].includes(type)) return silence();
    if ((type === "hit" || type === "miss" || type === "resume") && !playing) return;
    if (!open(type === "kiibo")) return;
    const t = audio.currentTime;
    if (type === "kiibo") return speak(data.voice);
    if (type === "preview") {
      stopKind("preview");
      return keySound(t,data,1,true);
    }
    // 主役の交代・再登場はゲームが昇格した打鍵でだけ通知する。
    const promotion = type === "hit" && data.up ? data : null;
    switch (type) {
      case "enable":
        if (!playing) stamp(t,74,.15);
        break;
      case "hit":
        strike(t,data);
        if (promotion && (theme === "night" || nextBlock || previous===level && timer != null)) companion(t,promotion,false);
        break;
      case "miss":
        if (window.dopadaSamples && techniques?.clip) {
          keySound(t,{tone:data.tone ?? (typeof dopa !== "undefined" ? dopa.tone() : "classic"),miss:true},1);
        } else if (t-lastMiss >= .12) stamp(t,52,.112,0,.087,true,"",{stem:"miss"});
        lastMiss = t;
        break;
      case "finish":
        finale = t;
        strike(t,data);
        if (theme) play(score.get(audio,theme === "night" ? "twinFinish" : theme+"Finish"),t+.22);
        else if (amber) play(tide.get(audio,"amberFinish"),t,false,1,"amberFinish");
        else begin(t);
        return;
      case "unlock":
        if (finished && finale != null && !unlocked) {
          unlocked = true;
          if (data.upper && tide?.amber) play(tide.get(audio,"amberUnlock"),max(t,finale+1.29));
          else [81,85,90].forEach((n,i) => stamp(max(t,finale+1.29)+.085*i,n,.114,.6-i*.6,.96,false,"",
            {stem:"unlock",frequency:1977}));
        }
        break;
      case "travel":
        const frequency = data.opened ? 987 : 659;
        stamp(t,64,.11,-.38,.31,false,"",{frequency});
        stamp(t+.094,data.opened ? 81 : 74,.11,.38,.39,false,"",{frequency:frequency*1.5});
        break;
    }
    if (playing && theme === "night") return nightMusic();
    if (playing && (timer == null || (!nextBlock && previous !== level))) begin(t,promotion);
    // 最初の伴奏を予約してから、登場の打鍵より前に一度だけ声を用意する。
    if (playing && score && ["start","resume","enable"].includes(type) && warmup == null && lionRank(data)) {
      warmup = setTimeout(() => {
        warmup = null;
        try { techniques?.clip?.(audio,"lion") ?? score.get(audio,"lion"); } catch { /* 登場時に再試行 */ }
      },80);
    }
  }

  window.dopadaSound = (type, data = {}) => {
    try { cue(type,data); } catch { silence(); }
  };
  function restoreMap() {
    if (onMap) window.dopadaSound("mapEnter");
  }
  document.addEventListener("visibilitychange",() => document.hidden ? silence() : restoreMap());
  window.addEventListener("pagehide",silence);
  window.addEventListener("pageshow",restoreMap);
  // バックグラウンドから戻った後、再開に再度の操作が必要な端末にも対応する。
  for (const type of ["keydown","touchend","click"]) window.addEventListener(type,() => {
    if (onMap && enabled && audio && audio.state !== "running") restoreMap();
  },true);
})();
