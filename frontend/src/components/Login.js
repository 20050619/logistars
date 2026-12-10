import React, { useState, useEffect } from 'react';

const API_BASE = `${process.env.NEXT_PUBLIC_API_URL || 'https://logistars-backend.onrender.com/api'}`;

export default function Login({ onLogin, teamName, teamLogo, players = [], isAdminPortal = false }) {
    const [userId, setUserId] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [dbUsers, setDbUsers] = useState([]);
    const [dbTeams, setDbTeams] = useState([]);

    useEffect(() => {
        Promise.all([
            fetch(`${API_BASE}/users/`).then(res => res.ok ? res.json() : []),
            fetch(`${API_BASE}/teams/`).then(res => res.ok ? res.json() : [])
        ])
            .then(([users, teams]) => {
                setDbUsers(users);
                setDbTeams(teams);
            })
            .catch(err => console.error('初期データの取得失敗:', err));
    }, []);

    const handleLogin = async (e) => {
        e.preventDefault();
        setErrorMsg('');
        setIsLoading(true);

        try {
            // ★ 運用管理者専用URL (/admin) の場合
            if (isAdminPortal) {
                if (userId === 'superadmin' && password === 'superadmin') {
                    onLogin('super_admin', '運用管理者', { role: 'super_admin', username: 'superadmin', teamId: null });
                    setIsLoading(false);
                    return;
                }

                let usersList = dbUsers;
                try {
                    const resU = await fetch(`${API_BASE}/users/`);
                    if (resU.ok) usersList = await resU.json();
                } catch (e) {}

                const adminUser = usersList.find(
                    u => u.role === 'super_admin' && (u.username === userId || u.email === userId) && u.password === password
                );

                if (adminUser) {
                    if (!adminUser.isActive) {
                        setErrorMsg('ACCESS DENIED - この運用管理者アカウントは停止されています');
                    } else {
                        onLogin('super_admin', adminUser.username, adminUser);
                    }
                } else {
                    setErrorMsg('ACCESS DENIED - 運用管理者IDまたはパスワードが違います');
                }
                setIsLoading(false);
                return;
            }

            // ★ 通常URL (/) の場合（チーム利用者専用）
            if (userId === 'admin' && password === 'admin') {
                const defaultTeam = dbTeams[0] || null;
                onLogin('admin', '復旧用管理者', {
                    role: 'admin',
                    username: '復旧用管理者',
                    teamId: defaultTeam ? defaultTeam.id : null,
                    teamName: defaultTeam ? defaultTeam.name : '山岸ロジスターズ'
                });
                setIsLoading(false);
                return;
            }

            let usersList = dbUsers;
            let teamsList = dbTeams;
            try {
                const [resU, resT] = await Promise.all([
                    fetch(`${API_BASE}/users/`),
                    fetch(`${API_BASE}/teams/`)
                ]);
                if (resU.ok) {
                    usersList = await resU.json();
                    setDbUsers(usersList);
                }
                if (resT.ok) {
                    teamsList = await resT.json();
                    setDbTeams(teamsList);
                }
            } catch (e) {}

            const user = usersList.find(
                u => u.role !== 'super_admin' && (u.username === userId || u.email === userId) && u.password === password
            );

            if (user) {
                const userTeam = teamsList.find(t => String(t.id) === String(user.teamId)) || teamsList[0];
                if (userTeam && userTeam.is_active === false) {
                    setErrorMsg('ACCESS DENIED - ご利用中のチーム環境は現在一時停止されています');
                    setIsLoading(false);
                    return;
                }

                let isRetired = false;
                if (user.role === 'player' && user.linkedPlayerId) {
                    const linkedPlayer = players.find(p => String(p.id) === String(user.linkedPlayerId));
                    if (linkedPlayer && linkedPlayer.retirementDate) {
                        const today = new Date();
                        today.setHours(0, 0, 0, 0);
                        if (new Date(linkedPlayer.retirementDate) <= today) {
                            isRetired = true;
                        }
                    }
                }

                if (!user.isActive || isRetired) {
                    setErrorMsg('ACCESS DENIED - このアカウントは現在ブロックされています');
                } else {
                    const enrichedUser = {
                        ...user,
                        teamId: user.teamId || (userTeam ? userTeam.id : null),
                        teamName: user.teamName || (userTeam ? userTeam.name : '')
                    };
                    onLogin(user.role, user.username, enrichedUser);
                }
            } else {
                setErrorMsg('ACCESS DENIED - IDまたはパスワードが違います');
            }
        } catch (err) {
            setErrorMsg('サーバーとの通信に失敗しました');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className={`h-[100dvh] w-full flex flex-col items-center justify-center relative overflow-hidden font-sans selection:text-white ${isAdminPortal ? 'bg-[#12100e] selection:bg-amber-500' : 'bg-[#030816] selection:bg-cyan-500'}`}>
            <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-10 pointer-events-none mix-blend-screen"></div>

            {/* 背景の光の演出（運用管理者=ゴールド/アンバー、通常=ブルー/シアン） */}
            {isAdminPortal ? (
                <>
                    <div className="absolute top-[-10%] left-[-10%] w-[50vw] h-[50vw] max-w-[600px] max-h-[600px] bg-amber-600 rounded-full mix-blend-screen filter blur-[130px] opacity-20 animate-pulse duration-10000"></div>
                    <div className="absolute bottom-[-10%] right-[-10%] w-[40vw] h-[40vw] max-w-[500px] max-h-[500px] bg-yellow-500 rounded-full mix-blend-screen filter blur-[110px] opacity-15 animate-pulse duration-7000" style={{ animationDelay: '2s' }}></div>
                </>
            ) : (
                <>
                    <div className="absolute top-[-10%] left-[-10%] w-[50vw] h-[50vw] max-w-[600px] max-h-[600px] bg-blue-600 rounded-full mix-blend-screen filter blur-[120px] opacity-20 animate-pulse duration-10000"></div>
                    <div className="absolute bottom-[-10%] right-[-10%] w-[40vw] h-[40vw] max-w-[500px] max-h-[500px] bg-cyan-500 rounded-full mix-blend-screen filter blur-[100px] opacity-10 animate-pulse duration-7000" style={{ animationDelay: '2s' }}></div>
                </>
            )}

            <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.03)_1px,transparent_1px)] bg-[size:40px_40px] pointer-events-none"></div>

            <div className="w-full max-w-[380px] sm:max-w-sm px-5 relative z-10">
                <div className={`backdrop-blur-xl border rounded-3xl shadow-[0_8px_32px_0_rgba(0,0,0,0.85)] p-6 w-full relative overflow-hidden group ${isAdminPortal ? 'bg-[#1c1917]/85 border-amber-500/50' : 'bg-[#071329]/70 border-white/10'}`}>
                    <div className={`absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-transparent ${isAdminPortal ? 'via-amber-400' : 'via-cyan-400'} to-transparent opacity-70`}></div>

                    {isAdminPortal && (
                        <div className="mb-3 text-center">
                            <span className="inline-block px-3 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[10px] font-black tracking-widest">
                                運営・システム提供者専用ポータル
                            </span>
                        </div>
                    )}

                    <div className="flex flex-col items-center mb-5 relative">
                        <div className="relative mb-3">
                            <div className={`w-16 h-16 sm:w-20 sm:h-20 backdrop-blur-md rounded-2xl flex items-center justify-center border p-1 transform rotate-3 transition-transform duration-500 group-hover:rotate-0 overflow-hidden ${isAdminPortal ? 'bg-gradient-to-br from-stone-900 to-amber-950 shadow-[0_0_25px_rgba(245,158,11,0.35)] border-amber-400/60' : 'bg-gradient-to-br from-[#0b1c3a] to-blue-900/50 shadow-[0_0_25px_rgba(6,182,212,0.3)] border-cyan-500/30'}`}>
                                {teamLogo ? (
                                    <img src={teamLogo} alt="Team Logo" className="w-full h-full object-cover rounded-xl" />
                                ) : (
                                    <span className="text-3xl sm:text-4xl drop-shadow-[0_0_10px_rgba(255,255,255,0.5)]">
                                        {isAdminPortal ? '👑' : '⚾'}
                                    </span>
                                )}
                            </div>
                            {isAdminPortal && (
                                <div className="absolute -top-2.5 -right-2.5 w-8 h-8 rounded-full bg-[#1c1917] border-2 border-amber-400 shadow-lg flex items-center justify-center text-base">
                                    👑
                                </div>
                            )}
                        </div>
                        <h1 className={`text-2xl sm:text-3xl font-black text-transparent bg-clip-text tracking-[0.2em] text-center drop-shadow-[0_0_10px_rgba(255,255,255,0.3)] ${isAdminPortal ? 'bg-gradient-to-r from-amber-100 via-yellow-300 to-amber-500' : 'bg-gradient-to-r from-white via-cyan-100 to-slate-400'}`}>
                            LOGISTARS
                        </h1>
                        <p className={`text-[8px] sm:text-[9px] font-bold mt-1 tracking-[0.3em] ${isAdminPortal ? 'text-amber-300' : 'text-cyan-300/80'}`}>
                            {isAdminPortal ? 'SYSTEM OPERATOR CONSOLE' : 'TEAM ANALYTICS SYSTEM'}
                        </p>
                    </div>

                    <form onSubmit={handleLogin} className="space-y-3 sm:space-y-4">
                        <div className="space-y-1 relative">
                            <label className={`block text-[8px] sm:text-[9px] font-bold ml-1 tracking-wider uppercase ${isAdminPortal ? 'text-amber-200/80' : 'text-cyan-200/70'}`}>
                                {isAdminPortal ? 'Operator ID' : 'User ID or Email'}
                            </label>
                            <input 
                                type="text" 
                                value={userId} 
                                onChange={(e) => setUserId(e.target.value)} 
                                placeholder={isAdminPortal ? '運用管理者ID' : 'ユーザーID または メールアドレス'}
                                className={`w-full px-3 py-2.5 sm:py-3 rounded-xl border border-white/10 bg-black/50 text-white placeholder-slate-500 focus:bg-black/70 outline-none transition-all duration-300 text-xs sm:text-sm font-medium shadow-inner ${isAdminPortal ? 'focus:border-amber-400 focus:ring-1 focus:ring-amber-400' : 'focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500'}`}
                                required
                            />
                        </div>
                        <div className="space-y-1 relative">
                            <label className={`block text-[8px] sm:text-[9px] font-bold ml-1 tracking-wider uppercase ${isAdminPortal ? 'text-amber-200/80' : 'text-cyan-200/70'}`}>Password</label>
                            <div className="relative">
                                <input 
                                    type={showPassword ? "text" : "password"} 
                                    value={password} 
                                    onChange={(e) => setPassword(e.target.value)} 
                                    placeholder="パスワード"
                                    className={`w-full pl-3 pr-10 py-2.5 sm:py-3 rounded-xl border border-white/10 bg-black/50 text-white placeholder-slate-500 focus:bg-black/70 outline-none transition-all duration-300 text-xs sm:text-sm font-medium shadow-inner ${isAdminPortal ? 'focus:border-amber-400 focus:ring-1 focus:ring-amber-400' : 'focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500'}`}
                                    required
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(prev => !prev)}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition-colors text-base p-1"
                                    title={showPassword ? "隠す" : "表示する"}
                                >
                                    {showPassword ? '🙈' : '👁️'}
                                </button>
                            </div>
                        </div>

                        {errorMsg && (
                            <div className="bg-red-900/40 text-red-300 px-3 py-2.5 rounded-xl text-[9px] sm:text-[10px] font-bold text-center border border-red-500/50 tracking-wider shadow-[0_0_15px_rgba(239,68,68,0.2)]">
                                ⚠ {errorMsg}
                            </div>
                        )}

                        <button 
                            type="submit" 
                            disabled={isLoading}
                            className={`w-full mt-4 relative inline-flex items-center justify-center py-3 sm:py-3.5 font-black transition-all duration-300 rounded-xl active:scale-95 disabled:opacity-50 group overflow-hidden tracking-[0.2em] ${isAdminPortal ? 'bg-gradient-to-r from-amber-600 to-yellow-600 hover:from-amber-500 hover:to-yellow-500 text-stone-950 border border-amber-300 shadow-[0_0_25px_rgba(245,158,11,0.4)]' : 'bg-[#071329] text-white border border-cyan-500/50 hover:bg-[#0a1f44] hover:shadow-[0_0_25px_rgba(6,182,212,0.4)] hover:border-cyan-400'}`}
                        >
                            <span className="relative z-10 flex items-center gap-2 text-xs sm:text-sm drop-shadow-xs">
                                {isLoading ? (
                                    <span className="animate-spin inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full"></span>
                                ) : (isAdminPortal ? 'OPERATOR ACCESS' : 'SYSTEM ACCESS')}
                            </span>
                        </button>
                    </form>

                    <div className="mt-5 pt-4 border-t border-white/10 text-center">
                        <p className="text-[7px] sm:text-[8px] text-red-400/80 font-mono tracking-[0.15em] uppercase font-bold flex items-center justify-center gap-1">
                            <span className="text-red-500">⚠</span> UNAUTHORIZED ACCESS OR REPLICATION IS PROHIBITED.
                        </p>
                    </div>
                </div>
            </div>
            <div className="absolute bottom-3 w-full text-center text-[7px] sm:text-[8px] text-slate-500/50 font-bold z-10 tracking-[0.2em]">
                &copy; 2026 LOGISTARS. ALL RIGHTS RESERVED.
            </div>
        </div>
    );
}