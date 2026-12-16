import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BookMarked, Mic, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const TAB_ROUTES = ['/assistant', '/impromptu', '/library'];

export const BottomTabBar: React.FC = () => {
  const { profile } = useAuth();
  const location = useLocation();

  const visible =
    Boolean(profile) && TAB_ROUTES.some((r) => location.pathname.startsWith(r));

  if (!visible) return null;

  const isImpromptu = location.pathname.startsWith('/impromptu');
  const isAssistant = location.pathname.startsWith('/assistant');
  const isLibrary = location.pathname.startsWith('/library');

  const items = [
    { to: '/impromptu', label: '即兴练', icon: Mic, active: isImpromptu },
    { to: '/assistant', label: 'AI助手', icon: Sparkles, active: isAssistant, featured: true },
    { to: '/library', label: '素材库', icon: BookMarked, active: isLibrary },
  ];

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-3.5 z-30 flex justify-center px-5">
      <nav
        aria-label="主导航"
        className="pointer-events-auto grid w-full max-w-[340px] grid-cols-3 items-center gap-1 rounded-full bg-white/95 p-1.5 backdrop-blur-xl shadow-[0_12px_32px_-8px_rgba(19,46,53,0.15),0_2px_8px_-2px_rgba(19,46,53,0.05)] ring-1 ring-[#132E35]/[0.06]"
      >
        {items.map(({ to, label, icon: Icon, active, featured }) => (
          <Link
            key={to}
            to={to}
            className={`flex flex-col items-center justify-center rounded-full py-2 transition-all duration-250 active:scale-95 ${
              active
                ? 'bg-[#F2F4F7] text-[#FF8A2B]'
                : featured
                  ? 'text-[#132E35] hover:bg-[#F6F7F9]'
                  : 'text-[#5C6B77] hover:bg-[#F6F7F9] hover:text-[#132E35]'
            }`}
          >
            <Icon
              className={`h-[19px] w-[19px] ${
                active ? 'stroke-[2.25] text-[#FF8A2B]' : 'stroke-[1.85]'
              }`}
            />
            <span
              className={`mt-0.5 text-[10.5px] leading-tight ${
                active ? 'font-bold text-[#FF8A2B]' : 'font-medium'
              }`}
            >
              {label}
            </span>
          </Link>
        ))}
      </nav>
    </div>
  );
};
