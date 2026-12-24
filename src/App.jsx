import React from 'react';
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import Layout from './Components/Layout';
import ProtectedRoute from './Components/ProtectedRoute';
import Home from './Components/Home';
import EventDiscovery from './Components/EventDiscovery';
import EventDetails from './Components/EventDetails';
import ContactChat from './Components/ContactChat';
import Community from './Components/Community';
import GroupDetail from './Components/GroupDetail';
import { Compass } from 'lucide-react';
import Profile from './Components/Profile';
import CreateEvent from './Components/CreateEvent';
import OrganizerVerify from './Components/OrganizerVerify';
import OrganizerDashboard from './Components/OrganizerDashboard';
import OrganizerCheckIn from './Components/CheckIn';
import Ticket from './Components/Ticket';
import Notifications from './Components/Notifications';
import Admin from './Components/Admin';
import Signup from './Components/Signup';
import Login from './Components/Login';

function NotFound() {
  return (
    <div className="max-w-lg mx-auto px-4 py-24 text-center">
      <div className="w-14 h-14 rounded-2xl bg-purple-50 flex items-center justify-center mx-auto mb-4">
        <Compass className="w-7 h-7 text-purple-600" />
      </div>
      <h1 className="text-3xl font-extrabold text-gray-900">Page not found</h1>
      <p className="text-gray-500 mt-2">The page you are looking for does not exist.</p>
      <Link
        to="/"
        className="inline-block mt-6 bg-purple-600 hover:bg-purple-700 text-white px-6 py-3 rounded-xl font-semibold"
      >
        Back to home
      </Link>
    </div>
  );
}

const App = () => (
  <BrowserRouter>
    <ThemeProvider>
      <AuthProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<Home />} />
            <Route
              path="/event-discovery"
              element={
                <ProtectedRoute>
                  <EventDiscovery />
                </ProtectedRoute>
              }
            />
            {/* Public page: anyone can view a published event. Sign-in is asked
                only for actions like reserve, save, chat or ask a question. */}
            <Route path="/event-details/:eventId" element={<EventDetails />} />
            <Route
              path="/ticket/:eventId"
              element={
                <ProtectedRoute>
                  <Ticket />
                </ProtectedRoute>
              }
            />
            <Route
              path="/notifications"
              element={
                <ProtectedRoute>
                  <Notifications />
                </ProtectedRoute>
              }
            />
            <Route
              path="/contact-chat"
              element={
                <ProtectedRoute>
                  <ContactChat />
                </ProtectedRoute>
              }
            />
            <Route
              path="/community"
              element={
                <ProtectedRoute>
                  <Community />
                </ProtectedRoute>
              }
            />
            <Route
              path="/community/:gid"
              element={
                <ProtectedRoute>
                  <GroupDetail />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <Profile />
                </ProtectedRoute>
              }
            />
            <Route
              path="/create-event"
              element={
                <ProtectedRoute>
                  <CreateEvent />
                </ProtectedRoute>
              }
            />
            <Route
              path="/organizer"
              element={
                <ProtectedRoute>
                  <OrganizerDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/organizer/check-in"
              element={
                <ProtectedRoute>
                  <OrganizerCheckIn />
                </ProtectedRoute>
              }
            />
            <Route
              path="/organizer-verify"
              element={
                <ProtectedRoute>
                  <OrganizerVerify />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <ProtectedRoute>
                  <Admin />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<NotFound />} />
          </Route>
          <Route path="/signup" element={<Signup />} />
          <Route path="/login" element={<Login />} />
        </Routes>
      </AuthProvider>
    </ThemeProvider>
  </BrowserRouter>
);

export default App;
