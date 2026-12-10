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

    // 運用管理者が特定チームの画面をサポート閲覧する（通常画面へチーム指定で遷移）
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
        return <div className="h-[100dvh] w-full bg-[#030816]" />;
    }

    if (!isLoggedIn) {
        return <Login onLogin={handleAdminLogin} isAdminPortal={true} />;
    }

    return (
        <SuperAdminDashboard
            userName={userName}
            onEnterTeam={handleEnterTeam}
            onLogout={handleAdminLogout}
        />
    );
}