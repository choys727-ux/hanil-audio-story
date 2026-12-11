'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'LOGIN' | 'REGISTER'>('LOGIN');
  const [email, setEmail] = useState('');
  const [nickname, setNickname] = useState('');
  const [password, setPassword] = useState('');
  const [preferredLang, setPreferredLang] = useState<'KO' | 'JA'>('KO');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);

    try {
      const endpoint = mode === 'LOGIN' ? '/api/auth/login' : '/api/auth/register';
      const payload =
        mode === 'LOGIN'
          ? { email, password }
          : { email, nickname, password, preferredLang };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok) {
        setErrorMsg(data.error || '처리에 실패했습니다.');
        return;
      }

      const flag = mode === 'REGISTER' ? 'registered=1' : 'welcome=1';
      router.push(`/?${flag}`);
      router.refresh();
    } catch {
      setErrorMsg('네트워크 오류가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900 flex flex-col justify-center px-4 py-12">
      <div className="max-w-md w-full mx-auto space-y-6">
        <div className="text-center space-y-1.5">
          <Link href="/" className="inline-flex items-center gap-2 text-2xl font-bold">
            <span>🎧</span>
            <span>한·일 오디오 스토리</span>
          </Link>
          <p className="text-xs text-stone-500">
            청취자와 크리에이터가 함께 만드는 이중언어 오디오 에세이
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
          <div className="grid grid-cols-2 bg-stone-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setMode('LOGIN');
                setErrorMsg('');
              }}
              className={`py-2 rounded-lg text-xs font-bold transition ${
                mode === 'LOGIN'
                  ? 'bg-white text-stone-900 shadow-sm'
                  : 'text-stone-500 hover:text-stone-900'
              }`}
            >
              로그인
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('REGISTER');
                setErrorMsg('');
              }}
              className={`py-2 rounded-lg text-xs font-bold transition ${
                mode === 'REGISTER'
                  ? 'bg-white text-stone-900 shadow-sm'
                  : 'text-stone-500 hover:text-stone-900'
              }`}
            >
              회원가입
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1.5">
                이메일 주소
              </label>
              <input
                type="email"
                required
                placeholder="example@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-amber-500"
              />
            </div>

            {mode === 'REGISTER' && (
              <>
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">
                    닉네임 (활동명)
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="예: 춘천의 밤"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">
                    기본 표시 언어
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPreferredLang('KO')}
                      className={`py-2 rounded-xl text-xs font-bold border ${
                        preferredLang === 'KO'
                          ? 'bg-stone-900 text-white border-stone-900'
                          : 'bg-stone-50 text-stone-600 border-stone-200'
                      }`}
                    >
                      🇰🇷 한국어
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreferredLang('JA')}
                      className={`py-2 rounded-xl text-xs font-bold border ${
                        preferredLang === 'JA'
                          ? 'bg-stone-900 text-white border-stone-900'
                          : 'bg-stone-50 text-stone-600 border-stone-200'
                      }`}
                    >
                      🇯🇵 日本語
                    </button>
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1.5">
                비밀번호
              </label>
              <input
                type="password"
                required
                minLength={4}
                placeholder="4자 이상 입력"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-amber-500"
              />
            </div>

            {errorMsg && (
              <p className="text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded-lg p-2.5">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-stone-300 text-stone-950 font-bold text-sm shadow-sm transition cursor-pointer"
            >
              {loading
                ? '처리 중...'
                : mode === 'LOGIN'
                ? '로그인하기'
                : '가입하고 시작하기'}
            </button>
          </form>

          <div className="pt-2 border-t border-stone-100 text-[11px] text-stone-500 space-y-1">
            <p className="font-semibold text-stone-700">테스트용 기존 계정 안내:</p>
            <p>• 관리자: admin@hanil-story.com (첫 로그인 비밀번호가 자동 등록됨)</p>
            <p>• 샘플 작가: seoul.story@hanil-story.com / kyoto.tea@hanil-story.com</p>
          </div>
        </div>

        <div className="text-center">
          <Link href="/" className="text-xs text-stone-500 hover:text-stone-900 underline">
            ← 로그인 없이 이야기 둘러보기
          </Link>
        </div>
      </div>
    </div>
  );
}