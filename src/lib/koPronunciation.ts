const CHOSEONG = [
  'g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's',
  'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h',
];

const JUNGSEONG = [
  'a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa',
  'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i',
];

const JONGSEONG = [
  '', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'l', 'k',
  'm', 'l', 'l', 'l', 'p', 'l', 'm', 'p', 'p', 't',
  't', 'ng', 't', 't', 'k', 't', 'p', 't',
];

// 초성 + 중성 조합 -> 일본어 가타카나 매핑
const CV_TO_KANA: Record<string, Record<string, string>> = {
  '': {
    a: 'ア', ae: 'エ', ya: 'ヤ', yae: 'イェ', eo: 'オ', e: 'エ', yeo: 'ヨ', ye: 'イェ',
    o: 'オ', wa: 'ワ', wae: 'ウェ', oe: 'ウェ', yo: 'ヨ', u: 'ウ', wo: 'ウォ',
    we: 'ウェ', wi: 'ウィ', yu: 'ユ', eu: 'ウ', ui: 'ウイ', i: 'イ',
  },
  g: {
    a: 'ガ', ae: 'ゲ', ya: 'ギャ', yae: 'ギェ', eo: 'ゴ', e: 'ゲ', yeo: 'ギョ', ye: 'ギェ',
    o: 'ゴ', wa: 'グァ', wae: 'グェ', oe: 'グェ', yo: 'ギョ', u: 'グ', wo: 'グォ',
    we: 'グェ', wi: 'グィ', yu: 'ギュ', eu: 'グ', ui: 'グイ', i: 'ギ',
  },
  kk: {
    a: 'ッカ', ae: 'ッケ', ya: 'ッキャ', yae: 'ッキェ', eo: 'ッコ', e: 'ッケ', yeo: 'ッキョ', ye: 'ッキェ',
    o: 'ッコ', wa: 'ックァ', wae: 'ックェ', oe: 'ックェ', yo: 'ッキョ', u: 'ック', wo: 'ックォ',
    we: 'ックェ', wi: 'ックィ', yu: 'ッキュ', eu: 'ック', ui: 'ックイ', i: 'ッキ',
  },
  n: {
    a: 'ナ', ae: 'ネ', ya: 'ニャ', yae: 'ニェ', eo: 'ノ', e: 'ネ', yeo: 'ニョ', ye: 'ニェ',
    o: 'ノ', wa: 'ヌァ', wae: 'ヌェ', oe: 'ヌェ', yo: 'ニョ', u: 'ヌ', wo: 'ヌォ',
    we: 'ヌェ', wi: 'ヌィ', yu: 'ニュ', eu: 'ヌ', ui: 'ヌイ', i: 'ニ',
  },
  d: {
    a: 'ダ', ae: 'デ', ya: 'デャ', yae: 'ディェ', eo: 'ド', e: 'デ', yeo: 'デョ', ye: 'ディェ',
    o: 'ド', wa: 'ドゥァ', wae: 'ドゥェ', oe: 'ドゥェ', yo: 'デョ', u: 'ドゥ', wo: 'ドゥォ',
    we: 'ドゥェ', wi: 'ドゥィ', yu: 'デュ', eu: 'ドゥ', ui: 'ドゥイ', i: 'ディ',
  },
  tt: {
    a: 'ッタ', ae: 'ッテ', ya: 'ッチャ', yae: 'ッチェ', eo: 'ット', e: 'ッテ', yeo: 'ッチョ', ye: 'ッチェ',
    o: 'ット', wa: 'ットゥァ', wae: 'ットゥェ', oe: 'ットゥェ', yo: 'ッチョ', u: 'ットゥ', wo: 'ットゥォ',
    we: 'ットゥェ', wi: 'ットゥィ', yu: 'ッチュ', eu: 'ットゥ', ui: 'ットゥイ', i: 'ッティ',
  },
  r: {
    a: 'ラ', ae: 'レ', ya: 'リャ', yae: 'リェ', eo: 'ロ', e: 'レ', yeo: 'リョ', ye: 'リェ',
    o: 'ロ', wa: 'ルァ', wae: 'ルェ', oe: 'ルェ', yo: 'リョ', u: 'ル', wo: 'ルォ',
    we: 'ルェ', wi: 'ルィ', yu: 'リュ', eu: 'ル', ui: 'ルイ', i: 'リ',
  },
  m: {
    a: 'マ', ae: 'メ', ya: 'ミャ', yae: 'ミェ', eo: 'モ', e: 'メ', yeo: 'ミョ', ye: 'ミェ',
    o: 'モ', wa: 'ムァ', wae: 'ムェ', oe: 'ムェ', yo: 'ミョ', u: 'ム', wo: 'ムォ',
    we: 'ムェ', wi: 'ムィ', yu: 'ミュ', eu: 'ム', ui: 'ムイ', i: 'ミ',
  },
  b: {
    a: 'バ', ae: 'ベ', ya: 'ビャ', yae: 'ビェ', eo: 'ボ', e: 'ベ', yeo: 'ビョ', ye: 'ビェ',
    o: 'ボ', wa: 'ブァ', wae: 'ブェ', oe: 'ブェ', yo: 'ビョ', u: 'ブ', wo: 'ブォ',
    we: 'ブェ', wi: 'ブィ', yu: 'ビュ', eu: 'ブ', ui: 'ブイ', i: 'ビ',
  },
  pp: {
    a: 'ッパ', ae: 'ッペ', ya: 'ッピャ', yae: 'ッピェ', eo: 'ッポ', e: 'ッペ', yeo: 'ッピョ', ye: 'ッピェ',
    o: 'ッポ', wa: 'ップァ', wae: 'ップェ', oe: 'ップェ', yo: 'ッピョ', u: 'ップ', wo: 'ップォ',
    we: 'ップェ', wi: 'ップィ', yu: 'ッピュ', eu: 'ップ', ui: 'ップイ', i: 'ッピ',
  },
  s: {
    a: 'サ', ae: 'セ', ya: 'シャ', yae: 'シェ', eo: 'ソ', e: 'セ', yeo: 'ショ', ye: 'シェ',
    o: 'ソ', wa: 'スァ', wae: 'スェ', oe: 'スェ', yo: 'ショ', u: 'ス', wo: 'スォ',
    we: 'スェ', wi: 'スィ', yu: 'シュ', eu: 'ス', ui: 'スイ', i: 'シ',
  },
  ss: {
    a: 'ッサ', ae: 'ッセ', ya: 'ッシャ', yae: 'ッシェ', eo: 'ッソ', e: 'ッセ', yeo: 'ッショ', ye: 'ッシェ',
    o: 'ッソ', wa: 'ッスァ', wae: 'ッスェ', oe: 'ッスェ', yo: 'ッショ', u: 'ッス', wo: 'ッスォ',
    we: 'ッスェ', wi: 'ッスィ', yu: 'ッシュ', eu: 'ッス', ui: 'ッスイ', i: 'ッシ',
  },
  j: {
    a: 'ジャ', ae: 'ジェ', ya: 'ジャ', yae: 'ジェ', eo: 'ジョ', e: 'ジェ', yeo: 'ジョ', ye: 'ジェ',
    o: 'ジョ', wa: 'ジュァ', wae: 'ジュェ', oe: 'ジュェ', yo: 'ジョ', u: 'ジュ', wo: 'ジュォ',
    we: 'ジュェ', wi: 'ジュィ', yu: 'ジュ', eu: 'ジュ', ui: 'ジュイ', i: 'ジ',
  },
  jj: {
    a: 'ッジャ', ae: 'ッジェ', ya: 'ッジャ', yae: 'ッジェ', eo: 'ッジョ', e: 'ッジェ', yeo: 'ッジョ', ye: 'ッジェ',
    o: 'ッジョ', wa: 'ッジュァ', wae: 'ッジュェ', oe: 'ッジュェ', yo: 'ッジョ', u: 'ッジュ', wo: 'ッジュォ',
    we: 'ッジュェ', wi: 'ッジュィ', yu: 'ッジュ', eu: 'ッジュ', ui: 'ッジュイ', i: 'ッジ',
  },
  ch: {
    a: 'チャ', ae: 'チェ', ya: 'チャ', yae: 'チェ', eo: 'チョ', e: 'チェ', yeo: 'チョ', ye: 'チェ',
    o: 'チョ', wa: 'チュァ', wae: 'チュェ', oe: 'チュェ', yo: 'チョ', u: 'チュ', wo: 'チュォ',
    we: 'チュェ', wi: 'チュィ', yu: 'チュ', eu: 'チュ', ui: 'チュイ', i: 'チ',
  },
  k: {
    a: 'カ', ae: 'ケ', ya: 'キャ', yae: 'キェ', eo: 'コ', e: 'ケ', yeo: 'キョ', ye: 'キェ',
    o: 'コ', wa: 'クァ', wae: 'クェ', oe: 'クェ', yo: 'キョ', u: 'ク', wo: 'クォ',
    we: 'クェ', wi: 'クィ', yu: 'キュ', eu: 'ク', ui: 'クイ', i: 'キ',
  },
  t: {
    a: 'タ', ae: 'テ', ya: 'チャ', yae: 'チェ', eo: 'ト', e: 'テ', yeo: 'チョ', ye: 'チェ',
    o: 'ト', wa: 'トゥァ', wae: 'トゥェ', oe: 'トゥェ', yo: 'チョ', u: 'トゥ', wo: 'トゥォ',
    we: 'トゥェ', wi: 'トゥィ', yu: 'チュ', eu: 'トゥ', ui: 'トゥイ', i: 'ティ',
  },
  p: {
    a: 'パ', ae: 'ペ', ya: 'ピャ', yae: 'ピェ', eo: 'ポ', e: 'ペ', yeo: 'ピョ', ye: 'ピェ',
    o: 'ポ', wa: 'プァ', wae: 'プェ', oe: 'プェ', yo: 'ピョ', u: 'プ', wo: 'プォ',
    we: 'プェ', wi: 'プィ', yu: 'ピュ', eu: 'プ', ui: 'プイ', i: 'ピ',
  },
  h: {
    a: 'ハ', ae: 'ヘ', ya: 'ヒャ', yae: 'ヒェ', eo: 'ホ', e: 'ヘ', yeo: 'ヒョ', ye: 'ヒェ',
    o: 'ホ', wa: 'ファ', wae: 'フェ', oe: 'フェ', yo: 'ヒョ', u: 'フ', wo: 'フォ',
    we: 'フェ', wi: 'フィ', yu: 'ヒュ', eu: 'フ', ui: 'フィ', i: 'ヒ',
  },
};

const CODA_TO_KANA: Record<string, string> = {
  '': '',
  k: 'ク',
  n: 'ン',
  t: 'ッ',
  l: 'ル',
  m: 'ム',
  p: 'プ',
  ng: 'ン',
};

const LIAISON_CHOSEONG: Record<number, string> = {
  1: 'g', 2: 'kk', 4: 'n', 7: 'd', 8: 'r',
  16: 'm', 17: 'b', 19: 's', 20: 'ss', 22: 'j',
  23: 'ch', 24: 'k', 25: 't', 26: 'p', 27: 'h',
};

export function convertKoreanToJapanesePronunciation(koText: string): string {
  if (!koText || !koText.trim()) return '';

  // 한글 음절 분해 및 연음(받침 + ㅇ) 처리
  type SyllableParts = { cho: string; jung: string; jongIdx: number; raw?: string };
  const parsed: SyllableParts[] = [];

  for (let i = 0; i < koText.length; i++) {
    const code = koText.charCodeAt(i);
    if (code >= 0xac00 && code <= 0xd7a3) {
      const offset = code - 0xac00;
      const choIdx = Math.floor(offset / 588);
      const jungIdx = Math.floor((offset % 588) / 28);
      const jongIdx = offset % 28;
      parsed.push({
        cho: CHOSEONG[choIdx],
        jung: JUNGSEONG[jungIdx],
        jongIdx,
      });
    } else {
      parsed.push({ cho: '', jung: '', jongIdx: 0, raw: koText[i] });
    }
  }

  for (let i = 0; i < parsed.length - 1; i++) {
    const curr = parsed[i];
    const next = parsed[i + 1];
    if (!curr.raw && !next.raw && curr.jongIdx > 0 && next.cho === '' && LIAISON_CHOSEONG[curr.jongIdx]) {
      next.cho = LIAISON_CHOSEONG[curr.jongIdx];
      curr.jongIdx = 0;
    }
  }

  const out: string[] = [];
  for (let i = 0; i < parsed.length; i++) {
    const item = parsed[i];
    if (item.raw !== undefined) {
      out.push(item.raw);
      continue;
    }
    const cv = CV_TO_KANA[item.cho]?.[item.jung] || '';
    const codaType = JONGSEONG[item.jongIdx] || '';
    // 어말 ㄷ 받침('t')은 促音(ッ) 대신 ト로 마무리
    const isWordEnd = i === parsed.length - 1 || parsed[i + 1].raw !== undefined;
    const coda = codaType === 't' && isWordEnd ? 'ト' : CODA_TO_KANA[codaType] || '';
    out.push(cv + coda);
  }

  return out
    .join('')
    .replace(/\s{2,}/g, ' ')
    .trim();
}