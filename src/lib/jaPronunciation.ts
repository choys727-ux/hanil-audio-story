function romajiWordToKorean(word: string): string {
  const w = word.toLowerCase().trim();
  if (!w) return '';

  // 일본어 조사 발음 보정
  if (w === 'ha' || w === 'wa') return '와';
  if (w === 'he' || w === 'e') return '에';
  if (w === 'wo' || w === 'o') return '오';

  const multiMap: Record<string, string> = {
    kya: '캬', kyu: '큐', kyo: '쿄',
    sha: '샤', shu: '슈', sho: '쇼',
    cha: '차', chu: '추', cho: '초',
    nya: '냐', nyu: '뉴', nyo: '뇨',
    hya: '햐', hyu: '휴', hyo: '효',
    mya: '먀', myu: '뮤', myo: '묘',
    rya: '랴', ryu: '류', ryo: '료',
    gya: '갸', gyu: '규', gyo: '교',
    ja: '자', ju: '주', jo: '조',
    jya: '자', jyu: '주', jyo: '조',
    bya: '뱌', byu: '뷰', byo: '뵤',
    pya: '퍄', pyu: '퓨', pyo: '표',
    tsu: '쓰', shi: '시', chi: '치', fu: '후',
    ka: '카', ki: '키', ku: '쿠', ke: '케', ko: '코',
    sa: '사', su: '스', se: '세', so: '소',
    ta: '타', te: '테', to: '토',
    na: '나', ni: '니', nu: '누', ne: '네', no: '노',
    ha: '하', hi: '히', he: '헤', ho: '호',
    ma: '마', mi: '미', mu: '무', me: '메', mo: '모',
    ya: '야', yu: '유', yo: '요',
    ra: '라', ri: '리', ru: '루', re: '레', ro: '로',
    wa: '와', wo: '오',
    ga: '가', gi: '기', gu: '구', ge: '게', go: '고',
    za: '자', ji: '지', zu: '즈', ze: '제', zo: '조',
    da: '다', di: '디', du: '두', de: '데', do: '도',
    ba: '바', bi: '비', bu: '부', be: '베', bo: '보',
    pa: '파', pi: '피', pu: '푸', pe: '페', po: '포',
  };

  const vowelMap: Record<string, string> = {
    a: '아', i: '이', u: '우', e: '에', o: '오',
    ā: '아', ī: '이', ū: '우', ē: '에', ō: '오',
  };

  const norm = w
    .replace(/ā/g, 'a')
    .replace(/ī/g, 'i')
    .replace(/ū/g, 'u')
    .replace(/ē/g, 'e')
    .replace(/ō/g, 'o')
    .replace(/['’]/g, '');

  const syllables: string[] = [];
  let i = 0;

  const attachBatchim = (jongIdx: number) => {
    if (syllables.length === 0) return false;
    const last = syllables[syllables.length - 1];
    const code = last.charCodeAt(last.length - 1);
    if (code >= 0xac00 && code <= 0xd7a3 && (code - 0xac00) % 28 === 0) {
      syllables[syllables.length - 1] =
        last.slice(0, -1) + String.fromCharCode(code + jongIdx);
      return true;
    }
    return false;
  };

  while (i < norm.length) {
    const c1 = norm[i];
    const c2 = norm[i + 1] || '';

    // 촉음 (kk, tt, pp, ss, tch 등 자음 중복)
    if (
      c1 === c2 &&
      'bcdfghjklmpqrstvwxyz'.includes(c1) &&
      c1 !== 'n'
    ) {
      const jong = c1 === 'k' ? 1 : c1 === 'p' || c1 === 'b' ? 17 : 19;
      attachBatchim(jong);
      i += 1;
      continue;
    }

    const three = norm.slice(i, i + 3);
    if (multiMap[three]) {
      syllables.push(multiMap[three]);
      i += 3;
      continue;
    }

    const two = norm.slice(i, i + 2);
    if (multiMap[two]) {
      syllables.push(multiMap[two]);
      i += 2;
      continue;
    }

    // 받침 n / m
    if ((c1 === 'n' || c1 === 'm') && (!c2 || !'aeiouy'.includes(c2))) {
      if (!attachBatchim(4)) {
        syllables.push('응');
      }
      i += 1;
      continue;
    }

    if (vowelMap[c1]) {
      syllables.push(vowelMap[c1]);
      i += 1;
      continue;
    }

    syllables.push(c1);
    i += 1;
  }

  return syllables.join('');
}

export async function convertJapaneseToKoreanPronunciation(jaText: string): Promise<string> {
  if (!jaText || !jaText.trim()) return '';
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=ja&tl=ko&dt=rm&q=${encodeURIComponent(jaText)}`;
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (res.ok) {
      const data = await res.json();
      const romaji: string =
        (Array.isArray(data?.[0]) &&
          data[0]
            .map((item: unknown[]) => (Array.isArray(item) && typeof item[3] === 'string' ? item[3] : ''))
            .join(' ')
            .trim()) ||
        '';

      if (romaji) {
        return romaji
          .split(/\s+/)
          .map((token) => romajiWordToKorean(token))
          .join(' ')
          .replace(/\s+([,.!?])/g, '$1')
          .trim();
      }
    }
  } catch (e) {
    console.error('Romaji fetch fallback:', e);
  }
  return '';
}