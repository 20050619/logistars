import React, { useState, useEffect } from 'react';

const API_BASE = `${process.env.NEXT_PUBLIC_API_URL || 'https://logistars-backend.onrender.com/api'}`;

export default function Login({ onLogin, teamName, teamLogo, players = [] }) {
    const [mode, setMode] = useState('login'); // 'login' or 'register'
    const [userId, setUserId] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [dbUsers, setDbUsers] = useState([]);
    const [dbTeams, setDbTeams] = useState([]);

    // 新規チーム登録フォーム用ステート
    const [regTeamName, setRegTeamName] = useState('');
    const [regAdminId, setRegAdminId] = useState('');
    const [regPassword, setRegPassword] = useState('');
    const [regEmail, setRegEmail] = useState('');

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
            // 運用管理者用の初回緊急ログイン（DBにsuper_adminを登録するまでの窓口）
            if (userId === 'superadmin' && password === 'superadmin') {
                onLogin('super_admin', '運用管理者', { role: 'super_admin', username: 'superadmin', teamId: null });
                setIsLoading(false);
                return;
            }

            // 救済措置（バックドア：DBに管理者が0人の時の緊急用）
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

            // 最新のユーザー・チーム一覧をDBから直接取得して照合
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

            const user = usersList.find(u => (u.username === userId || u.email === userId) && u.password === password);

            if (user) {
                // 運用管理者（super_admin）の場合
                if (user.role === 'super_admin') {
                    if (!user.isActive) {
                        setErrorMsg('ACCESS DENIED - この運用管理者アカウントは停止されています');
                    } else {
                        onLogin('super_admin', user.username, user);
                    }
                    setIsLoading(false);
                    return;
                }

                // 所属チームの有効状態チェック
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

    const handleRegisterTeam = async (e) => {
        e.preventDefault();
        setErrorMsg('');
        setIsLoading(true);

        try {
            const res = await fetch(`${API_BASE}/teams/register/`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    teamName: regTeamName,
                    adminUsername: regAdminId,
                    adminPassword: regPassword,
                    adminEmail: regEmail,
                    mustChangePassword: false
                })
            });

            const data = await res.json();
            if (!res.ok) {
                setErrorMsg(data.error || 'チーム登録に失敗しました');
                setIsLoading(false);
                return;
            }

            // 登録成功後、そのまま作成したチームの管理者として自動ログイン
            const createdUser = {
                ...data.user,
                teamId: data.team.id,
                teamName: data.team.name
            };
            onLogin('admin', createdUser.username, createdUser);
        } catch (err) {
            setErrorMsg('サーバーとの通信に失敗しました');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="h-[100dvh] w-full flex flex-col items-center justify-center relative overflow-hidden bg-[#030816] font-sans selection:bg-cyan-500 selection:text-white">
            <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-10 pointer-events-none mix-blend-screen"></div>
            <div className="absolute top-[-10%] left-[-10%] w-[50vw] h-[50vw] max-w-[600px] max-h-[600px] bg-blue-600 rounded-full mix-blend-screen filter blur-[120px] opacity-20 animate-pulse duration-10000"></div>
            <div className="absolute bottom-[-10%] right-[-10%] w-[40vw] h-[40vw] max-w-[500px] max-h-[500px] bg-cyan-500 rounded-full mix-blend-screen filter blur-[100px] opacity-10 animate-pulse duration-7000" style={{ animationDelay: '2s' }}></div>
            <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.03)_1px,transparent_1px)] bg-[size:40px_40px] pointer-events-none"></div>

            <div className="w-full max-w-[380px] sm:max-w-sm px-5 relative z-10">
                <div className="bg-[#071329]/70 backdrop-blur-xl border border-white/10 rounded-3xl shadow-[0_8px_32px_0_rgba(0,0,0,0.8)] p-6 w-full relative overflow-hidden group">
                    <div className="absolute top-0 left-0 w-full h-[1px] bg-gradient-to-r from-transparent via-cyan-400 to-transparent opacity-50"></div>
                    <div className="flex flex-col items-center mb-5 relative">
                        <div className="w-16 h-16 sm:w-20 sm:h-20 bg-gradient-to-br from-[#0b1c3a] to-blue-900/50 backdrop-blur-md rounded-2xl flex items-center justify-center mb-3 shadow-[0_0_25px_rgba(6,182,212,0.3)] border border-cyan-500/30 p-1 transform rotate-3 transition-transform duration-500 group-hover:rotate-0">
                            {mode === 'login' && teamLogo ? (
                                <img src={teamLogo} alt="Team Logo" className="w-full h-full object-cover rounded-xl" />
                            ) : (
                                <span className="text-3xl sm:text-4xl drop-shadow-[0_0_10px_rgba(255,255,255,0.5)]">⚾</span>
                            )}
                        </div>
                        <h1 className="text-2xl sm:text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-white via-cyan-100 to-slate-400 tracking-[0.2em] text-center drop-shadow-[0_0_10px_rgba(255,255,255,0.3)]">LOGISTARS</h1>
                        <p className="text-[8px] sm:text-[9px] text-cyan-300/80 font-bold mt-1 tracking-[0.3em]">
                            {mode === 'login' ? 'MULTI-TEAM ANALYTICS SYSTEM' : 'NEW TEAM REGISTRATION'}
                        </p>
                    </div>

                    {mode === 'login' ? (
                        <form onSubmit={handleLogin} className="space-y-3 sm:space-y-4">
                            <div className="space-y-1 relative">
                                <label className="block text-[8px] sm:text-[9px] font-bold text-cyan-200/70 ml-1 tracking-wider uppercase">User ID or Email</label>
                                <input 
                                    type="text" 
                                    value={userId} 
                                    onChange={(e) => setUserId(e.target.value)} 
                                    placeholder="ユーザーID または メールアドレス"
                                    className="w-full px-3 py-2.5 sm:py-3 rounded-xl border border-white/10 bg-black/40 text-white placeholder-slate-500 focus:bg-black/60 focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 outline-none transition-all duration-300 text-xs sm:text-sm font-medium shadow-inner"
                                    required
                                />
                            </div>
                            <div className="space-y-1 relative">
                                <label className="block text-[8px] sm:text-[9px] font-bold text-cyan-200/70 ml-1 tracking-wider uppercase">Password</label>
                                <div className="relative">
                                    <input 
                                        type={showPassword ? "text" : "password"} 
                                        value={password} 
                                        onChange={(e) => setPassword(e.target.value)} 
                                        placeholder="パスワード"
                                        className="w-full pl-3 pr-10 py-2.5 sm:py-3 rounded-xl border border-white/10 bg-black/40 text-white placeholder-slate-500 focus:bg-black/60 focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 outline-none transition-all duration-300 text-xs sm:text-sm font-medium shadow-inner"
                                        required
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword(prev => !prev)}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-cyan-300 transition-colors text-base p-1"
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
                                className="w-full mt-4 relative inline-flex items-center justify-center py-3 sm:py-3.5 font-black text-white transition-all duration-300 bg-[#071329] border border-cyan-500/50 rounded-xl hover:bg-[#0a1f44] hover:shadow-[0_0_25px_rgba(6,182,212,0.4)] hover:border-cyan-400 active:scale-95 disabled:opacity-50 group overflow-hidden tracking-[0.2em]"
                            >
                                <span className="relative z-10 flex items-center gap-2 text-xs sm:text-sm drop-shadow-md">
                                    {isLoading ? (
                                        <span className="animate-spin inline-block w-4 h-4 border-2 border-cyan-400 border-t-transparent rounded-full"></span>
                                    ) : 'SYSTEM ACCESS'}
                                </span>
                            </button>

                            <div className="pt-2 text-center">
                                <button
                                    type="button"
                                    onClick={() => { setMode('register'); setErrorMsg(''); }}
                                    className="w-full py-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 text-xs font-bold tracking-wider transition-all"
                                >
                                    ＋ 新規チーム登録はこちら
                                </button>
                            </div>
                        </form>
                    ) : (
                        <form onSubmit={handleRegisterTeam} className="space-y-2.5">
                            <div>
                                <label className="block text-[9px] font-bold text-cyan-200/80 ml-1 mb-0.5">チーム名 <span className="text-red-400">*</span></label>
                                <input
                                    type="text"
                                    value={regTeamName}
                                    onChange={(e) => setRegTeamName(e.target.value)}
                                    placeholder="例: 静岡ベースボールクラブ"
                                    className="w-full px-3 py-2 rounded-xl border border-white/10 bg-black/40 text-white placeholder-slate-500 focus:border-emerald-400 outline-none text-xs font-bold"
                                    required
                                />
                            </div>
                            <div>
                                <label className="block text-[9px] font-bold text-cyan-200/80 ml-1 mb-0.5">チーム管理者 ユーザーID <span className="text-red-400">*</span></label>
                                <input
                                    type="text"
                                    value={regAdminId}
                                    onChange={(e) => setRegAdminId(e.target.value)}
                                    placeholder="ログインに使う管理者ID"
                                    className="w-full px-3 py-2 rounded-xl border border-white/10 bg-black/40 text-white placeholder-slate-500 focus:border-emerald-400 outline-none text-xs font-bold"
                                    required
                                />
                            </div>
                            <div>
                                <label className="block text-[9px] font-bold text-cyan-200/80 ml-1 mb-0.5">パスワード <span className="text-red-400">*</span></label>
                                <input
                                    type="password"
                                    value={regPassword}
                                    onChange={(e) => setRegPassword(e.target.value)}
                                    placeholder="初期パスワード"
                                    className="w-full px-3 py-2 rounded-xl border border-white/10 bg-black/40 text-white placeholder-slate-500 focus:border-emerald-400 outline-none text-xs font-bold"
                                    required
                                />
                            </div>
                            <div>
                                <label className="block text-[9px] font-bold text-cyan-200/80 ml-1 mb-0.5">メールアドレス（任意）</label>
                                <input
                                    type="email"
                                    value={regEmail}
                                    onChange={(e) => setRegEmail(e.target.value)}
                                    placeholder="admin@example.com"
                                    className="w-full px-3 py-2 rounded-xl border border-white/10 bg-black/40 text-white placeholder-slate-500 focus:border-emerald-400 outline-none text-xs"
                                />
                            </div>

                            {errorMsg && (
                                <div className="bg-red-900/40 text-red-300 px-3 py-2 rounded-xl text-[10px] font-bold text-center border border-red-500/50">
                                    ⚠ {errorMsg}
                                </div>
                            )}

                            <button
                                type="submit"
                                disabled={isLoading}
                                className="w-full mt-2 py-3 font-black text-white bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-500 hover:to-teal-600 rounded-xl shadow-lg text-xs tracking-widest transition-all active:scale-95 disabled:opacity-50"
                            >
                                {isLoading ? '登録中...' : 'この内容でチームを作成する'}
                            </button>

                            <button
                                type="button"
                                onClick={() => { setMode('login'); setErrorMsg(''); }}
                                className="w-full py-2 text-[11px] font-bold text-slate-400 hover:text-white transition-colors"
                            >
                                ← ログイン画面に戻る
                            </button>
                        </form>
                    )}

                    <div className="mt-4 pt-3 border-t border-white/10 text-center">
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