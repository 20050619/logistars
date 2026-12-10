"use client";

import React, { useState, useEffect } from 'react';
import Login from '../../components/Login';
import SuperAdminDashboard from '../../components/SuperAdminDashboard';

const ADMIN_SESSION_KEY = 'logistars_super_admin_session';

export default function AdminPortalPage() {
    const [isAuthChecking, setIsAuthChecking] = useState(true);
    const [isLoggedIn, setIsLoggedIn] = useState(false);
    const [userName, setUserName] = useState('');

    useEffect(() => {
        // タブ名称とスマホのホーム画面アイコン・ファビコンを運用管理専用に設定
        document.title = 'LOGISTARS 運用管理';

        const updateIconLink = (rel) => {
            let link = document.querySelector(`link[rel="${rel}"]`);
            if (!link) {
                link = document.createElement('link');
                link.rel = rel;
                document.head.appendChild(link);
            }
            link.href = '/admin-logo.jpg';
        };
        updateIconLink('icon');
        updateIconLink('apple-touch-icon');

        // スマホの「ホーム画面に追加」用のアプリ名称・アイコン（manifest）を切り替え
        let manifestLink = document.querySelector('link[rel="manifest"]');
        if (!manifestLink) {
            manifestLink = document.createElement('link');
            manifestLink.rel = 'manifest';
            document.head.appendChild(manifestLink);
        }
        manifestLink.href = '/manifest-admin.json';
    }, []);

    useEffect(() => {
        try {
            const saved = localStorage.getItem(ADMIN_SESSION_KEY);
            if (saved) {
                const parsed = JSON.parse(saved);
                if (parsed && parsed.isLoggedIn) {
                    setIsLoggedIn(true);
                    setUserName(parsed.userName || '運用管理者');
                }
            }
        } catch (e) {
            console.error('管理者セッション復元エラー:', e);
        } finally {
            setIsAuthChecking(false);
        }
    }, []);

    const handleAdminLogin = (role, name, dbUser = null) => {
        if (role !== 'super_admin') {
            alert('このURLは運用管理者専用です。チームメンバーは通常のURLからログインしてください。');
            return;
        }
        setIsLoggedIn(true);
        setUserName(name);
        try {
            localStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify({
                isLoggedIn: true,
                userName: name,
                userId: dbUser ? dbUser.id : null
            }));
        } catch (e) {}
    };

    const handleAdminLogout = () => {
        try {
            localStorage.removeItem(ADMIN_SESSION_KEY);
        } catch (e) {}
        setIsLoggedIn(false);
        setUserName('');
    };

    const handleEnterTeam = (team) => {
        try {
            localStorage.setItem('logistars_auth_session', JSON.stringify({
                isLoggedIn: true,
                userRole: 'admin',
                userName: `${userName} (運用サポート)`,
                isSuperAdminMode: true,
                teamId: team.id,
                currentUserId: null,
                linkedPlayerId: null,
                activeMenu: 'サマリーダッシュボード',
                mustChangePassword: false
            }));
            window.location.href = '/';
        } catch (e) {}
    };

    if (isAuthChecking) {
        return <div className="h-[100dvh] w-full bg-[#12100e]" />;
    }

    return (
        <div className="relative">
            {!isLoggedIn ? (
                <Login onLogin={handleAdminLogin} isAdminPortal={true} teamLogo="/admin-logo.jpg" />
            ) : (
                <SuperAdminDashboard
                    userName={userName}
                    onEnterTeam={handleEnterTeam}
                    onLogout={handleAdminLogout}
                />
            )}
        </div>
    );
}