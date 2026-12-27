import { useEffect, useRef, useState } from 'react';
import { Bell, Check, CheckCheck, Truck } from 'lucide-react';
import { UserNotification } from '../types/store';
import { formatDateTime } from '../lib/validation';

interface ShopperNotificationsBellProps {
  notifications: UserNotification[];
  onMarkRead: (notifId: string) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onOpenOrders: () => void;
}

export function ShopperNotificationsBell({
  notifications,
  onMarkRead,
  onMarkAllRead,
  onOpenOrders,
}: ShopperNotificationsBellProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Order notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
        aria-expanded={open}
        className="relative w-10 h-10 flex items-center justify-center text-[var(--color-ink)] hover:bg-[var(--color-surface)] border border-[var(--color-hairline)] transition-colors cursor-pointer"
      >
        <Bell size={16} />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#B91C1C] text-white text-[10px] font-semibold leading-none flex items-center justify-center tabular-nums"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Order status notifications"
          className="absolute right-0 mt-2 w-80 sm:w-96 max-w-[calc(100vw-2rem)] bg-white border border-[var(--color-hairline)] shadow-xl z-50"
        >
          <div className="px-4 py-3 border-b border-[var(--color-hairline)] flex items-center justify-between gap-3">
            <span className="text-xs font-semibold text-[var(--color-ink)]">
              Order Alerts
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void onMarkAllRead()}
                className="inline-flex items-center gap-1 text-[11px] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] transition-colors cursor-pointer whitespace-nowrap"
              >
                <CheckCheck size={13} />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-[var(--color-hairline)]">
            {notifications.length === 0 ? (
              <div className="py-10 px-4 text-center">
                <p className="text-sm font-medium text-[var(--color-ink)] mb-1">
                  No alerts yet
                </p>
                <p className="text-xs text-[var(--color-ink-muted)]">
                  Updates will appear here when your order status changes or ships.
                </p>
              </div>
            ) : (
              notifications.map((notif) => (
                <div
                  key={notif.id}
                  className={`p-4 transition-colors ${
                    notif.read ? 'bg-white' : 'bg-[var(--color-surface)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (!notif.read) void onMarkRead(notif.id);
                      setOpen(false);
                      onOpenOrders();
                    }}
                    className="w-full text-left space-y-1.5 cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--color-ink)] font-mono">
                        {notif.orderNumber}
                      </span>
                      <span className="text-[11px] text-[var(--color-ink-subtle)] shrink-0">
                        {formatDateTime(notif.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--color-ink)] leading-relaxed">
                      {notif.message}
                    </p>
                    {notif.trackingNumber && (
                      <p className="inline-flex items-center gap-1.5 text-[11px] text-[var(--color-bronze)] font-mono">
                        <Truck size={12} />
                        Tracking: {notif.trackingNumber}
                      </p>
                    )}
                  </button>
                  {!notif.read && (
                    <div className="pt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => void onMarkRead(notif.id)}
                        className="inline-flex items-center gap-1 text-[11px] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] cursor-pointer"
                      >
                        <Check size={12} />
                        Mark as read
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
