import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell, BellRing, CheckCheck, MessageCircle, Ticket, CalendarDays, ArrowRight,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  subscribeNotifications, markNotificationRead, subscribeEvents,
} from '../lib/api';
import { timeAgo, toDate, formatDate, formatTime } from '../lib/format';
import { buildReminders } from '../lib/reminders';
import {
  browserRemindersSupported, remindersAreOn, remindersBlocked,
  enableReminders, disableReminders,
} from '../lib/reminderRunner';

function iconFor(type) {
  if (type === 'chat_request' || type === 'chat_accepted' || type === 'chat_message') return MessageCircle;
  if (type === 'registration') return Ticket;
  return Bell;
}

export default function Notifications() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [events, setEvents] = useState([]);
  const [remindersOn, setRemindersOn] = useState(false);
  const [reminderMessage, setReminderMessage] = useState('');

  useEffect(() => {
    setRemindersOn(remindersAreOn());
  }, []);

  useEffect(() => {
    if (!user) return undefined;
    return subscribeNotifications(user.uid, setNotifications);
  }, [user]);

  useEffect(() => {
    if (!user) return undefined;
    return subscribeEvents(setEvents, undefined, user.uid);
  }, [user]);

  const unread = notifications.filter((n) => !n.read).length;

  const reminders = useMemo(
    () =>
      buildReminders(events, {
        savedIds: profile?.favoriteEventIds || [],
        goingIds: profile?.rsvpEventIds || [],
      }).filter((r) => r.triggerAt.getTime() > Date.now()),
    [events, profile?.favoriteEventIds, profile?.rsvpEventIds]
  );

  const openNotification = async (item) => {
    if (!item.read) {
      try {
        await markNotificationRead(item.id);
      } catch {
        // Opening still works even if the read flag fails.
      }
    }
    if (item.conversationId) navigate(`/contact-chat?cid=${item.conversationId}`);
    else if (item.eventId) navigate(`/event-details/${item.eventId}`);
  };

  const markAllRead = async () => {
    const list = notifications.filter((n) => !n.read);
    await Promise.all(list.map((n) => markNotificationRead(n.id).catch(() => {})));
  };

  const turnOnReminders = async () => {
    setReminderMessage('');
    const result = await enableReminders();
    setRemindersOn(remindersAreOn());
    setReminderMessage(result.message);
  };

  const turnOffReminders = () => {
    disableReminders();
    setRemindersOn(false);
    setReminderMessage('Reminders are off.');
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex items-start justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Bell className="w-6 h-6 text-purple-600" /> Notifications
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            {unread > 0 ? `${unread} unread` : 'You are all caught up.'}
          </p>
        </div>
        {unread > 0 ? (
          <button
            onClick={markAllRead}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-purple-600 hover:text-purple-700 px-3 py-2 rounded-xl hover:bg-purple-50"
          >
            <CheckCheck className="w-4 h-4" /> Mark all as read
          </button>
        ) : null}
      </div>

      {/* Event reminders */}
      <section className="bg-white rounded-2xl border border-gray-100 p-5 mb-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
              <BellRing className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-semibold text-gray-900">Event reminders</h2>
              <p className="text-sm text-gray-500 mt-0.5">
                Get a reminder 1 day and 1 hour before events you saved or RSVP'd to.
                Browser reminders show while EventPadi is open in this browser.
              </p>
            </div>
          </div>
          {!browserRemindersSupported() ? (
            <span className="text-xs text-gray-400 shrink-0">Not supported</span>
          ) : remindersOn ? (
            <button
              onClick={turnOffReminders}
              className="shrink-0 text-sm font-semibold px-3 py-2 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50"
            >
              Turn off
            </button>
          ) : (
            <button
              onClick={turnOnReminders}
              disabled={remindersBlocked()}
              className="shrink-0 text-sm font-semibold px-3 py-2 rounded-xl bg-purple-600 text-white hover:bg-purple-700 disabled:opacity-50"
            >
              Turn on
            </button>
          )}
        </div>

        {reminderMessage ? (
          <p className="text-sm text-purple-700 bg-purple-50 rounded-xl px-3 py-2 mt-3">{reminderMessage}</p>
        ) : null}
        {!browserRemindersSupported() ? (
          <p className="text-sm text-gray-500 mt-3">
            This browser cannot show reminders. Add events to your calendar from the event page instead.
          </p>
        ) : remindersBlocked() && !remindersOn ? (
          <p className="text-sm text-amber-700 bg-amber-50 rounded-xl px-3 py-2 mt-3">
            Notifications are blocked for this site. Allow them in your browser settings to turn on reminders.
          </p>
        ) : null}

        {reminders.length > 0 ? (
          <div className="mt-4 border-t border-gray-100 pt-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-2">
              Upcoming reminders
            </p>
            <ul className="divide-y divide-gray-50">
              {reminders.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <CalendarDays className="w-4 h-4 text-purple-500 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-800 truncate">{r.eventTitle}</p>
                      <p className="text-xs text-gray-500">
                        {r.label} · {formatDate(r.triggerAt, { weekday: 'short', day: 'numeric', month: 'short' })} · {formatTime(r.triggerAt)}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => navigate(`/event-details/${r.eventId}`)}
                    className="text-xs font-semibold text-purple-600 hover:text-purple-700 shrink-0 inline-flex items-center gap-1"
                  >
                    View <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="text-sm text-gray-400 mt-4 border-t border-gray-100 pt-4">
            Save an event or RSVP to see its reminders here.
          </p>
        )}
      </section>

      {/* Notification list */}
      <section className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        {notifications.length === 0 ? (
          <div className="text-center py-14 px-4">
            <Bell className="w-10 h-10 text-gray-200 mx-auto mb-3" />
            <p className="font-semibold text-gray-700">No notifications yet</p>
            <p className="text-sm text-gray-500 mt-1">
              Chat requests, accepted chats and RSVP updates will show here.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-gray-50">
            {notifications.map((item) => {
              const Icon = iconFor(item.type);
              return (
                <li key={item.id}>
                  <button
                    onClick={() => openNotification(item)}
                    className={`w-full text-left flex items-start gap-3 px-5 py-4 hover:bg-gray-50 transition-colors ${
                      item.read ? '' : 'bg-purple-50/60'
                    }`}
                  >
                    <div className="w-10 h-10 rounded-full bg-purple-50 text-purple-600 flex items-center justify-center shrink-0 overflow-hidden">
                      {item.actorPhoto ? (
                        <img src={item.actorPhoto} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <Icon className="w-5 h-5" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm ${item.read ? 'text-gray-600' : 'text-gray-900 font-semibold'}`}>
                        {item.message || 'New notification'}
                      </p>
                      <p className="text-xs text-gray-400 mt-1">{timeAgo(toDate(item.createdAt))}</p>
                    </div>
                    {!item.read ? (
                      <span className="w-2 h-2 rounded-full bg-purple-600 mt-1.5 shrink-0" />
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
