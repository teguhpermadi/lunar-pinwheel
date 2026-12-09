import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import AcademicYearSelector from '../common/AcademicYearSelector';
import { PanelLeftClose, Menu, Bell, MessageSquare } from 'lucide-react';
import { AppNotification, notificationApi } from '@/lib/api';

interface HeaderProps {
    toggleSidebar: () => void;
    toggleMobileSidebar: () => void;
    isSidebarCollapsed: boolean;
    hideSidebarToggle?: boolean;
}

export default function Header({ toggleSidebar, toggleMobileSidebar, isSidebarCollapsed, hideSidebarToggle }: HeaderProps) {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [notifications, setNotifications] = useState<AppNotification[]>([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [isNotificationOpen, setIsNotificationOpen] = useState(false);

    const fetchNotifications = useCallback(async () => {
        if (!user) return;

        try {
            const response = await notificationApi.getNotifications();
            setNotifications(response.data.notifications || []);
            setUnreadCount(response.data.unread_count || 0);
        } catch (error) {
            console.error('Failed to load notifications', error);
        }
    }, [user]);

    useEffect(() => {
        if (!user) return;

        void fetchNotifications();
        const timer = window.setInterval(() => {
            void fetchNotifications();
        }, 30000);

        return () => window.clearInterval(timer);
    }, [fetchNotifications, user]);

    const openNotification = async (notification: AppNotification) => {
        try {
            if (!notification.read_at) {
                await notificationApi.markAsRead(notification.id);
                setNotifications(current => current.map(item =>
                    item.id === notification.id ? { ...item, read_at: new Date().toISOString() } : item
                ));
                setUnreadCount(current => Math.max(0, current - 1));
            }
        } catch (error) {
            console.error('Failed to mark notification as read', error);
        }

        setIsNotificationOpen(false);
        if (notification.data.url) {
            navigate(notification.data.url);
        }
    };

    return (
        <header className="sticky top-0 z-10 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 md:px-8 py-4 flex items-center justify-between transition-all duration-300">
            <div className="flex items-center gap-2 md:gap-6 flex-1">
                {!hideSidebarToggle && (
                    <>
                        {/* Desktop Toggle */}
                        <button
                            onClick={toggleSidebar}
                            className="hidden lg:flex cursor-pointer p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 transition-colors"
                        >
                            <PanelLeftClose className={`size-5 transition-transform duration-300 ${isSidebarCollapsed ? 'rotate-180' : ''}`} />
                        </button>

                        {/* Mobile Toggle */}
                        <button
                            onClick={toggleMobileSidebar}
                            className="lg:hidden cursor-pointer p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 transition-colors"
                        >
                            <Menu className="size-5" />
                        </button>
                    </>
                )}

                {/* Academic Year Selector - can be wrapped or hidden on very small screens if needed, but keeping it for now */}
                <div className="scale-90 md:scale-100 origin-left">
                    <AcademicYearSelector />
                </div>
            </div>

            <div className="flex items-center gap-6">
                <div className="flex items-center gap-2">
                    <div className="relative">
                        <button
                            onClick={() => {
                                setIsNotificationOpen(open => !open);
                                void fetchNotifications();
                            }}
                            aria-label="Notifications"
                            aria-expanded={isNotificationOpen}
                            className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 relative transition-transform hover:scale-105 active:scale-95"
                        >
                            <Bell className="size-5" />
                            {unreadCount > 0 && (
                                <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 bg-primary rounded-full border-2 border-white dark:border-background-dark text-[9px] text-white leading-none flex items-center justify-center">
                                    {unreadCount > 9 ? '9+' : unreadCount}
                                </span>
                            )}
                        </button>
                        {isNotificationOpen && (
                            <div className="absolute right-0 top-full mt-3 w-80 max-w-[calc(100vw-2rem)] bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-slate-700 z-50 overflow-hidden">
                                <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                                    <h3 className="font-bold text-sm text-slate-900 dark:text-white">Notifikasi</h3>
                                    {unreadCount > 0 && (
                                        <span className="text-xs text-primary font-bold">{unreadCount} belum dibaca</span>
                                    )}
                                </div>
                                <div className="max-h-96 overflow-y-auto">
                                    {notifications.length > 0 ? notifications.map(notification => (
                                        <button
                                            key={notification.id}
                                            onClick={() => void openNotification(notification)}
                                            className={`w-full text-left px-4 py-3 border-b last:border-b-0 border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 ${notification.read_at ? '' : 'bg-primary/5'}`}
                                        >
                                            <span className="block text-sm font-bold text-slate-800 dark:text-slate-100">
                                                {notification.data.title || 'Notifikasi'}
                                            </span>
                                            <span className="block mt-1 text-xs text-slate-600 dark:text-slate-400">
                                                {notification.data.message || ''}
                                            </span>
                                            <span className="block mt-2 text-[10px] text-slate-400">
                                                {new Date(notification.created_at).toLocaleString()}
                                            </span>
                                        </button>
                                    )) : (
                                        <p className="px-4 py-6 text-center text-sm text-slate-500">Belum ada notifikasi.</p>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                    <button className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 transition-transform hover:scale-105 active:scale-95">
                        <MessageSquare className="size-5" />
                    </button>
                </div>
                <div className="h-8 w-px bg-slate-200 dark:bg-slate-800"></div>
                <div className="flex items-center gap-3 group cursor-pointer">
                    <div className="text-right hidden md:block">
                        <p className="text-sm font-bold text-slate-900 dark:text-white leading-none group-hover:text-primary transition-colors">{user?.name || 'User'}</p>
                        <p className="text-xs text-slate-500 font-medium capitalize">{user?.role || 'Admin'}</p>
                    </div>
                    <div className="size-10 rounded-full border-2 border-primary/20 p-0.5 group-hover:border-primary transition-colors">
                        <img
                            alt="Profile Avatar"
                            className="rounded-full size-full object-cover"
                            src={user?.avatar || "https://ui-avatars.com/api/?name=" + (user?.name || 'User') + "&background=random"}
                        />
                    </div>
                </div>
            </div>
        </header>
    );
}
