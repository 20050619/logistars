"use client";

import React, { useState, useEffect } from 'react';
import Login from '../../components/Login';
import SuperAdminDashboard from '../../components/SuperAdminDashboard';

const ADMIN_SESSION_KEY = 'logistars_super_admin_session';

export default function AdminPortalPage() {
    const [isAuthChecking, setIsAuthChecking] = useState(true);
    const [isLoggedIn, setIsLoggedIn] = useState(false);
    const [userName, setUserName] = useState('');
    const [generatedIconUrl, setGeneratedIconUrl] = useState('');

    useEffect(() => {
        document.title = 'LOGISTARS 運用管理';

        const generateAdminIcon = () => {
            try {
                const canvas = document.createElement('canvas');
                canvas.width = 512;
                canvas.height = 512;
                const ctx = canvas.getContext('2d');
                if (!ctx) return;

                const drawIcon = (img = null) => {
                    // ダークゴールド背景
                    const grad = ctx.createLinearGradient(0, 0, 512, 512);
                    grad.addColorStop(0, '#1c1917');
                    grad.addColorStop(1, '#292524');
                    ctx.fillStyle = grad;
                    ctx.fillRect(0, 0, 512, 512);

                    // 外枠（ゴールド）
                    ctx.strokeStyle = '#f59e0b';
                    ctx.lineWidth = 20;
                    ctx.strokeRect(10, 10, 492, 492);

                    if (img) {
                        // 中央にロジスターズのロゴを描画
                        ctx.drawImage(img, 52, 60, 408, 408);
                    } else {
                        ctx.fillStyle = '#fde68a';
                        ctx.font = 'bold 56px sans-serif';
                        ctx.textAlign = 'center';
                        ctx.textBaseline = 'middle';
                        ctx.fillText('LOGISTARS', 256, 260);
                    }

                    // 右上に金色の王冠バッジを描画
                    ctx.beginPath();
                    ctx.arc(396, 108, 78, 0, Math.PI * 2);
                    ctx.fillStyle = '#1c1917';
                    ctx.fill();
                    ctx.lineWidth = 10;
                    ctx.strokeStyle = '#fbbf24';
                    ctx.stroke();

                    ctx.font = '90px sans-serif';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText('👑', 396, 112);

                    const iconUrl = canvas.toDataURL('image/png');
                    setGeneratedIconUrl(iconUrl);

                    const updateLink = (rel) => {
                        let link = document.querySelector(`link[rel="${rel}"]`);
                        if (!link) {
                            link = document.createElement('link');
                            link.rel = rel;
                            document.head.appendChild(link);
                        }
                        link.href = iconUrl;
                    };
                    updateLink('icon');
                    updateLink('apple-touch-icon');
                };

                const img = new Image();
                img.crossOrigin = 'anonymous';
                img.onload = () => drawIcon(img);
                img.onerror = () => drawIcon(null);
                img.src = '/admin-logo.jpg';
            } catch (e) {}
        };

        generateAdminIcon();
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

    const handleDownloadIcon = () => {
        if (!generatedIconUrl) return;
        const link = document.createElement('a');
        link.href = generatedIconUrl;
        link.download = 'logistars_admin_icon.png';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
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

            {/* 合成された運用管理者アイコンのプレビュー＆ダウンロードボタン */}
            {generatedIconUrl && (
                <button
                    onClick={handleDownloadIcon}
                    title="運用管理者専用アイコン画像をダウンロード"
                    className="fixed bottom-4 right-4 z-50 flex items-center gap-2.5 bg-[#1c1917] hover:bg-stone-800 text-amber-200 border border-amber-500/60 px-3.5 py-2 rounded-2xl shadow-xl transition-transform active:scale-95"
                >
                    <img src={generatedIconUrl} alt="Admin Icon" className="w-8 h-8 rounded-lg border border-amber-400" />
                    <div className="text-left">
                        <span className="block text-[10px] font-black text-amber-400 leading-tight">運用管理者アイコン</span>
                        <span className="block text-[9px] text-slate-300">📥 画像をダウンロード</span>
                    </div>
                </button>
            )}
        </div>
    );
}