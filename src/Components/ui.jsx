import React from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Loader2, X } from 'lucide-react';

export function Brand({ light = false }) {
  return (
    <Link to="/" className="inline-flex items-center space-x-2">
      <span className="relative w-9 h-9 bg-gradient-to-br from-purple-600 to-pink-500 rounded-xl flex items-center justify-center overflow-hidden">
        <span className="absolute left-0 right-0 top-0 h-1.5 bg-white/95" />
        <span className="absolute left-[30%] right-[30%] top-0 h-3 bg-white rounded-b-md" />
        <span className="absolute left-1 right-1 top-2 bottom-1.5 bg-white rounded-md" />
        <span className="absolute left-[52%] right-[30%] top-2 bottom-[52%] bg-pink-500 rounded-t-md" />
        <span className="absolute left-1 right-1 top-[62%] h-px bg-purple-200" />
      </span>
      <span className={`font-display text-xl font-extrabold tracking-tight ${light ? 'text-white' : 'text-gray-900'}`}>EventPadi</span>
    </Link>
  );
}

export function PageLoader({ label = 'Loading...' }) {
  return (
    <div className="min-h-[50vh] flex flex-col items-center justify-center text-gray-500">
      <Loader2 className="w-7 h-7 text-purple-600 animate-spin" />
      <p className="mt-3 text-sm">{label}</p>
    </div>
  );
}

export function Notice({ type = 'error', message, onClose }) {
  if (!message) return null;
  const isError = type === 'error';
  const Icon = isError ? AlertCircle : CheckCircle2;
  return (
    <div
      className={`flex items-start gap-2 rounded-xl border p-3 mb-4 text-sm ${
        isError ? 'bg-red-50 border-red-200 text-red-700' : 'bg-emerald-50 border-emerald-200 text-emerald-700'
      }`}
    >
      <Icon className="w-5 h-5 flex-shrink-0 mt-0.5" />
      <p className="flex-1">{message}</p>
      {onClose ? (
        <button onClick={onClose} className="opacity-70 hover:opacity-100" aria-label="Dismiss">
          <X className="w-4 h-4" />
        </button>
      ) : null}
    </div>
  );
}

export function Avatar({ name = '', src, size = 'md', className = '' }) {
  const sizes = { sm: 'w-8 h-8 text-xs', md: 'w-10 h-10 text-sm', lg: 'w-16 h-16 text-xl' };
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  const initials = parts.length ? (parts[0][0] + (parts[1] ? parts[1][0] : '')).toUpperCase() : '?';
  if (src) {
    return (
      <img
        src={src}
        alt={name || 'Profile photo'}
        className={`${sizes[size]} rounded-full object-cover flex-shrink-0 bg-purple-100 ${className}`}
      />
    );
  }
  return (
    <span
      className={`${sizes[size]} rounded-full bg-purple-100 text-purple-700 font-bold flex items-center justify-center flex-shrink-0 ${className}`}
    >
      {initials}
    </span>
  );
}

export function EmptyState({ icon, title, message, action }) {
  const Icon = typeof icon === 'function' || (icon && typeof icon === 'object' && icon.$$typeof) ? icon : null;
  return (
    <div className="bg-white border border-gray-100 rounded-2xl p-10 text-center">
      {Icon ? (
        <div className="w-12 h-12 rounded-full bg-purple-50 flex items-center justify-center mx-auto mb-3">
          <Icon className="w-6 h-6 text-purple-600" />
        </div>
      ) : null}
      <h3 className="text-lg font-bold text-gray-900">{title}</h3>
      {message ? <p className="text-sm text-gray-500 mt-1 max-w-md mx-auto">{message}</p> : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function Field({ label, error, className = '', ...props }) {
  return (
    <label className="block">
      {label ? <span className="block text-sm font-medium text-gray-700 mb-1.5">{label}</span> : null}
      <input
        {...props}
        className={`w-full px-3.5 py-2.5 border rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent ${
          error ? 'border-red-400' : 'border-gray-300'
        } ${className}`}
      />
      {error ? <span className="block text-xs text-red-600 mt-1">{error}</span> : null}
    </label>
  );
}

export function Modal({ open, title, onClose, children, wide = false }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        className={`bg-white w-full ${wide ? 'max-w-2xl' : 'max-w-lg'} rounded-t-2xl sm:rounded-2xl shadow-xl max-h-[90vh] overflow-y-auto`}
      >
        <div className="flex items-center justify-between p-5 border-b border-gray-100 sticky top-0 bg-white rounded-t-2xl">
          <h3 className="text-lg font-bold text-gray-900">{title}</h3>
          <button onClick={onClose} className="p-1 text-gray-500 hover:text-gray-800" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function Button({ title, icon: Icon, variant = 'primary', onClick, loading, disabled, className = '', type = 'button' }) {
  const base =
    'inline-flex items-center justify-center gap-2 font-semibold rounded-xl transition-colors disabled:opacity-60';
  const styles =
    variant === 'outline'
      ? 'border border-purple-600 text-purple-700 bg-white hover:bg-purple-50'
      : 'bg-purple-600 hover:bg-purple-700 text-white';
  return (
    <button type={type} onClick={onClick} disabled={disabled || loading} className={`${base} ${styles} px-4 py-2.5 text-sm ${className}`}>
      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : Icon ? <Icon className="w-4 h-4" /> : null}
      {title}
    </button>
  );
}

export function Chip({ active, children, ...props }) {
  return (
    <button
      {...props}
      className={`px-3.5 py-1.5 rounded-full text-sm font-medium border transition-colors ${
        active
          ? 'bg-purple-600 border-purple-600 text-white'
          : 'bg-white border-gray-200 text-gray-700 hover:border-purple-300'
      }`}
    >
      {children}
    </button>
  );
}
