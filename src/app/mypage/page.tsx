'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

type UserProfile = {
  id: string;
  email: string;
  nickname: string;
  preferredLang: 'KO' | 'JA';
  role: 'LISTENER' | 'CREATOR' | 'SUPER_ADMIN';
  createdAt: string;
  creator: {
    id: string;
    avatarEmoji: string;
    nameKo: string;
    seriesKo: string;
    regionKo: string;
  } | null;
};

export default function MyPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const [nickname, setNickname] = useState('');
  const [preferredLang, setPreferredLang] = useState<'KO' | 'JA'>('KO');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    fetch('/api/auth/profile')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.user) {
          setProfile(data.user);
          setNickname(data.user.nickname);
          setPreferredLang(data.user.preferredLang);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setSaving(true);

    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nickname,
          preferredLang,
          currentPassword,
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: 'err', text: data.error || '저장에 실패했습니다.' });
        return;
      }
      setProfile(data.user);
      setCurrentPassword('');
      setNewPassword('');
      setNotice({ type: 'ok', text: '내 정보가 성공적으로 수정되었습니다.' });
    } catch {
      setNotice({ type: 'err', text: '네트워크 오류가 발생했습니다.' });
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/?loggedOut=1');
    router.refresh();
  };

  const roleBadge = (role: UserProfile['role']) => {
    if (role === 'SUPER_ADMIN') {
      return { label: '👑 총괄관리자', cls: 'bg-purple-100 text-purple-800 border-purple-200' };
    }
    if (role === 'CREATOR') {
      return { label: '🎙️ 크리에이터 (작가)', cls: 'bg-amber-100 text-amber-900 border-amber-200' };
    }
    return { label: '🎧 청취자 회원', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-stone-50 flex items-center justify-center text-sm text-stone-500">
        내 계정 정보를 불러오는 중...
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-stone-50 flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-white border border-stone-200 rounded-2xl p-8 text-center space-y-4 shadow-sm">
          <p className="text-3xl">🔒</p>
          <h2 className="text-lg font-bold text-stone-900">현재 로그아웃 상태입니다</h2>
          <p className="text-xs text-stone-500">
            내 정보를 확인하거나 수정하려면 먼저 로그인해 주세요.
          </p>
          <div className="flex justify-center gap-2 pt-2">
            <Link
              href="/login"
              className="px-5 py-2.5 rounded-full text-xs font-bold bg-amber-500 hover:bg-amber-400 text-stone-950"
            >
              로그인 / 회원가입
            </Link>
            <Link
              href="/"
              className="px-4 py-2.5 rounded-full text-xs font-semibold bg-stone-100 text-stone-700"
            >
              메인으로
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const badge = roleBadge(profile.role);

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900 pb-16">
      <header className="sticky top-0 z-20 bg-white/90 backdrop-blur border-b border-stone-200">
        <div className="max-w-2xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xl">👤</span>
            <h1 className="font-bold text-lg text-stone-900">내 정보 관리</h1>
          </div>
          <Link
            href="/"
            className="text-xs font-semibold px-3 py-1.5 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-700"
          >
            ← 메인으로
          </Link>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 pt-8 space-y-6">
        {/* 현재 로그인 계정 요약 카드 */}
        <section className="bg-white border border-stone-200 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-start justify-between flex-wrap gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-500" />
                <span className="text-xs font-bold text-emerald-700">현재 로그인 중</span>
                <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${badge.cls}`}>
                  {badge.label}
                </span>
              </div>
              <h2 className="text-xl font-bold text-stone-900 pt-1">{profile.nickname}</h2>
              <p className="text-xs text-stone-500">{profile.email}</p>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-stone-100 hover:bg-red-50 hover:text-red-600 text-stone-700 transition"
            >
              로그아웃
            </button>
          </div>

          <div className="pt-3 border-t border-stone-100 flex items-center justify-between flex-wrap gap-2 text-xs text-stone-500">
            <span>
              가입일: {new Date(profile.createdAt).toLocaleDateString('ko-KR')}
            </span>
            {profile.creator ? (
              <Link
                href="/studio"
                className="font-bold text-amber-700 hover:underline"
              >
                🎙️ 내 채널({profile.creator.seriesKo}) 스튜디오 바로가기 →
              </Link>
            ) : (
              <Link
                href="/studio"
                className="font-bold text-amber-700 hover:underline"
              >
                + 작가 채널 개설하고 이야기 올리기 →
              </Link>
            )}
          </div>
        </section>

        {/* 기본 정보 및 비밀번호 수정 폼 */}
        <form
          onSubmit={handleSave}
          className="bg-white border border-stone-200 rounded-2xl p-6 shadow-sm space-y-5"
        >
          <h3 className="text-base font-bold text-stone-900">기본 프로필 수정</h3>

          <div>
            <label className="block text-xs font-bold text-stone-500 mb-1">
              이메일 아이디 (변경 불가)
            </label>
            <input
              type="text"
              disabled
              value={profile.email}
              className="w-full rounded-xl border border-stone-200 bg-stone-100 px-3.5 py-2.5 text-sm text-stone-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">
              닉네임 (활동명) *
            </label>
            <input
              type="text"
              required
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
                className={`py-2.5 rounded-xl text-xs font-bold border transition ${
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
                className={`py-2.5 rounded-xl text-xs font-bold border transition ${
                  preferredLang === 'JA'
                    ? 'bg-stone-900 text-white border-stone-900'
                    : 'bg-stone-50 text-stone-600 border-stone-200'
                }`}
              >
                🇯🇵 日本語
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-stone-100 space-y-3">
            <p className="text-xs font-bold text-stone-700">
              비밀번호 변경 (변경할 경우에만 입력)
            </p>
            <input
              type="password"
              placeholder="현재 비밀번호"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-amber-500"
            />
            <input
              type="password"
              placeholder="새 비밀번호 (4자 이상)"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-amber-500"
            />
          </div>

          {notice && (
            <div
              className={`p-3 rounded-xl text-xs font-semibold border ${
                notice.type === 'ok'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-red-50 text-red-700 border-red-200'
              }`}
            >
              {notice.text}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-stone-300 text-stone-950 font-bold text-sm shadow-sm transition cursor-pointer"
          >
            {saving ? '저장 중...' : '변경사항 저장하기'}
          </button>
        </form>
      </main>
    </div>
  );
}