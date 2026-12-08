import React, { useState, useEffect } from 'react';
import Swal from 'sweetalert2';

const API_BASE = `${process.env.NEXT_PUBLIC_API_URL || 'https://logistars-backend.onrender.com/api'}`;

export default function SuperAdminDashboard({ userName, onEnterTeam, onLogout }) {
    const [teams, setTeams] = useState([]);
    const [allUsers, setAllUsers] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [activeTab, setActiveTab] = useState('teams'); // 'teams' | 'super_admins'

    // 新規チーム発行モーダル
    const [isCreateTeamOpen, setIsCreateTeamOpen] = useState(false);
    const [newTeamForm, setNewTeamForm] = useState({
        teamName: '',
        adminUsername: '',
        adminPassword: '',
        adminEmail: '',
        seasonStartMonth: '4',
        seasonStartDay: '1',
        seasonEndMonth: '3',
        seasonEndDay: '31',
        mustChangePassword: true
    });
    const [isSubmitting, setIsSubmitting] = useState(false);

    // 運用管理者アカウント追加モーダル
    const [isCreateAdminOpen, setIsCreateAdminOpen] = useState(false);
    const [newAdminForm, setNewAdminForm] = useState({
        username: '',
        password: '',
        email: ''
    });

    const fetchAllData = async () => {
        setIsLoading(true);
        try {
            const [resT, resU] = await Promise.all([
                fetch(`${API_BASE}/teams/`),
                fetch(`${API_BASE}/users/`)
            ]);
            if (resT.ok) setTeams(await resT.json());
            if (resU.ok) setAllUsers(await resU.json());
        } catch (e) {
            console.error('運用データの取得失敗:', e);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchAllData();
    }, []);

    const handleCreateTeam = async (e) => {
        e.preventDefault();
        if (!newTeamForm.teamName || !newTeamForm.adminUsername || !newTeamForm.adminPassword) {
            Swal.fire('入力エラー', 'チーム名・初期管理者ID・パスワードは必須です', 'warning');
            return;
        }
        setIsSubmitting(true);
        try {
            const res = await fetch(`${API_BASE}/teams/register/`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    teamName: newTeamForm.teamName,
                    adminUsername: newTeamForm.adminUsername,
                    adminPassword: newTeamForm.adminPassword,
                    adminEmail: newTeamForm.adminEmail,
                    seasonStartMonth: parseInt(newTeamForm.seasonStartMonth, 10),
                    seasonStartDay: parseInt(newTeamForm.seasonStartDay, 10),
                    seasonEndMonth: parseInt(newTeamForm.seasonEndMonth, 10),
                    seasonEndDay: parseInt(newTeamForm.seasonEndDay, 10),
                    mustChangePassword: newTeamForm.mustChangePassword
                })
            });
            const data = await res.json();
            if (!res.ok) {
                Swal.fire('発行エラー', data.error || 'チームの作成に失敗しました', 'error');
                setIsSubmitting(false);
                return;
            }
            setIsCreateTeamOpen(false);
            setNewTeamForm({
                teamName: '', adminUsername: '', adminPassword: '', adminEmail: '',
                seasonStartMonth: '4', seasonStartDay: '1', seasonEndMonth: '3', seasonEndDay: '31',
                mustChangePassword: true
            });
            await fetchAllData();
            Swal.fire('チーム発行完了', `「${data.team.name}」と初期管理者ID「${data.user.username}」を発行しました。`, 'success');
        } catch (err) {
            Swal.fire('通信エラー', 'サーバーに接続できません', 'error');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleToggleTeamActive = async (team) => {
        const nextActive = team.is_active === false ? true : false;
        try {
            const res = await fetch(`${API_BASE}/teams/${team.id}/`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ is_active: nextActive })
            });
            if (res.ok) {
                await fetchAllData();
                Swal.fire({
                    title: nextActive ? 'チームを有効化しました' : 'チームを一時停止しました',
                    icon: 'success',
                    timer: 1200,
                    showConfirmButton: false
                });
            }
        } catch (e) {
            Swal.fire('エラー', '通信に失敗しました', 'error');
        }
    };

    const handleDeleteTeam = (team) => {
        Swal.fire({
            title: `「${team.name}」を完全削除しますか？`,
            text: 'このチームに所属する選手・試合・成績・アカウントがすべて完全に削除されます。元に戻せません。',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#d33',
            cancelButtonColor: '#3085d6',
            confirmButtonText: '完全に削除する',
            cancelButtonText: 'キャンセル'
        }).then(async (result) => {
            if (result.isConfirmed) {
                try {
                    const res = await fetch(`${API_BASE}/teams/${team.id}/`, { method: 'DELETE' });
                    if (res.ok) {
                        await fetchAllData();
                        Swal.fire('削除完了', 'チームと関連データを削除しました。', 'success');
                    }
                } catch (e) {
                    Swal.fire('エラー', '削除に失敗しました', 'error');
                }
            }
        });
    };

    const handleCreateSuperAdmin = async (e) => {
        e.preventDefault();
        if (!newAdminForm.username || !newAdminForm.password) {
            Swal.fire('エラー', 'ユーザーIDとパスワードは必須です', 'warning');
            return;
        }
        try {
            const res = await fetch(`${API_BASE}/users/`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    teamId: null,
                    username: newAdminForm.username,
                    password: newAdminForm.password,
                    email: newAdminForm.email,
                    role: 'super_admin',
                    isActive: true,
                    mustChangePassword: false
                })
            });
            if (res.ok) {
                setIsCreateAdminOpen(false);
                setNewAdminForm({ username: '', password: '', email: '' });
                await fetchAllData();
                Swal.fire('登録完了', '新しい運用管理者アカウントを発行しました。', 'success');
            } else {
                Swal.fire('エラー', '登録に失敗しました（ID重複など）', 'error');
            }
        } catch (e) {
            Swal.fire('通信エラー', 'サーバーに接続できません', 'error');
        }
    };

    const handleDeleteUser = (user) => {
        Swal.fire({
            title: `アカウント「${user.username}」を削除しますか？`,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#d33',
            confirmButtonText: '削除する'
        }).then(async (res) => {
            if (res.isConfirmed) {
                await fetch(`${API_BASE}/users/${user.id}/`, { method: 'DELETE' });
                await fetchAllData();
            }
        });
    };

    const superAdmins = allUsers.filter(u => u.role === 'super_admin');
    const totalPlayers = teams.reduce((sum, t) => sum + (t.playerCount || 0), 0);
    const totalGames = teams.reduce((sum, t) => sum + (t.gameCount || 0), 0);
    const totalUsers = teams.reduce((sum, t) => sum + (t.userCount || 0), 0);

    return (
        <div className="min-h-screen bg-slate-100 font-sans text-slate-800 pb-20">
            {/* 運用管理者ヘッダー */}
            <header className="bg-[#030816] text-white border-b border-cyan-500/30 shadow-lg sticky top-0 z-30">
                <div className="max-w-7xl mx-auto px-4 md:px-6 h-16 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-700 flex items-center justify-center text-lg shadow-md">
                            👑
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="font-black text-base md:text-lg tracking-widest text-white">LOGISTARS</h1>
                                <span className="bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-[10px] font-black px-2 py-0.5 rounded-full">
                                    運用管理者コンソール
                                </span>
                            </div>
                            <p className="text-[10px] text-slate-400">全チーム統括・テナント管理システム</p>
                        </div>
                    </div>

                    <div className="flex items-center gap-3">
                        <span className="text-xs font-bold text-cyan-200 hidden sm:inline">{userName} でログイン中</span>
                        <button
                            onClick={onLogout}
                            className="text-xs bg-white/10 hover:bg-white/20 text-white border border-white/20 px-3.5 py-2 rounded-lg font-bold transition-colors"
                        >
                            ログアウト
                        </button>
                    </div>
                </div>

                {/* サブナビゲーション */}
                <div className="bg-[#071329] border-t border-white/10">
                    <div className="max-w-7xl mx-auto px-4 md:px-6 flex gap-6 text-xs font-bold">
                        <button
                            onClick={() => setActiveTab('teams')}
                            className={`py-3 border-b-2 transition-colors ${activeTab === 'teams' ? 'border-cyan-400 text-white' : 'border-transparent text-slate-400 hover:text-white'}`}
                        >
                            🏟️ 契約・導入チーム一覧 ({teams.length})
                        </button>
                        <button
                            onClick={() => setActiveTab('super_admins')}
                            className={`py-3 border-b-2 transition-colors ${activeTab === 'super_admins' ? 'border-cyan-400 text-white' : 'border-transparent text-slate-400 hover:text-white'}`}
                        >
                            🛡️ 運用管理者アカウント ({superAdmins.length})
                        </button>
                    </div>
                </div>
            </header>

            <main className="max-w-7xl mx-auto p-4 md:p-6 space-y-6">
                {/* 全体サマリーカード */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
                    <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs">
                        <span className="text-[11px] font-bold text-slate-500">導入チーム数</span>
                        <p className="text-2xl md:text-3xl font-black text-[#0b1c3a] mt-1">{teams.length} <span className="text-xs font-normal text-slate-400">チーム</span></p>
                    </div>
                    <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs">
                        <span className="text-[11px] font-bold text-slate-500">総登録選手数</span>
                        <p className="text-2xl md:text-3xl font-black text-blue-600 mt-1">{totalPlayers} <span className="text-xs font-normal text-slate-400">名</span></p>
                    </div>
                    <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs">
                        <span className="text-[11px] font-bold text-slate-500">総試合記録数</span>
                        <p className="text-2xl md:text-3xl font-black text-emerald-600 mt-1">{totalGames} <span className="text-xs font-normal text-slate-400">試合</span></p>
                    </div>
                    <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs">
                        <span className="text-[11px] font-bold text-slate-500">発行済みアカウント総数</span>
                        <p className="text-2xl md:text-3xl font-black text-slate-800 mt-1">{totalUsers} <span className="text-xs font-normal text-slate-400">ID</span></p>
                    </div>
                </div>

                {activeTab === 'teams' && (
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                        <div className="bg-[#0b1c3a] px-5 py-4 flex flex-col sm:flex-row justify-between sm:items-center gap-3">
                            <div>
                                <h2 className="text-base md:text-lg font-black text-white">導入チーム管理一覧</h2>
                                <p className="text-[11px] text-blue-200 mt-0.5">新規チームの手動発行、セルフ登録されたチームの確認、利用停止・データ確認が行えます</p>
                            </div>
                            <button
                                onClick={() => setIsCreateTeamOpen(true)}
                                className="px-4 py-2.5 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white rounded-xl text-xs font-black shadow-md transition-all active:scale-95 shrink-0"
                            >
                                ＋ 新規チームを発行する
                            </button>
                        </div>

                        {isLoading ? (
                            <div className="p-12 text-center text-sm font-bold text-slate-400">読み込み中...</div>
                        ) : teams.length === 0 ? (
                            <div className="p-12 text-center text-sm font-bold text-slate-500">登録されているチームがありません。</div>
                        ) : (
                            <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 bg-slate-50/60">
                                {teams.map(team => {
                                    const teamAdmins = allUsers.filter(u => String(u.teamId) === String(team.id) && u.role === 'admin');
                                    const isActive = team.is_active !== false;

                                    return (
                                        <div key={team.id} className={`bg-white rounded-2xl border p-4 shadow-xs flex flex-col justify-between transition-all ${isActive ? 'border-slate-200' : 'border-red-200 bg-red-50/20 opacity-80'}`}>
                                            <div>
                                                <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <div className="w-11 h-11 rounded-full bg-[#0b1c3a] text-white flex items-center justify-center font-black text-sm shrink-0 overflow-hidden border border-slate-200">
                                                            {team.logo ? <img src={team.logo} alt={team.name} className="w-full h-full object-cover" /> : '⚾'}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <span className="text-[10px] font-bold text-slate-400">TEAM ID: #{team.id}</span>
                                                            <h3 className="font-black text-base text-[#0b1c3a] truncate">{team.name}</h3>
                                                        </div>
                                                    </div>
                                                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black shrink-0 ${isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                                                        {isActive ? '● 稼働中' : '■ 停止中'}
                                                    </span>
                                                </div>

                                                <div className="grid grid-cols-3 gap-2 text-center my-3 bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                                                    <div>
                                                        <span className="text-[9px] text-slate-400 font-bold block">選手数</span>
                                                        <span className="text-sm font-black text-slate-800">{team.playerCount || 0}名</span>
                                                    </div>
                                                    <div>
                                                        <span className="text-[9px] text-slate-400 font-bold block">試合数</span>
                                                        <span className="text-sm font-black text-slate-800">{team.gameCount || 0}試合</span>
                                                    </div>
                                                    <div>
                                                        <span className="text-[9px] text-slate-400 font-bold block">アカウント</span>
                                                        <span className="text-sm font-black text-slate-800">{team.userCount || 0}件</span>
                                                    </div>
                                                </div>

                                                <div className="text-[11px] text-slate-600 space-y-1 mb-4">
                                                    <div className="flex justify-between">
                                                        <span className="text-slate-400 font-bold">チーム管理者ID:</span>
                                                        <span className="font-bold text-[#0b1c3a]">
                                                            {teamAdmins.length > 0 ? teamAdmins.map(a => a.username).join(', ') : '未発行'}
                                                        </span>
                                                    </div>
                                                    <div className="flex justify-between">
                                                        <span className="text-slate-400 font-bold">年度設定:</span>
                                                        <span className="font-bold">{team.season_start_month}月{team.season_start_day}日 〜 {team.season_end_month}月{team.season_end_day}日</span>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="pt-3 border-t border-slate-100 space-y-2">
                                                <button
                                                    onClick={() => onEnterTeam(team)}
                                                    className="w-full py-2.5 bg-[#0b1c3a] hover:bg-blue-900 text-white rounded-xl text-xs font-black transition-all shadow-xs flex items-center justify-center gap-1.5"
                                                >
                                                    <span>🔍</span> このチームの画面を開く
                                                </button>
                                                <div className="flex gap-2">
                                                    <button
                                                        onClick={() => handleToggleTeamActive(team)}
                                                        className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${isActive ? 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100' : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'}`}
                                                    >
                                                        {isActive ? '⏸ 利用停止' : '▶ 利用再開'}
                                                    </button>
                                                    <button
                                                        onClick={() => handleDeleteTeam(team)}
                                                        className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-red-50 text-red-600 border border-red-200 hover:bg-red-100 transition-colors"
                                                    >
                                                        🗑️ 削除
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}

                {activeTab === 'super_admins' && (
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden max-w-3xl mx-auto">
                        <div className="bg-[#0b1c3a] px-5 py-4 flex justify-between items-center">
                            <div>
                                <h2 className="text-base font-black text-white">運用管理者アカウント一覧</h2>
                                <p className="text-[10px] text-blue-200 mt-0.5">システム全体を管理できるオーナー用アカウントです</p>
                            </div>
                            <button
                                onClick={() => setIsCreateAdminOpen(true)}
                                className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl text-xs font-black shadow-sm"
                            >
                                ＋ 運用管理者を追加
                            </button>
                        </div>
                        <div className="p-4 divide-y divide-slate-100">
                            {superAdmins.length === 0 ? (
                                <p className="text-xs text-slate-500 text-center py-6 font-bold">
                                    データベース上の運用管理者はまだ0件です。上の「＋ 運用管理者を追加」からあなた専用のID・パスワードを作成してください。
                                </p>
                            ) : (
                                superAdmins.map(admin => (
                                    <div key={admin.id} className="py-3 flex items-center justify-between">
                                        <div>
                                            <p className="font-black text-sm text-[#0b1c3a]">{admin.username}</p>
                                            <p className="text-[11px] text-slate-400">{admin.email || 'メールアドレス未設定'}</p>
                                        </div>
                                        <button
                                            onClick={() => handleDeleteUser(admin)}
                                            className="px-3 py-1.5 text-xs bg-red-50 text-red-600 border border-red-200 rounded-lg font-bold hover:bg-red-100"
                                        >
                                            削除
                                        </button>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                )}
            </main>

            {/* 新規チーム発行モーダル */}
            {isCreateTeamOpen && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
                        <div className="bg-[#0b1c3a] px-5 py-4 flex justify-between items-center">
                            <h3 className="text-white font-black text-sm tracking-wider">＋ 新規チーム＆初期管理者発行</h3>
                            <button onClick={() => setIsCreateTeamOpen(false)} className="text-blue-200 hover:text-white font-black">✕</button>
                        </div>
                        <form onSubmit={handleCreateTeam} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
                            <div>
                                <label className="block text-xs font-bold text-slate-600 mb-1">チーム名 <span className="text-red-500">*</span></label>
                                <input
                                    type="text"
                                    value={newTeamForm.teamName}
                                    onChange={e => setNewTeamForm({ ...newTeamForm, teamName: e.target.value })}
                                    placeholder="例: 静岡ベースボールクラブ"
                                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-bold outline-none focus:border-blue-500"
                                    required
                                />
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-slate-600 mb-1">初期チーム管理者ID <span className="text-red-500">*</span></label>
                                    <input
                                        type="text"
                                        value={newTeamForm.adminUsername}
                                        onChange={e => setNewTeamForm({ ...newTeamForm, adminUsername: e.target.value })}
                                        placeholder="例: shizuoka_admin"
                                        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-bold outline-none focus:border-blue-500"
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-600 mb-1">初期(仮)パスワード <span className="text-red-500">*</span></label>
                                    <input
                                        type="text"
                                        value={newTeamForm.adminPassword}
                                        onChange={e => setNewTeamForm({ ...newTeamForm, adminPassword: e.target.value })}
                                        placeholder="例: pass1234"
                                        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-bold outline-none focus:border-blue-500"
                                        required
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-600 mb-1">管理者メールアドレス（任意）</label>
                                <input
                                    type="email"
                                    value={newTeamForm.adminEmail}
                                    onChange={e => setNewTeamForm({ ...newTeamForm, adminEmail: e.target.value })}
                                    placeholder="admin@example.com"
                                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-blue-500"
                                />
                            </div>
                            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={newTeamForm.mustChangePassword}
                                    onChange={e => setNewTeamForm({ ...newTeamForm, mustChangePassword: e.target.checked })}
                                    className="w-4 h-4 accent-blue-600"
                                />
                                初回ログイン時にパスワード変更を強制する
                            </label>
                            <div className="pt-3 border-t border-slate-200 flex justify-end gap-3">
                                <button type="button" onClick={() => setIsCreateTeamOpen(false)} className="px-4 py-2 text-xs font-bold text-slate-600 bg-slate-100 rounded-lg">キャンセル</button>
                                <button type="submit" disabled={isSubmitting} className="px-6 py-2 text-xs font-black text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm">
                                    {isSubmitting ? '発行中...' : 'チームを発行する'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* 運用管理者追加モーダル */}
            {isCreateAdminOpen && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
                        <div className="bg-[#0b1c3a] px-5 py-4 flex justify-between items-center">
                            <h3 className="text-white font-black text-sm">＋ 運用管理者アカウント追加</h3>
                            <button onClick={() => setIsCreateAdminOpen(false)} className="text-blue-200 hover:text-white font-black">✕</button>
                        </div>
                        <form onSubmit={handleCreateSuperAdmin} className="p-6 space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-slate-600 mb-1">運用管理者 ユーザーID <span className="text-red-500">*</span></label>
                                <input
                                    type="text"
                                    value={newAdminForm.username}
                                    onChange={e => setNewAdminForm({ ...newAdminForm, username: e.target.value })}
                                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-bold"
                                    required
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-600 mb-1">パスワード <span className="text-red-500">*</span></label>
                                <input
                                    type="text"
                                    value={newAdminForm.password}
                                    onChange={e => setNewAdminForm({ ...newAdminForm, password: e.target.value })}
                                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-bold"
                                    required
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-600 mb-1">メールアドレス（任意）</label>
                                <input
                                    type="email"
                                    value={newAdminForm.email}
                                    onChange={e => setNewAdminForm({ ...newAdminForm, email: e.target.value })}
                                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                                />
                            </div>
                            <div className="pt-3 border-t border-slate-200 flex justify-end gap-3">
                                <button type="button" onClick={() => setIsCreateAdminOpen(false)} className="px-4 py-2 text-xs font-bold text-slate-600 bg-slate-100 rounded-lg">キャンセル</button>
                                <button type="submit" className="px-6 py-2 text-xs font-black text-white bg-cyan-600 hover:bg-cyan-700 rounded-lg">登録する</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}