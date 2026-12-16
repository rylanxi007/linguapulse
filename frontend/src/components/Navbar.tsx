import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, LogOut, UserCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const Navbar: React.FC = () => {
  const { profile, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const isAdminRoute = location.pathname.startsWith('/admin');
  const isHome = location.pathname === '/';
  const isMainTab =
    location.pathname.startsWith('/assistant') ||
    location.pathname.startsWith('/impromptu') ||
    location.pathname.startsWith('/library');

  const handleLogout = () => {
    logout();
    navigate(isAdminRoute ? '/admin' : '/');
  };

  if (isAdminRoute) {
    return (
      <header className="sticky top-0 z-40 border-b border-[#141E30]/[0.07] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <img
              src="/logo.jpg"
              alt="语脉 LinguaPulse Logo"
              className="h-8 w-8 rounded-xl object-cover shadow-2xs ring-1 ring-[#141E30]/[0.08]"
            />
            <span className="text-base font-bold text-[#141E30]">语脉</span>
            <span className="text-[#141E30]/20">/</span>
            <span className="text-xs font-semibold text-[#5A6577]">系统运营与大模型管理后台</span>
          </div>

          <div className="flex items-center gap-3">
            {profile?.user.role === 'admin' && (
              <>
                <span className="text-xs text-[#5A6577]">
                  管理员：<strong className="text-[#141E30]">{profile.user.nickname}</strong>
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  title="退出管理员登录"
                  className="inline-flex items-center gap-1 rounded-full border border-[#141E30]/12 bg-white px-3 py-1 text-xs font-medium text-[#5A6577] transition-colors hover:bg-[#F7F6F2] hover:text-[#141E30] cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>退出</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className="z-30 shrink-0 mx-auto w-full max-w-[440px] bg-[#F6F7F9]/92 px-5 pt-3.5 pb-2 backdrop-blur-xl">
      <div className="flex h-10 items-center justify-between">
        {isHome || isMainTab ? (
          <Link to={profile ? '/assistant' : '/'} className="group flex items-center gap-2.5">
            <img
              src="/logo.jpg"
              alt="语脉 LinguaPulse Logo"
              className="h-8 w-8 rounded-[10px] object-cover shadow-[0_3px_10px_-3px_rgba(19,46,53,0.16)] ring-1 ring-[#132E35]/[0.06] transition-transform group-active:scale-95"
            />
            <span className="font-editorial text-[19px] font-semibold tracking-tight text-[#132E35]">
              语脉
            </span>
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 rounded-full bg-white py-1.5 pl-2.5 pr-3 text-xs font-semibold text-[#5C6B77] shadow-[0_2px_8px_-2px_rgba(19,46,53,0.06)] ring-1 ring-[#132E35]/[0.06] transition-all hover:text-[#132E35] active:scale-95 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>返回</span>
          </button>
        )}

        <div className="flex items-center gap-2">
          {profile ? (
            <>
              <Link
                to="/assistant"
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-[#132E35] shadow-[0_2px_10px_-3px_rgba(19,46,53,0.08)] ring-1 ring-[#132E35]/[0.06] transition-colors hover:bg-[#FAFBFD]"
              >
                <UserCircle2 className="h-3.5 w-3.5 text-[#FF8A2B]" />
                <span className="max-w-[74px] truncate">{profile.user.nickname}</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                title="退出登录"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#7F8C99] ring-1 ring-[#132E35]/[0.06] transition-colors hover:text-[#132E35] cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </>
          ) : (
            !location.pathname.startsWith('/auth') && (
              <Link
                to="/auth?mode=login"
                className="rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-[#132E35] shadow-[0_2px_10px_-3px_rgba(19,46,53,0.08)] ring-1 ring-[#132E35]/[0.07] transition-all hover:bg-[#FAFBFD] active:scale-95"
              >
                登录
              </Link>
            )
          )}
        </div>
      </div>
    </header>
  );
};
