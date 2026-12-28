// Deutscher Liedtext → Laute. Ein Zeichen je Laut, wie in klang/stimme.bin (siehe tools/stimme.py):
// lange Vokale I Y U E O o A · kurze i y u e q c a · x = Murmel-e, R = -er · S = sch, C = ich, X = ach, N = ng
export const VOWELS = 'IYUEOoAiyueqcaxR';
const LONG = { i: 'I', ü: 'Y', u: 'U', e: 'E', ö: 'O', o: 'o', a: 'A', ä: 'e', y: 'Y' }, SHORT = { i: 'i', ü: 'y', u: 'u', e: 'e', ö: 'q', o: 'c', a: 'a', ä: 'e', y: 'y' };
const isV = (c) => !!c && 'aeiouäöüy'.includes(c);

// Was die Regeln nicht treffen. „-“ trennt Silben.
const WORDS = {};
const add = (s) => s.trim().split(/\s+/).forEach((x) => { const [w, p] = x.split('='); WORDS[w] = p; });
add(`an=an am=am ab=ap in=in im=im bin=bin bis=bis es=es das=das was=vas des=des hat=hat man=man um=um mit=mit von=fcn vom=fcm zum=tsum hin=hin ob=cp weg=vek wes=ves zur=tsuR
  nach=nAX hoch=hoX buch=bUX tuch=tUX such=zUX suchen=zU-Xxn suche=zU-Xx kuchen=kU-Xxn sprache=SprA-Xx fluch=flUX besuch=bx-zUX höchste=hO-Cstx
  mond=mont erde=ER-dx erden=ER-dxn erst=ERst erste=ERs-tx ersten=ERs-txn pferd=pfERt werden=vER-dxn werde=vER-dx wert=vERt schwert=SvERt herd=hERt art=ART zart=tsART bart=bART obst=opst mädchen=met-Cxn
  dir=dIR mir=mIR wir=vIR ihr=IR der=dER er=ER wer=vER den=dEn dem=dEm wen=vEn wem=vEm nun=nUn tun=tUn gut=gUt
  und=unt hallo=ha-lo halleluja=ha-le-lU-jA amen=A-mxn musik=mu-zIk klavier=kla-vIR advent=at-vent violine=vI-c-lI-nx vase=vA-zx november=nc-vem-bR maria=mA-rI-A jesus=jE-zus
  familie=fA-mI-ljx laterne=lA-teR-nx laternen=lA-teR-nxn orange=c-raN-Sx engel=e-Nxl angel=a-Nxl lebendig=lx-ben-diC warum=vA-rum darum=dA-rum hinaus=hi-naus herein=he-rain heraus=he-raus herum=he-rum daran=dA-ran voran=fc-ran vorbei=foR-bai wohin=vo-hin dahin=dA-hin woher=vo-hER daher=dA-hER
  sechs=zeks wachsen=vak-sxn fuchs=fuks ochs=cks wuchs=vUks chor=koR chöre=kO-rx chris=kris china=CI-nA
  la=lA lala=lA-lA na=nA ah=A oh=o ooh=U uh=U hm=hm hey=hEi hei=hai ho=ho juhu=jU-hU yeah=je yes=jes
  happy=he-pI birthday=bqs-dEi to=tU you=jU your=joR love=laf loves=lafs i=ai my=mai me=mI we=vI she=SI he=hI the=dx is=is are=AR and=ent baby=bEi-bI merry=me-rI christmas=kris-mxs jingle=dSi-Nxl bells=bels
  night=nait light=lait heart=hAt world=vqlt sing=siN song=scN day=dEi new=njU year=jIR all=cl with=vis for=foR this=dis that=det it=it on=cn of=cf dream=drIm down=daun where=veR here=hIR time=taim life=laif like=laik know=nou no=nou go=gou so=zo one=van what=vat when=ven hello=he-lou good=gut bye=bai wish=viS away=x-vEi star=stAR peace=pIs holy=hou-lI silent=sai-lxnt`);
const PREFIX = /^(?:be|ge|ver|zer|er|ent|emp|ab|an|auf|aus|ein|her|hin|vor|um|zu|un|mit|nach|weg|da)$/;

// syl: Silben eines Wortes, z. B. ['Vö', 'gel']. Liefert je Silbe eine Lautfolge: ['fO', 'gxl']
export function wordSounds(syl) {
  const raw = syl.map((s) => s.replace(/[^\p{L}]/gu, '')), low = raw.map((s) => s.toLocaleLowerCase('de').normalize('NFC').replace(/[éèê]/g, 'e').replace(/[áà]/g, 'a')), w = low.join('');
  if (!w) return syl.map(() => '');
  const known = Object.hasOwn(WORDS, w) && !(w === 'weg' && /^[A-ZÄÖÜ]/.test(raw[0])) ? WORDS[w] : null;
  if (known) {
    const k = known.split('-');
    if (k.length === syl.length) return k;
    if (syl.length === 1) return [k.join('')];
  }
  const at = []; // Silbe jedes Buchstabens
  low.forEach((s, i) => { for (let k = 0; k < s.length; k++) at.push(i); });
  const start = (i) => i === 0 || at[i] !== at[i - 1], end = (i) => i >= w.length || (i > 0 && at[i] !== at[i - 1]);
  const out = low.map(() => ''), put = (i, p) => { out[at[Math.min(i, w.length - 1)]] += p; };
  const firstV = w.search(/[aeiouäöüy]/);
  // Wortanfang oder nach einer Vorsilbe
  const fresh = (i) => i === 0 || (start(i) && PREFIX.test(low[at[i] - 1]) && low.slice(0, at[i] - 1).every((s) => PREFIX.test(s)));
  for (let i = 0; i < w.length;) {
    const r = w.slice(i), c = r[0], p = w[i - 1];
    const eat = (re) => { const m = r.match(re); return m ? m[0].length : 0; };
    let n;
    if (isV(c)) {
      if ((n = eat(/^(?:ei|ai|ey|ay)(?:h(?![aeiouäöü]))?/))) { put(i, 'ai'); i += n; continue; }
      if ((n = eat(/^(?:eu|äu)/))) { put(i, 'cy'); i += n; continue; }
      if ((n = eat(/^au/))) { put(i, 'au'); i += n; continue; }
      if ((n = eat(/^ou/))) { put(i, 'U'); i += n; continue; }
      let ph;
      if (at[i] === at[i + 1] && (n = eat(/^ieh?(?![aäoöuü])/))) ph = 'I';
      else if ((n = eat(/^(?:aa|ee|oo)h?/))) ph = LONG[c];
      else if (r[1] === 'h' && !isV(r[2]) && at[i] === at[i + 1]) { ph = LONG[c]; n = 2; } else {
        n = 1;
        const rest = r.slice(1), cons = rest.match(/^[^aeiouäöüy]*/)[0], more = rest.length > cons.length;
        if (c === 'e' && i > firstV && /^(?:|n|m|l|r|s|t|st|nd|ns|rn|ln|nt|lt|rt|rs|ls|ts|rst|lst|ret|nen|ner|ren|rer|ler|lnd|rnd|nde|nden)$/.test(rest)) ph = 'x';
        else if (c === 'e' && i > firstV && end(i + 1) && more) ph = 'x';
        else if (c === 'e' && i > firstV && at[i] && r[1] === 'r' && end(i + 2) && at[i + 1] === at[i] && more && !isV(r[2])) ph = 'x';
        else if (c === 'e' && at[i] === 0 && (syl.length > 1 ? /^(?:be|ge)$/.test(low[0]) : /^[bg]e[^aeiouäöüy]+(?:[aeiouäöüy]+[^aeiouäöüy]+){2}/.test(w)) && !/^(?:geb|geh(?!ör)|geg|gene|bet(?!r)|bes(?:en|er)|beid)/.test(w)) ph = 'x';
        else if (c === 'e' && /^(?:ver|zer|ent|emp|her)$/.test(low[at[i]]) && syl.length > 1) ph = 'e';
        else if (c === 'y' && !rest && i) ph = 'I';
        else if (c === 'i' && rest === 'g' && i > firstV) ph = 'i';
        else if (!cons) ph = LONG[c];
        else if (cons === 'ß' || (cons.length === 1 && cons !== 'x')) ph = LONG[c];
        else if (/^(?:ch|sch|ck|tz|ng|x)/.test(cons)) ph = SHORT[c];
        else if (!more && /^[bdg](?:t|st|s|te|ten)$/.test(cons)) ph = LONG[c];
        else if (more && /^(?:[bdgpt][rl]|th|ph)$/.test(cons) && end(i + 1)) ph = LONG[c];
        else ph = end(i + 1) && i + 1 < w.length && cons.length < 2 ? LONG[c] : SHORT[c];
      }
      const a = i + n, r1 = w[a] === 'r' && !isV(w[a + 1]) && w[a + 1] !== 'r';
      if (r1) { put(i, ph === 'x' ? 'R' : ph + 'R'); i = a + 1; } else { put(i, ph); i = a; }
      continue;
    }
    const nextV = isV(w[i + 1]);
    if ((n = eat(/^sch/))) { put(i, 'S'); i += n; continue; }
    if ((n = eat(/^chs(?![tl])/)) && i) { put(i, 'ks'); i += n; continue; }
    if ((n = eat(/^ch/))) { put(i, !i ? 'k' : p && 'aou'.includes(p) && !/[eä]u$/.test(w.slice(0, i)) ? 'X' : 'C'); i += n; continue; }
    if (/^s[pt]/.test(r) && fresh(i)) { put(i, 'S'); i++; continue; }
    if ((n = eat(/^(?:tz|zz|z|ts(?=ch)?)/)) && r[0] !== 't') { put(i, 'ts'); i += n; continue; }
    if (/^tz/.test(r)) { put(i + (at[i] !== at[i + 1] ? 1 : 0), 'ts'); i += 2; continue; }
    if ((n = eat(/^(?:ck|kk)/))) { put(i + 1, 'k'); i += n; continue; }
    if ((n = eat(/^ph/)) && at[i] === at[i + 1]) { put(i, 'f'); i += n; continue; }
    if ((n = eat(/^th/)) && at[i] === at[i + 1]) { put(i, 't'); i += n; continue; }
    if ((n = eat(/^dt/))) { put(i, 't'); i += n; continue; }
    if ((n = eat(/^qu/))) { put(i, 'kv'); i += n; continue; }
    if (/^ng/.test(r) && !(at[i] !== at[i + 1] && PREFIX.test(low[at[i]]))) { put(i + (at[i] !== at[i + 1] && isV(w[i + 2]) ? 1 : 0), 'N'); i += isV(w[i + 2]) || !w[i + 2] || !'lr'.includes(w[i + 2]) ? 2 : 1; continue; }
    if (/^n[kx]/.test(r) && at[i] === at[i + 1]) { put(i, 'N'); i++; continue; }
    if (c === w[i + 1]) { put(i + 1, { b: 'b', d: 'd', g: 'g', s: 's', v: 'f' }[c] || (c === 'c' ? 'k' : c)); i += 2; continue; }
    // -ig am Wortende klingt wie -ich, b d g am Silbenende hart
    if (c === 'g' && p === 'i' && i === w.length - 1 && i > 1 && w[i - 2] !== 'e' && firstV < i - 1) { put(i, 'C'); i++; continue; }
    const last = !w.slice(i + 1).match(/^[^aeiouäöüy]*[aeiouäöüy]/) || [...w.slice(i + 1)].findIndex(isV) + i + 1 >= w.length || at[i + 1 + [...w.slice(i + 1)].findIndex(isV)] !== at[i];
    if ('bdg'.includes(c)) { put(i, last ? { b: 'p', d: 't', g: 'k' }[c] : c); i++; continue; }
    if (c === 's') { put(i, nextV && (start(i) || isV(p) || 'nlrm'.includes(p)) && !last ? 'z' : 's'); i++; continue; }
    if (c === 'ß') { put(i, 's'); i++; continue; }
    if (c === 'v') { put(i, 'f'); i++; continue; }
    if (c === 'w') { put(i, 'v'); i++; continue; }
    if (c === 'c') { put(i, 'eiäy'.includes(w[i + 1] || '-') ? 'ts' : 'k'); i++; continue; }
    if (c === 'x') { put(i, 'ks'); i++; continue; }
    if (c === 'h') { if (nextV && start(i)) put(i, 'h'); i++; continue; }
    if (/^ti(?:on|ell)/.test(r)) { put(i, 'tsj'); i += 2; continue; }
    if ('fjklmnprt'.includes(c)) put(i, c);
    i++;
  }
  return out;
}
// Silben einer Stimme der Reihe nach, wie sie unter den Noten stehen ('Vö-', 'gel', …) → Lautfolgen
export function sounds(list) {
  const out = list.map(() => ''), stop = [];
  for (let i = 0; i < list.length;) {
    let k = i;
    while (/-$/.test(list[k]) && k + 1 < list.length) k++;
    // Mehrere Wörter unter einer Note: nacheinander sprechen
    const word = list.slice(i, k + 1);
    if (word.length === 1) out[i] = word[0].split(/[\s~]+/).map((x) => wordSounds([x])[0]).join('');
    else wordSounds(word).forEach((p, j) => { out[i + j] = p; });
    stop[k] = /[.,;:!?…]["“”»«']*$/.test(list[k]);
    i = k + 1;
  }
  return out.map((ph, i) => ({ ph, end: !/-$/.test(list[i]), stop: !!stop[i] }));
}
