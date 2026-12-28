"use strict";

// 500角の共通座標。姿勢を決める外側の組と、関節を動かす内側の組を分ける。
window.KiiboArt = (() => {
  const templates = new Map();
  let serial = 0;

  // 色列は濃度付きの色、任意の位置（%）の順。輪郭光もぼかしなしで描く。
  function gradient(id, colors, attrs="") {
    const type = attrs.startsWith("cx") ? "radialGradient" : "linearGradient";
    const stops = colors.split(" ");
    return `<${type} id="kb-${id}" ${attrs}>`+stops.map((entry,i)=>{
      const [color,at] = entry.split(":");
      const [rgb,opacity] = color.split("/");
      return `<stop offset="${at ?? 100*i/(stops.length-1)}%" stop-color="#${rgb}" stop-opacity="${opacity ?? 1}"/>`;
    }).join("")+`</${type}>`;
  }
  const down = 'x2="0" y2="1"';
  const slant = 'x2=".8" y2="1"';
  const round = (id,colors,x=.5,y=.5,r=.5)=>gradient(id,colors,`cx="${x}" cy="${y}" r="${r}"`);
  function palette(level) {
    return [
      gradient("rim","fff7eb f3baff:6 fff:20 8e8dce:46 e3faff:71 51caff:94 dfffff"),
      gradient("lip","7777a6 fff:18 bdb6e2:48 fff6dc:63 7a7eab:90 ffe7ff",down),
      gradient("edge","ffd6b9 744870:15 232346:54 465ebc:90 8dfeff"),
      round("pearl","fff f4edff:37 d5d3ee:63 b0abd0:77 837eac:90 596290:96 bceaff",.41,.37,.65),
      round("warm","fffbef ffbdba/.6:26 ff88c3/0",.48,.48,.5),
      round("flash","fff:0 fff/.82:18 fff/0"),
      round("blue","fcffff 41fcff/.86:15 008eff/.44:42 3d50ff/0"),
      round("depth","3a245d/.91 1a123c/0"),
      gradient("trim","fff1f7 989cc6:9 535580:27 968b96:47 f2dcef:62 7283b4:89 77eaff",down),
      gradient("inner","fcfcff 786592:7 231634:20 695c76:45 f9deed:91 fff",down),
      round("visor","0b0521 030322:55 090b4a:81 222494:91 020721",.48,.47,.58),
      gradient("glassLight","fff b3dfff:12 6156ff/.78:26 3927e7/.24:52 4c72ff/0"),
      round("amber","fffec2 ffe728:31 ff7600/.8:43 ff5811/.29:62 ff3420/0"),
      round("lamp","fff980 ffe622:72 ffac0b",.53,.44,.65),
      round("black","514c73 0a0a21:39 020514:68 263373:86 70dfff",.34,.31,.78),
      gradient("rod","ffdda9 684669:12 0b0615:26 06081a:76 7687ce:95 caffff"),
      gradient("joint","199ff7 223888:15 0d0823:57 444677:90 84ebff",down),
      gradient("key","e1ffbd 9beec8:25 53d8ac:65 77f0cc",slant),
      gradient("bevel","fffed8 84d7b3:22 268d75:51 19715e:79 447856:94 1d423e",slant),
      gradient("socket","65385c 1d1331:13 9b1840:35 ff664c:50 8b163b:66 170e38:90 68518e"),
      round("fire","fffedb ffec7b:15 ff3e28/.86:39 ff0025/.37:62 ff1451/0"),
      gradient("jet","fff9ae ff9735:22 ff301e:56 ff0a23/0",down),
      gradient("core","fff fff298:39 ffaf49/.9:67 ff5744/0",down),
      ...(level>1 ? [
        gradient("armor","98eaff 3869b6:10 111e68:32 080e2d:66 17278a:86 209fee",slant),
        gradient("silver","fff dcffff:18 718ac8:39 d3deff:63 fff:83 52f3ff",slant),
        gradient("wing","071d81 087ae9:29 28e3ff:64 ceffff:92 fff",slant),
        gradient("plasma","006ad8 1ccaff:32 86ffff:70 fbffff")
      ] : []),
      ...(level===3 ? [
        round("crystal","27265e/.55 93aadf/.56:58 dbdeff/.9:75 848adc/.76:87 84ecff/.98:96 fff",.5,.49,.53),
        round("space","006f98/.86 031950/.9:58 173980/.78:77 878ad1/.85:87 99ffff:96 181857"),
        gradient("prism","f4fcff ffe0a8:12 ff98ec:20 96e5ff:26 fff:38 7a85ed:51 45ffff:69 fec8f6:83 fff"),
        gradient("mist","626dff/0 13cfff/.28:20 2af5ff/.9:54 ffffcd:70 53ecff/0"),
        round("sun","fff 99ffff:24 00efff/.65:51 009aff/0")
      ] : [])
    ].join("");
  }

  const diamond = (x,y,r)=>`<path transform="translate(${x} ${y}) scale(${r})"
    d="M0-1Q.1-.1 1 0Q.1.1 0 1Q-.1.1-1 0Q-.1-.1 0-1" fill="#fff"/>`;

  function antenna() {
    return `<g transform="translate(155 82) rotate(-29)">
      <ellipse rx="11" ry="3.8" fill="url(#kb-rod)" stroke="#cdf7ff"/>
      <path d="M-7 0L-3.4-53H3.4L7 0Q0 3-7 0" fill="url(#kb-rod)" stroke="#96b9e2" stroke-width=".65"/>
      <circle cy="-55" r="13" fill="url(#kb-black)" stroke="url(#kb-rim)" stroke-width="1.35"/>
      <ellipse cx="-5" cy="-61" rx="3.4" ry="1.7" fill="white" transform="rotate(-37 -5 -61)"/>
      <path d="M11-52Q12-60 7-63" fill="none" stroke="#51d8ff" stroke-width="1.3"/>
    </g>`;
  }

  function diadem() {
    return `<g class="kbo-diadem" stroke-linejoin="round">
      <ellipse cx="250" cy="57" rx="84" ry="25" fill="url(#kb-amber)" opacity=".5"/>
      <path d="M165 33L204 54L211 27L230 49L250 8L270 49L289 27L296 54L335 33L309 78Q250 96 191 78Z"
        fill="url(#kb-gold)" stroke="#fffbd6" stroke-width="3"/>
      <path d="M172 40L204 54L198 68ZM213 35L230 49L222 63ZM250 15V62L234 51ZM292 59L328 40L303 66Z" fill="#fff6b8"/>
      <path d="M191 68Q250 85 309 68L305 77Q250 93 195 77Z" fill="#631937"/>
      <path d="M181 52L202 64L225 54L250 65L275 54L298 64L319 52L305 70Q250 84 195 70Z" fill="url(#kb-prism)"/>
      <path d="M250 15L261 45L288 49L267 64L273 90L250 76L227 90L233 64L212 49L239 45Z" fill="url(#kb-gold)" stroke="#fffacc" stroke-width="2"/>
      <path d="M250 32L264 58L250 74L236 58Z" fill="#094690" stroke="white" stroke-width="2"/>
      <path d="M250 33L252 55L264 58L250 74L245 61L236 58Z" fill="#47fff9"/>
      ${diamond(250,55,12)}${diamond(192,51,9)}${diamond(310,74,7)}
    </g>`;
  }

  function head(glass,crowned) {
    const shell="M89 147C89 99 163 59 250 59S411 99 411 147C411 192 341 216 250 216S89 192 89 147Z";
    const port="M142 142C142 115 189 94 250 94S358 115 358 142C358 166 313 181 250 181S142 166 142 142Z";
    const eyes=[203,297].map(x=>`<g transform="translate(${x} 138)">
        <circle r="31" fill="url(#kb-amber)"/>
        <circle r="12.8" fill="url(#kb-lamp)" stroke="#fff389"/>
      </g>`).join("");
    return `<g class="kbo-head">
      <path d="${shell}" fill="url(#kb-${glass?"crystal":"pearl"})" stroke="url(#kb-rim)" stroke-width="2.5"/>
      <path d="M91 151C120 215 380 215 409 151C394 240 106 240 91 151" fill="url(#kb-trim)" opacity=".51"/>
      <path d="M89 152C118 220 382 220 411 152" fill="none" stroke="url(#kb-${glass?"prism":"edge"})" opacity=".72" stroke-width="1.4"/>
      <path d="M95 166C149 217 358 217 405 163" fill="none" stroke="#fff0db" opacity=".72"/>
      <path d="M102 171Q143 218 266 212Q152 226 102 171" fill="#c498f1" opacity=".62"/>
      <path d="M339 201Q385 191 408 158Q395 187 339 201" fill="#50d5ff"/>
      <ellipse cx="230" cy="198" rx="78" ry="17" fill="url(#kb-warm)" opacity=".65"/>
      <ellipse cx="136" cy="124" rx="30" ry="31" fill="url(#kb-warm)"/>
      <ellipse cx="380" cy="134" rx="24" ry="34" fill="url(#kb-blue)" opacity=".56"/>
      <path d="M96 147Q89 109 179 74Q119 113 109 137Q100 151 96 147" fill="url(#kb-flash)"/>
      <path d="M91 153C86 108 166 59 247 60Q173 63 109 119Z" fill="#fff" opacity=".65"/>
      <path d="M317 66Q405 91 410 151Q403 108 317 66" fill="#a5f9ff"/>
      <path fill="white" d="M106 133Q112 112 157 89L124 118L114 134ZM178 73Q192 65 231 62L198 70Z"/>
      <path fill="#ccffff" d="M262 62Q366 64 400 122Q357 76 262 62"/>
      <path fill="#f4ffff" d="M382 112l9 9 4 11-6-4Z"/>
      ${glass ? `<g fill="none" stroke="url(#kb-prism)">
        <path d="M115 165C145 198 321 212 389 162M128 111C181 57 337 56 382 110" stroke-width="5" opacity=".72"/>
        <path d="M99 153C111 212 369 234 401 143C428 82 203 31 150 96" stroke-width="2"/>
        <path d="M101 157Q92 136 128 115M351 183Q395 163 399 145" stroke-width="9"/>
      </g>${diamond(122,108,9)}${diamond(356,183,8)}` : ""}
      <path d="${port}" stroke="#fff" stroke-width="13" opacity=".6"/>
      <path d="${port}" stroke="url(#kb-inner)" stroke-width="10"/>
      <path d="${port}" fill="url(#kb-visor)" stroke="#080128" stroke-width="3"/>
      <path d="M147 141Q157 99 283 98Q239 106 149 154Z" fill="url(#kb-glassLight)" opacity=".67"/>
      <path d="M157 135Q166 115 221 104Q188 113 167 132Z" fill="url(#kb-glassLight)"/>
      <path d="M210 178Q321 185 350 149Q317 176 210 178" fill="#5153ef"/>
      <g class="kbo-look">
        <g class="kbo-eyes">${eyes}</g>
        <path class="kbo-smile" opacity="0" fill="none" stroke="#ffe53a" stroke-width="10" stroke-linecap="round"
          d="M191 142Q203 120 215 142M285 142Q297 120 309 142"/>
      </g>
      ${antenna()}${crowned ? diadem() : ""}
    </g>`;
  }

  // 右翼の骨、透明な翼膜、三枚の発光羽。左は肩ごと反転する。
  function wing(glass) {
    return `<g transform="translate(310 240) rotate(${glass ? -18 : -4}) scale(.93) translate(-310 -240)">
      <g class="kbo-wing" stroke-linejoin="round">
        <path d="M312 234L372 198L482 172L453 224L426 233L452 240L392 263L411 273L342 277Z"
          fill="url(#kb-armor)" stroke="url(#kb-plasma)" stroke-width="3"/>
        <path d="M352 247L382 214L479 178L448 221L397 235L451 240L413 258L378 259L410 273L355 267Z"
          fill="url(#kb-wing)" stroke="#9efcff" stroke-width="2"/>
        <path d="M383 215L351 248L397 235L434 203L397 218L461 189ZM365 247L449 241L388 252L362 264Z"
          fill="#114bb1" opacity=".66"/>
        <path d="M381 220L469 184L399 235L375 240L408 212L390 257L446 241M392 225L449 220L425 212L446 195"
          fill="none" stroke="#90ffff" opacity=".8"/>
        <path d="M309 227L364 189L410 182L381 213L342 259Z" fill="url(#kb-armor)" stroke="#6dbeff" stroke-width="1.6"/>
        <path d="M349 232L385 193L493 164L474 181L373 222L352 247Z" fill="url(#kb-silver)" stroke="#e8faff" stroke-width="1.7"/>
        <path d="M352 247L374 221L489 168L471 186L380 225L358 249" fill="#081a53" stroke="#1ae2ff" stroke-width="1.5"/>
        <path d="M321 220L363 189L406 183L365 193ZM381 198L490 165L423 189Z" fill="#fff"/>
        <path d="M304 231Q343 199 380 246L370 264L316 258Z" fill="url(#kb-armor)" stroke="url(#kb-rim)" stroke-width="1.7"/>
        ${glass ? `<path d="M350 231L384 192L493 164L416 202Z" fill="url(#kb-prism)" opacity=".66"/>
          ${diamond(407,189,10)}${diamond(448,219,6)}` : ""}
      </g>
    </g>`;
  }

  function arm(level,left) {
    const angle=level===1 ? (left ? -5 : 54) : level===2 ? 35 : 16;
    const outline="M322 245C336 218 422 195 426 242C431 290 336 264 322 255Z";
    return `<g transform="rotate(${angle} 318 250)">
      <g class="kbo-arm">
        <ellipse cx="317" cy="250" rx="12" ry="18" fill="url(#kb-joint)" stroke="#0a102c" stroke-width="2"/>
        <ellipse cx="322" cy="250" rx="7" ry="15" fill="#101636" stroke="#51faff" stroke-width="2"/>
        <path d="${outline}" fill="url(#kb-${level===3?"space":"pearl"})" stroke="url(#kb-rim)" stroke-width="2.4"/>
        <path d="M338 237Q391 199 416 227Q389 210 338 237" fill="#c6ffff"/>
        <path d="M364 230Q394 212 409 228L402 232Q391 225 364 230" fill="#fff" opacity=".88"/>
        <path d="M341 260Q408 284 422 250Q416 287 341 260" fill="${level===3?"url(#kb-prism)":"#ffb4af"}"/>
        ${level===3 ? `<path d="M336 247L360 239L377 255L398 239L409 249M360 239L398 239" fill="none" stroke="#bdfaff"/>
          <ellipse cx="366" cy="242" rx="36" ry="17" fill="url(#kb-blue)" opacity=".56"/>
          ${diamond(360,239,5)}${diamond(377,255,7)}${diamond(398,239,8)}${diamond(409,249,3)}` : ""}
      </g>
    </g>`;
  }

  function side(level,left) {
    return `<g class="${left?"kbo-left":"kbo-right"}" transform="${left?"translate(500 0) scale(-1 1)":"translate(0)"}">
      ${level>1 ? wing(level===3) : ""}
      ${arm(level,left)}
    </g>`;
  }

  function keycap(glass) {
    return `<g transform="translate(250 ${glass?302:286}) rotate(${glass?-3:1})">
      <ellipse cy="41" rx="66" ry="27" fill="url(#kb-depth)" opacity=".75"/>
      <rect x="-53" y="-46" width="106" height="97" rx="19" fill="#080c39" opacity=".4"/>
      <rect x="-52" y="-49" width="104" height="97" rx="17" fill="url(#kb-bevel)" stroke="#183f57" stroke-width="1.5"/>
      <path d="M-51-30Q-51-48-33-48H32Q49-48 51-34L40-23H-39L-51-10Z" fill="url(#kb-key)"/>
      <path d="M-45 43L-36 28H36L47 43Q4 46-45 43" fill="#17434a" opacity=".33"/>
      <path d="M-49 32V-32Q-49-48-31-48H32" stroke="#ffffdc" fill="none" stroke-width="2"/>
      <rect x="-43" y="-42" width="86" height="78" rx="14" fill="url(#kb-key)" stroke="#89ffda" stroke-width="1.5"/>
      <path d="M38-40L47-44Q55-26 48 36L42 30V-25Z" fill="#91fffc" opacity=".36"/>
      <path d="M-42-12V-28Q-42-42-28-42H26L35-39Q-38-43-39-30Z" fill="white"/>
      <ellipse cx="-40" cy="-37" rx="20" ry="13" fill="url(#kb-flash)"/>
      <g fill="#003643" transform="skewX(-5)">
        <path d="M-34-34H-26V-18L-12-34H-2L-17-17L-2 4H-12L-23-11L-26-8V4H-34Z"/>
        <path fill-rule="evenodd" d="M20 25Q33 23 33 14Q33 6 25 5C23 16 19 28 11 28C-3 28 0 0 22 0C44 0 46 27 22 30ZM18 6C6 9 7 25 12 21Q16 16 18 6Z"/>
      </g>
    </g>`;
  }

  function galaxy() {
    // 一つのパスに星粒をまとめ、同じ星図を毎回描く。
    let dust="";
    for(let i=1;i<=108;i++) {
      const x=Math.round(250+62*Math.sin(i*7.31)*Math.sqrt(i/110));
      const y=Math.round(298+95*Math.cos(i*7.31)*Math.sqrt(i/110));
      dust+=`M${x} ${y}h.15`;
    }
    return `<g stroke-linecap="round">
      <path d="${dust}" stroke="#cafaff" stroke-width="1.45" opacity=".82"/>
      <path d="M280 212C268 247 165 240 199 310S333 322 298 365S234 371 216 392"
        fill="none" stroke="url(#kb-mist)" stroke-width="9" opacity=".67"/>
      <path d="M268 212C220 265 172 252 200 313S336 317 294 363S225 369 214 395"
        fill="none" stroke="url(#kb-prism)" stroke-width="3" stroke-dasharray="1 5"/>
      <path d="M198 341Q211 384 274 360T306 311" fill="none" stroke="url(#kb-mist)" stroke-width="3"/>
      <circle cx="225" cy="364" r="14" fill="url(#kb-sun)"/>
      ${diamond(225,364,6)}${diamond(303,331,4)}
      <g transform="translate(250 235) rotate(-17)">
        <circle r="40" fill="url(#kb-sun)" opacity=".92"/>
        <g stroke="#7effff" fill="none">
          <circle r="19"/><ellipse rx="13" ry="22"/><ellipse rx="39" ry="6" stroke-width="2"/>
          <ellipse rx="30" ry="4" transform="rotate(61)"/>
        </g>
        <circle r="6" fill="#fff"/>
      </g>
      ${diamond(250,235,16)}${diamond(283,361,8)}${diamond(196,258,5)}
    </g>`;
  }

  function torso(level) {
    const glass=level===3;
    return `<g>
      <path d="M199 191C169 237 167 368 208 391Q250 406 292 391C333 368 331 237 301 191Z"
        fill="url(#kb-${glass?"space":"pearl"})" stroke="url(#kb-${glass?"prism":"rim"})" stroke-width="3"/>
      <ellipse cx="249" cy="210" rx="77" ry="29" fill="url(#kb-depth)"/>
      <path d="M183 240Q184 229 197 212L189 241L179 288Z" fill="white" opacity=".73"/>
      <path d="M193 218Q164 322 206 379Q174 294 200 213" fill="#fff5ff" opacity=".75"/>
      <path d="M310 227Q330 322 293 382Q324 331 304 222Z" fill="#81c7ff" opacity=".62"/>
      ${glass ? galaxy() : `<ellipse cx="243" cy="361" rx="49" ry="27" fill="url(#kb-flash)"/>
        <ellipse cx="250" cy="387" rx="57" ry="23" fill="url(#kb-warm)"/>`}
      ${level===2 ? ["","translate(500 0) scale(-1 1)"].map(t=>`<g transform="${t}">
        <path d="M190 222C171 242 174 306 187 339L214 364L200 321L182 296Q211 243 190 222Z"
          fill="url(#kb-armor)" stroke="url(#kb-rim)" stroke-width="1.7"/>
        <path d="M183 296L202 320L215 364" fill="none" stroke="#19eaff" stroke-width="3"/>
        <path d="M183 296L202 320L215 364" fill="none" stroke="#fff"/>
      </g>`).join("") : ""}
      ${glass ? `<path d="M183 293Q185 370 219 387M301 365Q332 257 291 210"
        stroke="url(#kb-prism)" stroke-width="6" fill="none"/>
        <path d="M104 346C111 377 452 303 409 276" stroke="#00ffff" stroke-width="6" opacity=".42" fill="none"/>
        <path d="M104 346C111 377 452 303 409 276" stroke="white" stroke-width="2" fill="none"/>
        <circle cx="367" cy="307" r="26" fill="url(#kb-sun)"/>${diamond(367,307,16)}` : ""}
      ${keycap(glass)}
    </g>`;
  }

  function engine(fast) {
    return `<g>
      <path d="M211 391Q250 383 289 391L281 403H219Z" fill="url(#kb-socket)" stroke="url(#kb-lip)" stroke-width="2"/>
      <ellipse cx="250" cy="402" rx="32" ry="4.7" fill="#ff3c09"/>
      <g class="kbo-jet">
        <g transform="translate(250 402) skewX(${fast?17:0})">
          <ellipse cy="22" rx="48" ry="65" fill="url(#kb-fire)"/>
          <path d="M-22 0Q-24 30-5 69L-7 52L0 87L16 45L11 47L21 0Z" fill="url(#kb-jet)"/>
          <path d="M-16 0L-6 43L-5 34L2 63L15 0Z" fill="url(#kb-core)"/>
          <path d="M-17 0L-15 26M12 0L9 32M-9 3L-3 46M18 8L16 15" stroke="#fff1a1" stroke-width="1.6" opacity=".62"/>
          <ellipse rx="15" ry="2.6" fill="#fff"/>
          <path d="M-29 24l3 6m43 33l-2 5m12-30l3-6m-47 24l1 4" stroke="#ff674c" stroke-width="2" stroke-linecap="round"/>
        </g>
      </g>
    </g>`;
  }

  // 金色の光羽をガラスの翼の外側へ。冠・キー・装備の色はそのまま残す。
  function royalWings() {
    const foil=`<path fill="url(#kb-gold)" stroke="#fffdda" stroke-width="3"
      d="M342 210Q418 144 481 42Q494 170 407 216L486 197Q469 251 399 261L477 267Q444 316 361 298Z"/>
      <path fill="url(#kb-prism)" d="M390 188L477 59Q469 152 390 188M406 239L476 206L443 239Z"/>
      <path fill="#ffffeb" d="M413 147L481 42L449 118ZM441 214L486 197L451 222Z"/>
      ${diamond(458,109,22)}${diamond(421,298,15)}`;
    return `<g class="kbo-regalia">${foil}<g transform="translate(500 0) scale(-1 1)">${foil}</g>
      <path d="M155 42Q250-15 345 42" fill="none" stroke="url(#kb-gold)" stroke-width="6" stroke-dasharray="25 5 4 6"/>
    </g>`;
  }

  function draw(rank,regalia) {
    const crowned=rank===4, level=Math.min(3,rank);
    const glass=level===3;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 500" focusable="false">
      <defs>${palette(level)}${crowned ? gradient("gold","fffeba ffb12a:27 fff8c2:46 ffcb4e:54 b53408:83 fff3ac",slant) : ""}</defs>
      <g class="kbo-flight">
        ${regalia ? royalWings() : ""}
        ${crowned ? `<g fill="none" stroke="url(#kb-gold)" transform="rotate(-14 250 230)">
          <ellipse cx="250" cy="230" rx="204" ry="172" stroke-width="7" stroke-dasharray="106 15 7 15"/>
          <ellipse cx="250" cy="230" rx="219" ry="188" stroke-width="4" stroke-dasharray="4 14"/>
          ${diamond(58,167,18)}${diamond(395,352,21)}
        </g>` : ""}
        <g transform="rotate(${[0,-1,-9,-4][level]} 250 250)">
          ${glass ? '<path d="M104 346C100 319 388 253 409 276" fill="none" stroke="#48ffff" stroke-width="2"/>' : ""}
          ${side(level,true)}${side(level,false)}
          ${torso(level)}${engine(level===2)}
          ${head(glass,crowned)}
        </g>
      </g>
      <g class="kbo-stars" opacity="0">
        ${diamond(78,119,18)}${diamond(47,147,7)}${diamond(425,54,21)}
        ${diamond(452,88,8)}${diamond(388,390,13)}${diamond(96,371,15)}
      </g>
    </svg>`;
  }

  function create(level,special=false) {
    const rank=level===4 || level===3 || level===2 ? level : 1;
    const regalia=rank===4 && special;
    const key=regalia ? "royal" : rank;
    if(!templates.has(key)) templates.set(key,draw(rank,regalia));
    const host=document.createElement("span");
    host.className="kiiboArt";
    host.setAttribute("aria-hidden","true");
    host.dataset.motion="idle";
    // 非表示の別個体にあるグラデーションを参照しないよう、参照先も同時に置換する。
    host.innerHTML=templates.get(key).replaceAll("kb-",`kb-${++serial}-`);
    return host;
  }
  return {create};
})();
