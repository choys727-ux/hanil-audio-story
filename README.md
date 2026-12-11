This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

### 관리자 계정 설정

비밀번호가 없는 초기 계정은 로그인할 수 없습니다. 서버 환경에서
`ADMIN_EMAIL`과 12자 이상의 `ADMIN_PASSWORD`를 설정하고
`npm run admin:password`를 실행하면 해당 계정을 생성하거나 관리자 비밀번호를 재설정합니다.
이 명령은 지정한 계정에 관리자 권한을 부여하므로 서버 운영자만 실행해야 합니다.
실행 후 환경에서 `ADMIN_PASSWORD`를 제거하세요. 비밀번호를 소스에 저장하지 마세요.

초기 데이터 API는 관리자 로그인 후 `POST /api/seed`로만 호출할 수 있습니다.
일반 GET 요청은 데이터를 변경하지 않습니다.

업로드는 작가 채널 보유자 또는 관리자만 사용할 수 있습니다. 서버는 파일 내용으로
형식을 확인하며 오디오는 20MB, 이미지는 10MB까지 허용합니다.
지원 형식: MP3, WAV, OGG, FLAC, WebM, AAC, M4A/MP4 오디오 및 PNG, JPEG, GIF, WebP.

회귀 검증: `node --test tests/api-security.test.mjs`

### 작품 썸네일

이미지 업로드 시 원본과 별도로 최대 160×160px, 품질 65의 WebP 썸네일을
`public/uploads/thumbnails`에 저장합니다. 메인 목록은 이 파일을 지연 로딩하며,
재생 화면은 기존 원본을 사용합니다. 외부 URL이나 누락된 썸네일은 작가 아이콘으로 표시합니다.
기존 로컬 이미지 변환: `node scripts/generate-thumbnails.mjs`.
배포·백업 시 원본과 썸네일 디렉터리를 함께 보존하세요.

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
