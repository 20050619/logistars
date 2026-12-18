import React, { useState, useEffect, useMemo } from 'react';
import Swal from 'sweetalert2';

const API_BASE = `${process.env.NEXT_PUBLIC_API_URL || 'https://logistars-backend.onrender.com/api'}`;

// ★ システム予約ID（新規チーム発行・運用管理者追加で使用を禁止するID）
const RESERVED_USERNAMES = new Set([
    'admin',
    'superadmin',
    'super_admin',
    'root',
    'master',
    'operator',
    'test',
    'demo'
]);

export default function SuperAdminDashboard({ userName, onEnterTeam, onLogout }) {
    const [teams, setTeams] = useState([]);
    const [allUsers, setAllUsers] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [activeTab, setActiveTab] = useState('teams');

    // ★ 選択中のチーム（null の場合は全チーム合計を表示）
    const [selectedTeamId, setSelectedTeamId] = useState(null);

    // 検索・フィルター・表示切替
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'active' | 'inactive'
    const [sortBy, setSortBy] = useState('updated_desc'); // 'updated_desc' | 'games_desc' | 'players_desc' | 'id_asc'
    const [viewStyle, setViewStyle] = useState('table'); // 'table' | 'cards'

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

    const formatDateTime = (isoString) => {
        if (!isoString) return '記録なし';
        const d = new Date(isoString);
        if (isNaN(d.getTime())) return '記録なし';
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        const hh = String(d.getHours()).padStart(2, '0');
        const mm = String(d.getMinutes()).padStart(2, '0');
        return `${y}/${m}/${day} ${hh}:${mm}`;
    };

    const getDaysSinceUpdate = (isoString) => {
        if (!isoString) return null;
        const d = new Date(isoString);
        if (isNaN(d.getTime())) return null;
        const diffMs = Date.now() - d.getTime();
        return Math.floor(diffMs / (1000 * 60 * 60 * 24));
    };

    const selectedTeam = useMemo(() => {
        if (selectedTeamId === null) return null;
        return teams.find(t => String(t.id) === String(selectedTeamId)) || null;
    }, [teams, selectedTeamId]);

    const filteredAndSortedTeams = useMemo(() => {
        return teams
            .filter(team => {
                const isActive = team.is_active !== false;
                if (statusFilter === 'active' && !isActive) return false;
                if (statusFilter === 'inactive' && isActive) return false;

                if (searchQuery.trim()) {
                    const q = searchQuery.trim().toLowerCase();
                    const teamAdmins = allUsers.filter(u => String(u.teamId) === String(team.id) && u.role === 'admin');
                    const adminNames = teamAdmins.map(a => a.username.toLowerCase()).join(' ');
                    const matchName = String(team.name || '').toLowerCase().includes(q);
                    const matchId = String(team.id).includes(q);
                    const matchAdmin = adminNames.includes(q);
                    return matchName || matchId || matchAdmin;
                }
                return true;
            })
            .sort((a, b) => {
                if (sortBy === 'updated_desc') {
                    const ta = a.lastUpdatedAt ? new Date(a.lastUpdatedAt).getTime() : 0;
                    const tb = b.lastUpdatedAt ? new Date(b.lastUpdatedAt).getTime() : 0;
                    return tb - ta;
                }
                if (sortBy === 'games_desc') return (b.gameCount || 0) - (a.gameCount || 0);
                if (sortBy === 'players_desc') return (b.playerCount || 0) - (a.playerCount || 0);
                return a.id - b.id;
            });
    }, [teams, allUsers, searchQuery, statusFilter, sortBy]);

    // ★ 予約語・重複IDのチェック関数
    const validateUsername = (rawUsername) => {
        const trimmed = String(rawUsername || '').trim();
        const lower = trimmed.toLowerCase();
        if (!trimmed) {
            return 'ユーザーIDを入力してください。';
        }
        if (RESERVED_USERNAMES.has(lower)) {
            return `「${trimmed}」はシステム予約IDのため使用できません。チーム名を含めたID（例: shizuoka_admin）を指定してください。`;
        }
        const exists = allUsers.some(u => String(u.username || '').trim().toLowerCase() === lower);
        if (exists) {
            return `ID「${trimmed}」はすでに他チームまたは別アカウントで使用されています。別のIDを指定してください。`;
        }
        return null;
    };

    const handleCreateTeam = async (e) => {
        e.preventDefault();
        if (!newTeamForm.teamName || !newTeamForm.adminUsername || !newTeamForm.adminPassword) {
            Swal.fire('入力エラー', 'チーム名・初期管理者ID・パスワードは必須です', 'warning');
            return;
        }

        const usernameError = validateUsername(newTeamForm.adminUsername);
        if (usernameError) {
            Swal.fire('IDエラー', usernameError, 'warning');
            return;
        }

        setIsSubmitting(true);
        try {
            const res = await fetch(`${API_BASE}/teams/register/`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    teamName: newTeamForm.teamName.trim(),
                    adminUsername: newTeamForm.adminUsername.trim(),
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

    // ★ 2段階確認のチーム削除（誤操作防止）
    const handleDeleteTeam = async (team) => {
        // 第1段階の確認
        const firstConfirm = await Swal.fire({
            title: `「${team.name}」を削除しますか？`,
            text: 'このチームに所属する選手・試合・成績・アカウントがすべて完全に削除されます。元に戻せません。',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#d33',
            cancelButtonColor: '#64748b',
            confirmButtonText: '次へ（最終確認）',
            cancelButtonText: 'キャンセル'
        });

        if (!firstConfirm.isConfirmed) return;

        // 第2段階の最終確認（本当に削除して良いか？）
        const secondConfirm = await Swal.fire({
            title: '【最終確認】本当に削除して良いですか？',
            html: `本当に <strong>「${team.name}」</strong> を完全削除します。<br/><span style="color:#dc2626;font-size:12px;">※ この操作は二度と取り消せません。</span>`,
            icon: 'error',
            showCancelButton: true,
            confirmButtonColor: '#b91c1c',
            cancelButtonColor: '#64748b',
            confirmButtonText: 'はい、完全に削除します',
            cancelButtonText: 'やめる'
        });

        if (!secondConfirm.isConfirmed) return;

        try {
            const res = await fetch(`${API_BASE}/teams/${team.id}/`, { method: 'DELETE' });
            if (res.ok) {
                if (String(selectedTeamId) === String(team.id)) {
                    setSelectedTeamId(null);
                }
                await fetchAllData();
                Swal.fire('削除完了', `「${team.name}」と関連データを削除しました。`, 'success');
            } else {
                Swal.fire('エラー', '削除に失敗しました', 'error');
            }
        } catch (e) {
            Swal.fire('エラー', '削除に失敗しました', 'error');
        }
    };

    const handleCreateSuperAdmin = async (e) => {
        e.preventDefault();
        if (!newAdminForm.username || !newAdminForm.password) {
            Swal.fire('エラー', 'ユーザーIDとパスワードは必須です', 'warning');
            return;
        }
        const usernameError = validateUsername(newAdminForm.username);
        if (usernameError) {
            Swal.fire('IDエラー', usernameError, 'warning');
            return;
        }
        try {
            const res = await fetch(`${API_BASE}/users/`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    teamId: null,
                    username: newAdminForm.username.trim(),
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
    const activeTeamsCount = teams.filter(t => t.is_active !== false).length;
    const inactiveTeamsCount = teams.length - activeTeamsCount;
    const zeroPlayerTeamsCount = teams.filter(t => (t.playerCount || 0) === 0).length;
    const zeroGameTeamsCount = teams.filter(t => (t.gameCount || 0) === 0).length;
    const totalPlayers = teams.reduce((sum, t) => sum + (t.playerCount || 0), 0);
    const totalGames = teams.reduce((sum, t) => sum + (t.gameCount || 0), 0);
    const totalUsers = teams.reduce((sum, t) => sum + (t.userCount || 0), 0);

    return (
        <div className="min-h-screen bg-slate-100 font-sans text-slate-800 pb-20">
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
                            <p className="text-[10px] text-slate-400">全チーム統括・利用状況モニタリング</p>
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

                <div className="bg-[#071329] border-t border-white/10">
                    <div className="max-w-7xl mx-auto px-4 md:px-6 flex gap-6 text-xs font-bold">
                        <button
                            onClick={() => setActiveTab('teams')}
                            className={`py-3 border-b-2 transition-colors ${activeTab === 'teams' ? 'border-cyan-400 text-white' : 'border-transparent text-slate-400 hover:text-white'}`}
                        >
                            🏟️ 導入チーム一覧・利用状況 ({teams.length})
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
                {/* ★ サマリーカード（チーム未選択=全体合計 / チームクリック時=そのチーム専用に自動切り替え） */}
                <div className="space-y-3">
                    {selectedTeam && (
                        <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-xs">
                            <div className="flex items-center gap-2 text-xs font-bold text-[#0b1c3a]">
                                <span className="bg-blue-600 text-white text-[10px] font-black px-2 py-0.5 rounded-full">
                                    #{selectedTeam.id} 選択中
                                </span>
                                <span className="font-black text-sm">{selectedTeam.name}</span>
                                <span className="text-slate-500">の利用状況を表示しています</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={() => onEnterTeam(selectedTeam)}
                                    className="px-3 py-1 bg-[#0b1c3a] hover:bg-blue-900 text-white rounded-lg text-[11px] font-black transition-colors"
                                >
                                    🔍 画面を開く
                                </button>
                                <button
                                    onClick={() => setSelectedTeamId(null)}
                                    className="px-3 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-[11px] font-bold transition-colors"
                                >
                                    ← 全体表示に戻す
                                </button>
                            </div>
                        </div>
                    )}

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
                        {selectedTeam ? (
                            <>
                                <div className="bg-white rounded-2xl p-4 border-2 border-blue-400 shadow-xs">
                                    <span className="text-[11px] font-bold text-blue-600">ステータス</span>
                                    <p className={`text-xl md:text-2xl font-black mt-1 ${selectedTeam.is_active !== false ? 'text-emerald-600' : 'text-red-500'}`}>
                                        {selectedTeam.is_active !== false ? '● 稼働中' : '■ 停止中'}
                                    </p>
                                    <p className="text-[10px] font-bold text-slate-500 mt-1">
                                        最終更新: {formatDateTime(selectedTeam.lastUpdatedAt)}
                                    </p>
                                </div>
                                <div className="bg-white rounded-2xl p-4 border-2 border-blue-400 shadow-xs">
                                    <span className="text-[11px] font-bold text-blue-600">登録選手数</span>
                                    <p className="text-2xl md:text-3xl font-black text-blue-600 mt-1">
                                        {selectedTeam.playerCount || 0} <span className="text-xs font-normal text-slate-400">名</span>
                                    </p>
                                    <p className="text-[10px] font-bold text-slate-400 mt-1">
                                        全体の {totalPlayers > 0 ? Math.round(((selectedTeam.playerCount || 0) / totalPlayers) * 100) : 0}%
                                    </p>
                                </div>
                                <div className="bg-white rounded-2xl p-4 border-2 border-blue-400 shadow-xs">
                                    <span className="text-[11px] font-bold text-blue-600">試合記録数</span>
                                    <p className="text-2xl md:text-3xl font-black text-emerald-600 mt-1">
                                        {selectedTeam.gameCount || 0} <span className="text-xs font-normal text-slate-400">試合</span>
                                    </p>
                                    <p className="text-[10px] font-bold text-slate-400 mt-1">
                                        全体の {totalGames > 0 ? Math.round(((selectedTeam.gameCount || 0) / totalGames) * 100) : 0}%
                                    </p>
                                </div>
                                <div className="bg-white rounded-2xl p-4 border-2 border-blue-400 shadow-xs">
                                    <span className="text-[11px] font-bold text-blue-600">発行済みアカウント</span>
                                    <p className="text-2xl md:text-3xl font-black text-slate-800 mt-1">
                                        {selectedTeam.userCount || 0} <span className="text-xs font-normal text-slate-400">ID</span>
                                    </p>
                                    <p className="text-[10px] font-bold text-slate-400 mt-1">
                                        年度: {selectedTeam.season_start_month}/{selectedTeam.season_start_day}〜{selectedTeam.season_end_month}/{selectedTeam.season_end_day}
                                    </p>
                                </div>
                            </>
                        ) : (
                            <>
                                <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs">
                                    <span className="text-[11px] font-bold text-slate-500">導入チーム数</span>
                                    <p className="text-2xl md:text-3xl font-black text-[#0b1c3a] mt-1">{teams.length} <span className="text-xs font-normal text-slate-400">チーム</span></p>
                                    <p className="text-[10px] font-bold text-slate-400 mt-1">稼働: <span className="text-emerald-600">{activeTeamsCount}</span> / 停止: <span className="text-red-500">{inactiveTeamsCount}</span></p>
                                </div>
                                <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs">
                                    <span className="text-[11px] font-bold text-slate-500">総登録選手数</span>
                                    <p className="text-2xl md:text-3xl font-black text-blue-600 mt-1">{totalPlayers} <span className="text-xs font-normal text-slate-400">名</span></p>
                                    <p className="text-[10px] font-bold text-slate-400 mt-1">
                                        1チーム平均: {teams.length > 0 ? (totalPlayers / teams.length).toFixed(1) : 0}名 / 未登録: <span className={zeroPlayerTeamsCount > 0 ? 'text-amber-600' : ''}>{zeroPlayerTeamsCount}</span>
                                    </p>
                                </div>
                                <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs">
                                    <span className="text-[11px] font-bold text-slate-500">総試合記録数</span>
                                    <p className="text-2xl md:text-3xl font-black text-emerald-600 mt-1">{totalGames} <span className="text-xs font-normal text-slate-400">試合</span></p>
                                    <p className="text-[10px] font-bold text-slate-400 mt-1">
                                        1チーム平均: {teams.length > 0 ? (totalGames / teams.length).toFixed(1) : 0}試合 / 未登録: <span className={zeroGameTeamsCount > 0 ? 'text-amber-600' : ''}>{zeroGameTeamsCount}</span>
                                    </p>
                                </div>
                                <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs">
                                    <span className="text-[11px] font-bold text-slate-500">発行済みアカウント総数</span>
                                    <p className="text-2xl md:text-3xl font-black text-slate-800 mt-1">{totalUsers} <span className="text-xs font-normal text-slate-400">ID</span></p>
                                    <p className="text-[10px] font-bold text-slate-400 mt-1">1チーム平均: {teams.length > 0 ? (totalUsers / teams.length).toFixed(1) : 0}件</p>
                                </div>
                            </>
                        )}
                    </div>
                </div>

                {activeTab === 'teams' && (
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                        <div className="bg-[#0b1c3a] px-5 py-4 flex flex-col sm:flex-row justify-between sm:items-center gap-3">
                            <div>
                                <h2 className="text-base md:text-lg font-black text-white">導入チーム管理・利用状況一覧</h2>
                                <p className="text-[11px] text-blue-200 mt-0.5">チームをクリックすると上部のカードに個別状況が表示されます</p>
                            </div>
                            <button
                                onClick={() => setIsCreateTeamOpen(true)}
                                className="px-4 py-2.5 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white rounded-xl text-xs font-black shadow-md transition-all active:scale-95 shrink-0"
                            >
                                ＋ 新規チームを発行する
                            </button>
                        </div>

                        {/* 検索・フィルター・表示切替ツールバー */}
                        <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex flex-col md:flex-row gap-3 justify-between items-stretch md:items-center">
                            <div className="flex flex-col sm:flex-row gap-2 flex-1">
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder="🔍 チーム名・ID・管理者IDで検索..."
                                    className="border border-slate-300 rounded-xl px-3.5 py-2 text-xs font-bold bg-white outline-none focus:border-blue-500 flex-1 max-w-sm"
                                />
                                <select
                                    value={statusFilter}
                                    onChange={(e) => setStatusFilter(e.target.value)}
                                    className="border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold bg-white outline-none focus:border-blue-500 cursor-pointer"
                                >
                                    <option value="all">状態: すべて ({teams.length})</option>
                                    <option value="active">● 稼働中のみ ({activeTeamsCount})</option>
                                    <option value="inactive">■ 停止中のみ ({inactiveTeamsCount})</option>
                                </select>
                                <select
                                    value={sortBy}
                                    onChange={(e) => setSortBy(e.target.value)}
                                    className="border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold bg-white outline-none focus:border-blue-500 cursor-pointer"
                                >
                                    <option value="updated_desc">並び順: 最終更新が新しい順</option>
                                    <option value="games_desc">並び順: 試合数が多い順</option>
                                    <option value="players_desc">並び順: 選手数が多い順</option>
                                    <option value="id_asc">並び順: 登録順 (ID昇順)</option>
                                </select>
                            </div>

                            <div className="flex bg-slate-200/80 p-1 rounded-xl shrink-0 self-end md:self-auto">
                                <button
                                    onClick={() => setViewStyle('table')}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all ${viewStyle === 'table' ? 'bg-white text-[#0b1c3a] shadow-xs' : 'text-slate-500 hover:text-slate-800'}`}
                                >
                                    📋 一覧表
                                </button>
                                <button
                                    onClick={() => setViewStyle('cards')}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all ${viewStyle === 'cards' ? 'bg-white text-[#0b1c3a] shadow-xs' : 'text-slate-500 hover:text-slate-800'}`}
                                >
                                    🗂️ カード
                                </button>
                            </div>
                        </div>

                        {isLoading ? (
                            <div className="p-12 text-center text-sm font-bold text-slate-400">読み込み中...</div>
                        ) : filteredAndSortedTeams.length === 0 ? (
                            <div className="p-12 text-center text-sm font-bold text-slate-500">条件に一致するチームがありません。</div>
                        ) : viewStyle === 'table' ? (
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-xs whitespace-nowrap">
                                    <thead className="bg-slate-100 text-slate-600 font-bold border-b border-slate-200 text-[11px]">
                                        <tr>
                                            <th className="py-3 px-4">ID</th>
                                            <th className="py-3 px-4">チーム名</th>
                                            <th className="py-3 px-3 text-center">状態</th>
                                            <th className="py-3 px-4">最終更新日時 (利用状況)</th>
                                            <th className="py-3 px-3 text-right">選手数</th>
                                            <th className="py-3 px-3 text-right">試合数</th>
                                            <th className="py-3 px-3 text-right">アカウント</th>
                                            <th className="py-3 px-4">管理者ID</th>
                                            <th className="py-3 px-4 text-center">操作</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {filteredAndSortedTeams.map(team => {
                                            const teamAdmins = allUsers.filter(u => String(u.teamId) === String(team.id) && u.role === 'admin');
                                            const isActive = team.is_active !== false;
                                            const isSelected = String(selectedTeamId) === String(team.id);
                                            const daysSince = getDaysSinceUpdate(team.lastUpdatedAt);
                                            const isStale = daysSince !== null && daysSince >= 30;

                                            return (
                                                <tr
                                                    key={team.id}
                                                    onClick={() => setSelectedTeamId(prev => String(prev) === String(team.id) ? null : team.id)}
                                                    className={`cursor-pointer transition-colors ${isSelected ? 'bg-blue-50/90' : 'hover:bg-slate-50'} ${!isActive ? 'bg-red-50/30 opacity-75' : ''}`}
                                                >
                                                    <td className="py-3.5 px-4 font-bold text-slate-400">#{team.id}</td>
                                                    <td className="py-3.5 px-4">
                                                        <div className="flex items-center gap-2.5">
                                                            <div className="w-8 h-8 rounded-full bg-[#0b1c3a] text-white flex items-center justify-center font-black text-xs shrink-0 overflow-hidden border border-slate-200">
                                                                {team.logo ? <img src={team.logo} alt={team.name} className="w-full h-full object-cover" /> : '⚾'}
                                                            </div>
                                                            <span className="font-black text-sm text-[#0b1c3a]">{team.name}</span>
                                                        </div>
                                                    </td>
                                                    <td className="py-3.5 px-3 text-center">
                                                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                                                            {isActive ? '● 稼働中' : '■ 停止中'}
                                                        </span>
                                                    </td>
                                                    <td className="py-3.5 px-4">
                                                        <div className="flex items-center gap-2">
                                                            <span className="font-bold text-slate-700">{formatDateTime(team.lastUpdatedAt)}</span>
                                                            {isStale && (
                                                                <span className="bg-amber-100 text-amber-800 border border-amber-300 text-[9px] font-black px-1.5 py-0.5 rounded">
                                                                    ⚠️ {daysSince}日前
                                                                </span>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="py-3.5 px-3 text-right font-black text-slate-800">{team.playerCount || 0}名</td>
                                                    <td className="py-3.5 px-3 text-right font-black text-blue-600">{team.gameCount || 0}試合</td>
                                                    <td className="py-3.5 px-3 text-right font-bold text-slate-700">{team.userCount || 0}件</td>
                                                    <td className="py-3.5 px-4 text-slate-600 font-bold max-w-[160px] truncate">
                                                        {teamAdmins.length > 0 ? teamAdmins.map(a => a.username).join(', ') : '-'}
                                                    </td>
                                                    <td className="py-3.5 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                                                        <div className="flex items-center justify-center gap-1.5">
                                                            <button
                                                                onClick={() => onEnterTeam(team)}
                                                                className="px-3 py-1.5 bg-[#0b1c3a] hover:bg-blue-900 text-white rounded-lg text-[11px] font-black transition-all shadow-xs"
                                                            >
                                                                🔍 画面を開く
                                                            </button>
                                                            <button
                                                                onClick={() => handleToggleTeamActive(team)}
                                                                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border ${isActive ? 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100' : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'}`}
                                                            >
                                                                {isActive ? '停止' : '再開'}
                                                            </button>
                                                            <button
                                                                onClick={() => handleDeleteTeam(team)}
                                                                className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-red-50 text-red-600 border border-red-200 hover:bg-red-100"
                                                            >
                                                                削除
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 bg-slate-50/60">
                                {filteredAndSortedTeams.map(team => {
                                    const teamAdmins = allUsers.filter(u => String(u.teamId) === String(team.id) && u.role === 'admin');
                                    const isActive = team.is_active !== false;
                                    const isSelected = String(selectedTeamId) === String(team.id);
                                    const daysSince = getDaysSinceUpdate(team.lastUpdatedAt);
                                    const isStale = daysSince !== null && daysSince >= 30;

                                    return (
                                        <div
                                            key={team.id}
                                            onClick={() => setSelectedTeamId(prev => String(prev) === String(team.id) ? null : team.id)}
                                            className={`cursor-pointer bg-white rounded-2xl border-2 p-4 shadow-xs flex flex-col justify-between transition-all ${isSelected ? 'border-blue-500 ring-2 ring-blue-100' : isActive ? 'border-slate-200 hover:border-blue-300' : 'border-red-200 bg-red-50/20 opacity-80'}`}
                                        >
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

                                                <div className="text-[11px] text-slate-600 space-y-1.5 mb-4">
                                                    <div className="flex justify-between items-center bg-blue-50/70 px-2.5 py-1.5 rounded-lg border border-blue-100">
                                                        <span className="text-slate-500 font-bold">最終更新日時:</span>
                                                        <span className="font-black text-[#0b1c3a] flex items-center gap-1.5">
                                                            {formatDateTime(team.lastUpdatedAt)}
                                                            {isStale && <span className="text-[9px] text-amber-700 bg-amber-100 px-1.5 py-0.2 rounded">⚠️ {daysSince}日前</span>}
                                                        </span>
                                                    </div>
                                                    <div className="flex justify-between px-1">
                                                        <span className="text-slate-400 font-bold">チーム管理者ID:</span>
                                                        <span className="font-bold text-[#0b1c3a] truncate max-w-[160px]">
                                                            {teamAdmins.length > 0 ? teamAdmins.map(a => a.username).join(', ') : '未発行'}
                                                        </span>
                                                    </div>
                                                    <div className="flex justify-between px-1">
                                                        <span className="text-slate-400 font-bold">年度設定:</span>
                                                        <span className="font-bold">{team.season_start_month}月{team.season_start_day}日 〜 {team.season_end_month}月{team.season_end_day}日</span>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="pt-3 border-t border-slate-100 space-y-2" onClick={(e) => e.stopPropagation()}>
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
                                    <p className="text-[10px] text-slate-400 mt-1">※ admin や test などの予約語は不可</p>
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