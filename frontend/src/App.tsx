import React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { BottomTabBar } from './components/BottomTabBar';
import { LandingPage } from './pages/LandingPage';
import { QuizPage } from './pages/QuizPage';
import { ResultPage } from './pages/ResultPage';
import { AuthPage } from './pages/AuthPage';
import { AssistantPage } from './pages/AssistantPage';
import { LibraryPage } from './pages/LibraryPage';
import { ImpromptuPage } from './pages/ImpromptuPage';
import { AdminPage } from './pages/AdminPage';

const AppShell: React.FC = () => {
  const location = useLocation();
  const isAdmin = location.pathname.startsWith('/admin');

  if (isAdmin) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F6F4EF]">
        <Navbar />
        <div className="flex-1">
          <Routes>
            <Route path="/admin" element={<AdminPage />} />
          </Routes>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-center sm:py-5">
      <div className="app-shell-canvas relative flex h-[100dvh] w-full max-w-[440px] flex-col overflow-hidden bg-[#F6F7F9] sm:h-[min(860px,calc(100vh-40px))] sm:rounded-[38px] sm:ring-1 sm:ring-[#132E35]/[0.07] sm:shadow-[0_28px_70px_-18px_rgba(19,46,53,0.16)]">
        <Navbar />
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/quiz" element={<QuizPage />} />
            <Route path="/result/:id" element={<ResultPage />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/assistant" element={<AssistantPage />} />
            <Route path="/impromptu" element={<ImpromptuPage />} />
            <Route path="/library" element={<LibraryPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
        <BottomTabBar />
      </div>
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppShell />
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
