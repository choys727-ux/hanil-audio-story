import { PrismaClient, UserRole, LanguageCode } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // 1. 총괄관리자(SUPER_ADMIN) 계정 생성
  const admin = await prisma.user.upsert({
    where: { email: 'admin@hanil-story.com' },
    update: {},
    create: {
      email: 'admin@hanil-story.com',
      nickname: '총괄관리자',
      preferredLang: LanguageCode.KO,
      role: UserRole.SUPER_ADMIN,
    },
  });

  // 2. 샘플 크리에이터 2명 생성 (한국 / 일본)
  const creatorKoUser = await prisma.user.upsert({
    where: { email: 'seoul.story@hanil-story.com' },
    update: {},
    create: {
      email: 'seoul.story@hanil-story.com',
      nickname: '서울의 밤',
      preferredLang: LanguageCode.KO,
      role: UserRole.CREATOR,
    },
  });

  const creatorKo = await prisma.creator.upsert({
    where: { userId: creatorKoUser.id },
    update: {},
    create: {
      userId: creatorKoUser.id,
      avatarEmoji: '🌙',
      nameKo: '지은',
      nameJa: 'ジウン',
      regionKo: '서울 성수동',
      regionJa: 'ソウル 聖水洞',
      seriesKo: '퇴근길 5분 라디오',
      seriesJa: '帰り道5分ラジオ',
      bioKo: '하루를 마치고 집으로 돌아가는 길에 들려주는 소소한 서울의 이야기입니다.',
      bioJa: '一日の終わりに家へ帰る道で聴かせる、ささやかなソウルの物語です。',
      isVerified: true,
    },
  });

  const creatorJaUser = await prisma.user.upsert({
    where: { email: 'kyoto.tea@hanil-story.com' },
    update: {},
    create: {
      email: 'kyoto.tea@hanil-story.com',
      nickname: '교토 찻집',
      preferredLang: LanguageCode.JA,
      role: UserRole.CREATOR,
    },
  });

  const creatorJa = await prisma.creator.upsert({
    where: { userId: creatorJaUser.id },
    update: {},
    create: {
      userId: creatorJaUser.id,
      avatarEmoji: '🍵',
      nameKo: '하루카',
      nameJa: 'はるか',
      regionKo: '교토 기온',
      regionJa: '京都 祇園',
      seriesKo: '골목길 말차 한 잔',
      seriesJa: '路地裏の抹茶一杯',
      bioKo: '오래된 교토의 골목에서 계절의 소리와 차 문화를 전합니다.',
      bioJa: '古い京都の路地から、季節の音とお茶の文化をお届けします。',
      isVerified: true,
    },
  });

  // 3. 샘플 에피소드 및 대본 생성
  const existingEp1 = await prisma.episode.findFirst({
    where: { creatorId: creatorKo.id, epNum: 1 },
  });

  if (!existingEp1) {
    await prisma.episode.create({
      data: {
        creatorId: creatorKo.id,
        epNum: 1,
        origLang: LanguageCode.KO,
        titleKo: '비 오는 성수동 카페의 창가 자리',
        titleJa: '雨の聖水洞カフェの窓際の席',
        audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3',
        durationSec: 185,
        isPublic: true,
        playCount: 42,
        scripts: {
          create: [
            {
              lineOrder: 1,
              origText: '안녕하세요, 오늘도 수고 많은 하루 보내셨나요?',
              transText: 'こんにちは、今日もお疲れ様でした。',
              startSec: 0,
            },
            {
              lineOrder: 2,
              origText: '창밖으로 빗방울이 떨어지는 소리를 들으며 따뜻한 커피 한 잔을 내렸습니다.',
              transText: '窓の外に雨粒が落ちる音を聞きながら、温かいコーヒーを一杯淹れました。',
              startSec: 8,
            },
          ],
        },
      },
    });
  }

  const existingEp2 = await prisma.episode.findFirst({
    where: { creatorId: creatorJa.id, epNum: 1 },
  });

  if (!existingEp2) {
    await prisma.episode.create({
      data: {
        creatorId: creatorJa.id,
        epNum: 1,
        origLang: LanguageCode.JA,
        titleKo: '가을바람이 불기 시작한 가모가와 강변',
        titleJa: '秋風が吹き始めた鴨川沿い',
        audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3',
        durationSec: 210,
        isPublic: true,
        playCount: 58,
        scripts: {
          create: [
            {
              lineOrder: 1,
              origText: 'こんばんは。京都の鴨川は今夜とても静かです。',
              transText: '안녕하세요. 교토의 가모가와는 오늘 밤 아주 조용합니다.',
              startSec: 0,
            },
            {
              lineOrder: 2,
              origText: '川辺を歩く人の足音と、遠くの電車の音だけが聞こえます。',
              transText: '강변을 걷는 사람들의 발소리와 멀리서 들리는 전철 소리만 들립니다.',
              startSec: 9,
            },
          ],
        },
      },
    });
  }

  console.log('✔ 초기 데이터(관리자 계정, 크리에이터 2명, 샘플 에피소드 2개) 등록 완료!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });