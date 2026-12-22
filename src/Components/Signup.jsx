import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Eye, EyeOff, Mail, Lock, User, PartyPopper, Megaphone } from 'lucide-react';
import { createUserWithEmailAndPassword, updateProfile, signInWithPopup } from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import { authErrorMessage, clearSignupRole, ensureUserProfile, setSignupInterests, setSignupRole } from '../lib/api';
import { INTERESTS } from '../lib/catalog';
import { useAuth } from '../context/AuthContext';
import { Brand, Notice } from './ui';

export default function Signup() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const redirectTo = location.state?.redirectTo || '/event-discovery';

  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [role, setRole] = useState('attendee');
  const [interests, setInterests] = useState([]);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // Stops the redirect below from sending a new organizer to the home feed
  // before the role is saved and the verify page opens.
  const submitting = useRef(false);

  useEffect(() => {
    if (user && !submitting.current) navigate(redirectTo, { replace: true });
  }, [user, navigate, redirectTo]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (error) setError('');
  };

  const toggleInterest = (name) => {
    setInterests((prev) => (prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]));
    if (error) setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const firstName = formData.firstName.trim();
    const lastName = formData.lastName.trim();
    const email = formData.email.trim();

    if (!firstName) return setError('First name is required.');
    if (!lastName) return setError('Last name is required.');
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError('Enter a valid email address.');
    if (formData.password.length < 6) return setError('Password must be at least 6 characters long.');
    if (formData.password !== formData.confirmPassword) return setError('Passwords do not match.');
    if (interests.length < 3) return setError('Pick at least 3 interests and hobbies so we can tune your feed.');

    setLoading(true);
    submitting.current = true;
    setSignupRole(role);
    setSignupInterests(interests);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, formData.password);
      await updateProfile(cred.user, { displayName: `${firstName} ${lastName}` });
      await ensureUserProfile(cred.user, role);
      if (role === 'organizer') {
        navigate('/organizer-verify', { replace: true });
      } else {
        navigate(redirectTo, { replace: true });
      }
    } catch (err) {
      if (String(err?.code || '').startsWith('auth/')) {
        clearSignupRole();
        submitting.current = false;
        setError(authErrorMessage(err));
      } else {
        setError('Your account was created, but we could not save your profile. Check your connection and try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    if (interests.length < 3) return setError('Pick at least 3 interests and hobbies so we can tune your feed.');
    setLoading(true);
    submitting.current = true;
    setSignupRole(role);
    setSignupInterests(interests);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await ensureUserProfile(cred.user, role);
      if (role === 'organizer') {
        navigate('/organizer-verify', { replace: true });
      } else {
        navigate(redirectTo, { replace: true });
      }
    } catch (err) {
      if (String(err?.code || '').startsWith('auth/')) {
        clearSignupRole();
        submitting.current = false;
        setError(
          err?.code === 'auth/operation-not-allowed'
            ? 'Google sign-in is not enabled for this project yet. Please use email and password.'
            : authErrorMessage(err)
        );
      } else {
        setError('Your account was created, but we could not save your profile. Check your connection and try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    'w-full px-3 py-3 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500';

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-50 to-pink-50 flex items-center justify-center py-12 px-4">
      <div className="max-w-md w-full">
        <div className="text-center mb-7">
          <Brand />
          <h2 className="text-3xl font-extrabold text-gray-900 mt-5 mb-2">Create your account</h2>
          <p className="text-gray-600">Join EventPadi and find your people.</p>
        </div>

        <div className="bg-white rounded-2xl shadow-lg p-7 sm:p-8">
          <Notice type="error" message={error} onClose={() => setError('')} />

          <form className="space-y-5" onSubmit={handleSubmit}>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="firstName" className="block text-sm font-medium text-gray-700 mb-1.5">
                  First name
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5" />
                  <input
                    id="firstName"
                    name="firstName"
                    type="text"
                    autoComplete="given-name"
                    value={formData.firstName}
                    onChange={handleChange}
                    className={`${inputClass} pl-10`}
                    placeholder="Ada"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="lastName" className="block text-sm font-medium text-gray-700 mb-1.5">
                  Last name
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5" />
                  <input
                    id="lastName"
                    name="lastName"
                    type="text"
                    autoComplete="family-name"
                    value={formData.lastName}
                    onChange={handleChange}
                    className={`${inputClass} pl-10`}
                    placeholder="Okafor"
                  />
                </div>
              </div>
            </div>

            <div>
              <p className="block text-sm font-medium text-gray-700 mb-1.5">How will you use EventPadi?</p>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { key: 'attendee', title: 'Event goer', text: 'Find events and reserve spots', Icon: PartyPopper },
                  { key: 'organizer', title: 'Event organizer', text: 'Host events after verification', Icon: Megaphone },
                ].map(({ key, title, text, Icon }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setRole(key)}
                    className={`text-left rounded-xl border p-3 transition-colors ${
                      role === key ? 'border-purple-600 bg-purple-50 ring-2 ring-purple-200' : 'border-gray-200 hover:border-purple-300'
                    }`}
                    aria-pressed={role === key}
                  >
                    {React.createElement(Icon, { className: `w-5 h-5 mb-2 ${role === key ? 'text-purple-700' : 'text-gray-500'}` })}
                    <span className="block text-sm font-semibold text-gray-900">{title}</span>
                    <span className="block text-xs text-gray-500 mt-0.5">{text}</span>
                  </button>
                ))}
              </div>
              {role === 'organizer' ? (
                <p className="text-xs text-gray-500 mt-2">
                  You will verify your identity and give details of your event before your events can be published.
                </p>
              ) : null}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <p className="text-sm font-medium text-gray-700">Your interests and hobbies</p>
                <span className="text-xs font-semibold text-purple-600">{interests.length} selected</span>
              </div>
              <p className="text-xs text-gray-500 mb-2">
                Pick at least 3. Your feed will show matching events first, and you can still browse everything else.
              </p>
              <div className="flex flex-wrap gap-2">
                {INTERESTS.map((item) => {
                  const active = interests.includes(item.name);
                  return (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => toggleInterest(item.name)}
                      aria-pressed={active}
                      className={`px-3 py-2 rounded-full text-xs font-semibold border transition-colors ${
                        active
                          ? 'border-purple-600 bg-purple-600 text-white'
                          : 'border-gray-200 bg-white text-gray-700 hover:border-purple-300'
                      }`}
                    >
                      {item.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1.5">
                Email address
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5" />
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={formData.email}
                  onChange={handleChange}
                  className={`${inputClass} pl-10`}
                  placeholder="you@example.com"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5" />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={formData.password}
                  onChange={handleChange}
                  className={`${inputClass} pl-10 pr-10`}
                  placeholder="At least 6 characters"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  aria-label={showPassword ? 'Hide passwords' : 'Show passwords'}
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="confirmPassword" className="block text-sm font-medium text-gray-700 mb-1.5">
                Confirm password
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5" />
                <input
                  id="confirmPassword"
                  name="confirmPassword"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={formData.confirmPassword}
                  onChange={handleChange}
                  className={`${inputClass} pl-10`}
                  placeholder="Type your password again"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-purple-600 hover:bg-purple-700 disabled:bg-purple-400 text-white font-semibold py-3 px-4 rounded-xl transition-colors"
            >
              {loading ? 'Please wait...' : 'Create account'}
            </button>

            <p className="text-xs text-gray-500 text-center">
              By creating an account you agree to use EventPadi respectfully and keep the community safe.
            </p>
          </form>

          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-gray-200" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="px-2 bg-white text-gray-500">Or continue with</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleGoogle}
            disabled={loading}
            className="w-full inline-flex justify-center items-center gap-2 py-2.5 px-4 border border-gray-300 rounded-xl bg-white text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-60"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
            </svg>
            Google
          </button>

          <p className="mt-6 text-sm text-gray-600 text-center">
            Already have an account?{' '}
            <Link to="/login" state={location.state} className="text-purple-600 hover:text-purple-700 font-semibold">
              Sign in
            </Link>
          </p>
        </div>

        <div className="text-center mt-6">
          <Link to="/" className="text-gray-500 hover:text-gray-700 text-sm">
            ← Back to EventPadi
          </Link>
        </div>
      </div>
    </div>
  );
}
