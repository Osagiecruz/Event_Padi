import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Menu, X, LogOut, Moon, Sun, ShieldCheck, LayoutDashboard, Bell } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { isAdminProfile, isOrganizerProfile, subscribeNotifications, subscribeEvents } from '../lib/api';
import { showDueReminders } from '../lib/reminderRunner';
import { Avatar, Brand } from './ui';

const NAV = [
  { label: 'Home', path: '/' },
  { label: 'Discover', path: '/event-discovery' },
  { label: 'Community', path: '/community' },
  { label: 'Chats', path: '/contact-chat' },
  { label: 'Profile', path: '/profile' },
];

export default function Layout() {
  const { user, profile, displayName, signOut } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [events, setEvents] = useState([]);
  const navigate = useNavigate();

  // Unread notification count for the bell in the header.
  useEffect(() => {
    if (!user) {
      setUnread(0);
      return undefined;
    }
    return subscribeNotifications(user.uid, (list) =>
      setUnread((list || []).filter((n) => !n.read).length)
    );
  }, [user]);

  // Events feed for reminders and the list of saved / RSVP events.
  useEffect(() => {
    if (!user) {
      setEvents([]);
      return undefined;
    }
    return subscribeEvents(setEvents, undefined, user.uid);
  }, [user]);

  // Browser reminders fire while the site is open. The check runs often so a
  // reminder is never more than a short time late.
  useEffect(() => {
    if (!user) return undefined;
    const run = () => {
      try {
        showDueReminders(events, profile);
      } catch {
        // Reminders must never break the page.
      }
    };
    run();
    const timer = setInterval(run, 30000);
    return () => clearInterval(timer);
  }, [user, events, profile]);

  const admin = isAdminProfile(profile);
  const organizer = isOrganizerProfile(profile);

  const nav = NAV.filter((item) => item.path === '/' || user).concat(
    organizer && !admin ? [{ label: 'Dashboard', path: '/organizer' }] : [],
    admin ? [{ label: 'Admin', path: '/admin' }] : []
  );

  const handleSignOut = async () => {
    await signOut();
    setMenuOpen(false);
    navigate('/');
  };

  const linkClass = ({ isActive }) =>
    `text-sm font-medium transition-colors ${isActive ? 'text-purple-600' : 'text-gray-600 hover:text-purple-600'}`;

  return (
    <div className="min-h-screen flex flex-col bg-[#f8f7fc]">
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-gray-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Brand />

          <nav className="hidden md:flex items-center space-x-6">
            {nav.map((item) => (
              <NavLink key={item.path} to={item.path} end={item.path === '/'} className={linkClass}>
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden md:flex items-center space-x-3">
            {user ? (
              <Link
                to="/notifications"
                className="relative p-2 rounded-xl text-gray-600 hover:bg-gray-100"
                aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
                title="Notifications"
              >
                <Bell className="w-5 h-5" />
                {unread > 0 ? (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-purple-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {unread > 9 ? '9+' : unread}
                  </span>
                ) : null}
              </Link>
            ) : null}
            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl text-gray-600 hover:bg-gray-100"
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Light mode' : 'Dark mode'}
            >
              {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
            {user ? (
              <>
                <Link to="/profile" className="flex items-center space-x-2">
                  <Avatar name={displayName || user.email} src={profile?.photoURL} size="sm" />
                  <span className="text-sm font-medium text-gray-700 max-w-[140px] truncate">{displayName}</span>
                </Link>
                <button
                  onClick={handleSignOut}
                  className="flex items-center gap-1 text-sm font-medium text-gray-500 hover:text-purple-600"
                >
                  <LogOut className="w-4 h-4" /> Sign out
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="text-sm font-medium text-gray-600 hover:text-purple-600 px-3 py-2">
                  Login
                </Link>
                <Link
                  to="/signup"
                  className="bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-xl text-sm font-semibold transition-colors"
                >
                  Get started
                </Link>
              </>
            )}
          </div>

          <div className="md:hidden flex items-center gap-1">
            {user ? (
              <Link
                to="/notifications"
                className="relative p-2 text-gray-700"
                aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
              >
                <Bell className="w-5 h-5" />
                {unread > 0 ? (
                  <span className="absolute top-1 right-1 min-w-[14px] h-3.5 px-0.5 rounded-full bg-purple-600 text-white text-[9px] font-bold flex items-center justify-center">
                    {unread > 9 ? '9+' : unread}
                  </span>
                ) : null}
              </Link>
            ) : null}
            <button
              onClick={toggleTheme}
              className="p-2 text-gray-700"
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
            <button
              className="p-2 text-gray-700"
              onClick={() => setMenuOpen(!menuOpen)}
              aria-label="Toggle menu"
            >
              {menuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>

        {menuOpen ? (
          <div className="md:hidden border-t border-gray-100 bg-white px-4 py-3 space-y-1">
            {nav.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === '/'}
                onClick={() => setMenuOpen(false)}
                className={({ isActive }) =>
                  `block px-3 py-2 rounded-lg text-sm font-medium ${
                    isActive ? 'bg-purple-50 text-purple-700' : 'text-gray-700 hover:bg-gray-50'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
            {user ? (
              <button
                onClick={handleSignOut}
                className="w-full text-left flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-red-600 hover:bg-red-50"
              >
                <LogOut className="w-4 h-4" /> Sign out
              </button>
            ) : (
              <div className="flex gap-2 pt-2">
                <Link
                  to="/login"
                  onClick={() => setMenuOpen(false)}
                  className="flex-1 text-center px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700"
                >
                  Login
                </Link>
                <Link
                  to="/signup"
                  onClick={() => setMenuOpen(false)}
                  className="flex-1 text-center px-4 py-2 rounded-xl bg-purple-600 text-sm font-semibold text-white"
                >
                  Get started
                </Link>
              </div>
            )}
          </div>
        ) : null}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="bg-gray-900 text-white py-10 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="text-center md:text-left">
              <div className="flex items-center justify-center md:justify-start">
                <Brand light />
              </div>
              <p className="text-gray-400 text-sm mt-3 max-w-sm">
                Find events, join communities and go together. Also available on the EventPadi mobile app.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-gray-300">
              <Link to="/event-discovery" className="hover:text-white">Discover events</Link>
              <Link to="/community" className="hover:text-white">Community</Link>
              <Link to="/contact-chat" className="hover:text-white">Chats</Link>
              <Link to="/profile" className="hover:text-white">Profile</Link>
            </div>
          </div>
          <div className="border-t border-gray-800 mt-8 pt-6 text-center md:text-left">
            <p className="text-gray-500 text-sm">© {new Date().getFullYear()} EventPadi. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
