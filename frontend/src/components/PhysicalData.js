import React, { useState, useMemo, useEffect } from 'react';
import Swal from 'sweetalert2';

const API_BASE = `${process.env.NEXT_PUBLIC_API_URL || 'https://logistars-backend.onrender.com/api'}`;

const CATEGORIES = [
    {
        id: 1, title: 'スピード・アジリティ',
        items: [
            { key: 'sprint_20m', label: '20mダッシュ', unit: '秒', reverseGoodBad: true },
            { key: 'sprint_30m', label: '30m走', unit: '秒', reverseGoodBad: true },
            { key: 'back_run_10m', label: 'バック走10m', unit: '秒', reverseGoodBad: true },
            { key: 'side_steps', label: '反復横跳び (20秒)', unit: '回', reverseGoodBad: false }
        ]
    },
    {
        id: 2, title: '筋力',
        items: [
            { key: 'squat', label: 'スクワット (MAX)', unit: 'kg', reverseGoodBad: false },
            { key: 'deadlift', label: 'デッドリフト (MAX)', unit: 'kg', reverseGoodBad: false },
            { key: 'grip_r', label: '握力 (右)', unit: 'kg', reverseGoodBad: false },
            { key: 'grip_l', label: '握力 (左)', unit: 'kg', reverseGoodBad: false }
        ]
    },
    {
        id: 3, title: 'ジャンプ・パワー',
        items: [
            { key: 'vertical_jump', label: '垂直跳び (最高到達点)', unit: 'cm', reverseGoodBad: false },
            { key: 'broad_jump', label: '立ち幅跳び', unit: 'cm', reverseGoodBad: false },
            { key: 'triple_jump', label: '立ち3段跳び', unit: 'm', reverseGoodBad: false },
            { key: 'med_ball_under', label: 'メディシンボール下投げ', unit: 'm', reverseGoodBad: false },
            { key: 'med_ball_back', label: 'メディシンボール後ろ投げ', unit: 'm', reverseGoodBad: false }
        ]
    },
    {
        id: 4, title: 'スローイング・スイング',
        items: [
            { key: 'throw_dist', label: '遠投 (ボール)', unit: 'm', reverseGoodBad: false },
            { key: 'ball_speed', label: '球速', unit: 'km/h', reverseGoodBad: false },
            { key: 'pitching_spin', label: '投球回転数', unit: 'rpm', reverseGoodBad: false },
            { key: 'batting_speed', label: '打球速度', unit: 'km/h', reverseGoodBad: false },
            { key: 'swing_speed', label: 'スイングスピード', unit: 'km/h', reverseGoodBad: false }
        ]
    },
    {
        id: 5, title: '体格・体組成',
        items: [
            { key: 'height', label: '身長', unit: 'cm', reverseGoodBad: false },
            { key: 'weight', label: '体重', unit: 'kg', reverseGoodBad: false },
            { key: 'body_fat', label: '体脂肪率', unit: '%', reverseGoodBad: true },
            { key: 'muscle_mass', label: '筋肉量', unit: 'kg', reverseGoodBad: false },
            { key: 'visceral_fat', label: '内臓脂肪', unit: 'Lv', reverseGoodBad: true },
            { key: 'basal_metabolism', label: '基礎代謝', unit: 'kcal', reverseGoodBad: false }
        ]
    },
    {
        id: 6, title: 'その他',
        items: [
            { key: 'sleep_time', label: '睡眠時間', unit: '時間', reverseGoodBad: false }
        ]
    }
];

export default function PhysicalData({ players = [], userRole = 'admin', linkedPlayerId = null }) {
    const [viewMode, setViewMode] = useState('dashboard'); 
    
    const roleStr = String(userRole || '').trim().toLowerCase();
    const isPlayerRole = roleStr === 'player' || roleStr === '一般選手' || roleStr === '選手';
    const isAdminOrCoach = !isPlayerRole;

    const [playersMode, setPlayersMode] = useState('active_only');
    const [sortConfig, setSortConfig] = useState({ key: 'number', direction: 'asc' });

    useEffect(() => {
        const checkSetting = () => {
            if (isPlayerRole) {
                setPlayersMode('active_only');
            } else {
                const mode = localStorage.getItem('logistars_players_mode');
                if (mode) {
                    setPlayersMode(mode);
                } else {
                    const legacy = localStorage.getItem('logistars_include_retired_stats');
                    setPlayersMode(legacy === 'true' ? 'include_retired' : 'active_only');
                }
            }
        };
        checkSetting();
        const intervalId = setInterval(checkSetting, 1000);
        return () => clearInterval(intervalId);
    }, [isPlayerRole]);

    const handlePlayersModeChange = (e) => {
        const mode = e.target.value;
        setPlayersMode(mode);
        if (!isPlayerRole) {
            localStorage.setItem('logistars_players_mode', mode);
            localStorage.setItem('logistars_include_retired_stats', mode === 'include_retired' ? 'true' : 'false');
        }
    };

    const getTodayStr = () => {
        const d = new Date();
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    };

    const checkIsActive = (playerIdStr) => {
        const p = players.find(x => String(x.id) === String(playerIdStr));
        if (!p) return false;
        if (p.retirementDate) {
            const rDateStr = String(p.retirementDate).substring(0, 10);
            if (rDateStr <= getTodayStr()) return false;
        }
        return true;
    };

    const shouldIncludePlayer = (playerIdStr) => {
        const active = checkIsActive(playerIdStr);
        if (playersMode === 'active_only') return active;
        if (playersMode === 'retired_only') return !active;
        return true;
    };

    const calcAge = (birthDateStr) => {
        if (!birthDateStr) return '-';
        const today = new Date();
        const birthDate = new Date(birthDateStr);
        let age = today.getFullYear() - birthDate.getFullYear();
        const m = today.getMonth() - birthDate.getMonth();
        if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
            age--;
        }
        return age;
    };

    const calcBMI = (h, w) => {
        if (!h || !w) return '-';
        const heightM = h / 100;
        return (w / (heightM * heightM)).toFixed(1);
    };

    const displayPlayers = useMemo(() => {
        return players
            .filter(p => shouldIncludePlayer(p.id))
            .map(p => {
                const isActive = checkIsActive(p.id);
                let displayName = p.name || '不明';
                if (!isActive && !displayName.includes('(退団)')) {
                    displayName += ' (退団)';
                }
                const age = calcAge(p.birth_date);
                const bmi = calcBMI(p.height, p.weight);
                
                return {
                    ...p,
                    displayName,
                    isRetired: !isActive,
                    ageVal: age === '-' ? 0 : age,
                    bmiVal: bmi === '-' ? 0 : parseFloat(bmi),
                    heightVal: p.height || 0,
                    weightVal: p.weight || 0,
                    numVal: p.number ? parseInt(p.number, 10) : 999
                };
            })
            .sort((a, b) => {
                let aVal = a[sortConfig.key];
                let bVal = b[sortConfig.key];
                
                if (sortConfig.key === 'age') { aVal = a.ageVal; bVal = b.ageVal; }
                else if (sortConfig.key === 'height') { aVal = a.heightVal; bVal = b.heightVal; }
                else if (sortConfig.key === 'weight') { aVal = a.weightVal; bVal = b.weightVal; }
                else if (sortConfig.key === 'bmi') { aVal = a.bmiVal; bVal = b.bmiVal; }
                else if (sortConfig.key === 'number') { aVal = a.numVal; bVal = b.numVal; }

                if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1;
                if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1;
                return 0;
            });
    }, [players, playersMode, sortConfig]);

    const initialPlayerId = isPlayerRole && linkedPlayerId ? String(linkedPlayerId) : (displayPlayers.length > 0 ? String(displayPlayers[0].id) : '');
    const [selectedPlayerId, setSelectedPlayerId] = useState(initialPlayerId);
    
    useEffect(() => {
        if (selectedPlayerId && shouldIncludePlayer(selectedPlayerId)) return;
        
        if (isPlayerRole && linkedPlayerId) {
            setSelectedPlayerId(String(linkedPlayerId));
        } else if (displayPlayers && displayPlayers.length > 0) {
            setSelectedPlayerId(String(displayPlayers[0].id));
        } else {
            setSelectedPlayerId('');
        }
    }, [displayPlayers, selectedPlayerId, isPlayerRole, linkedPlayerId, playersMode]);

    // ★ データベース（Render）から身体能力データを取得する
    const [records, setRecords] = useState([]);

    const fetchPhysicalRecords = async () => {
        try {
            const res = await fetch(`${API_BASE}/physical-records/`);
            if (res.ok) {
                const data = await res.json();
                const formatted = data.map(item => ({
                    ...(item.measurements || {}),
                    id: item.id,
                    playerId: String(item.playerId),
                    date: String(item.date || '').substring(0, 10),
                    measurer: item.measurer || '',
                    memo: item.memo || ''
                }));
                setRecords(formatted);
            }
        } catch (err) {
            console.error('身体能力データの取得失敗:', err);
        }
    };

    useEffect(() => {
        fetchPhysicalRecords();
    }, []);
    
    const [editingRecordId, setEditingRecordId] = useState(null); 
    const [formData, setFormData] = useState({});
    const [memo, setMemo] = useState('');
    const [inputDate, setInputDate] = useState(new Date().toISOString().split('T')[0]);
    const [measurer, setMeasurer] = useState('山岸コーチ');

    const [filterMode, setFilterMode] = useState('year');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [activeCategory, setActiveCategory] = useState(null);

    const getSeasonYear = (dateString) => {
        if (!dateString) return new Date().getFullYear();
        const seasonStartMonth = typeof window !== 'undefined' ? parseInt(localStorage.getItem('logistars_season_start_month') || '4', 10) : 4;
        const d = new Date(dateString);
        return d.getMonth() + 1 >= seasonStartMonth ? d.getFullYear() : d.getFullYear() - 1;
    };

    const availableYears = useMemo(() => {
        const years = new Set();
        records.forEach(r => {
            if (r.date) years.add(getSeasonYear(r.date));
        });
        const sortedYears = Array.from(years).sort((a, b) => b - a); 
        if (sortedYears.length === 0) return [getSeasonYear(new Date())];
        return sortedYears;
    }, [records]);

    const [selectedYear, setSelectedYear] = useState(availableYears[0]);
    useEffect(() => { 
        if (!availableYears.includes(selectedYear)) setSelectedYear(availableYears[0]); 
    }, [availableYears, selectedYear]);

    const targetPlayer = useMemo(() => {
        if (!displayPlayers || displayPlayers.length === 0) return { id: '', name: '未登録', displayName: '未登録', number: '-', position: '-', batting_hand: '-', photo: '', height: '', weight: '', birth_date: '' };
        return displayPlayers.find(p => String(p.id) === String(selectedPlayerId)) || displayPlayers[0];
    }, [displayPlayers, selectedPlayerId]);

    const canEditTargetPlayer = useMemo(() => {
        if (isAdminOrCoach) return true;
        if (isPlayerRole && linkedPlayerId && String(targetPlayer.id) === String(linkedPlayerId)) {
            return true;
        }
        return false;
    }, [isAdminOrCoach, isPlayerRole, linkedPlayerId, targetPlayer.id]);

    const targetRecords = useMemo(() => {
        return records
            .filter(r => String(r.playerId) === String(targetPlayer.id))
            .filter(r => {
                if (!r.date) return false;
                if (filterMode === 'year') {
                    return getSeasonYear(r.date) === selectedYear;
                } else {
                    if (startDate && new Date(r.date) < new Date(startDate)) return false;
                    if (endDate) {
                        const end = new Date(endDate);
                        end.setHours(23, 59, 59, 999);
                        if (new Date(r.date) > end) return false;
                    }
                    return true;
                }
            })
            .sort((a,b) => new Date(b.date) - new Date(a.date) || b.id - a.id);
    }, [records, targetPlayer.id, filterMode, selectedYear, startDate, endDate]);

    // ★ 同じ日付（YYYY-MM-DD）のレコードを1つに統合した配列を作る
    const mergedRecords = useMemo(() => {
        const map = {};
        const sortedOldestFirst = [...targetRecords].sort((a, b) => new Date(a.date) - new Date(b.date) || a.id - b.id);

        sortedOldestFirst.forEach(r => {
            const dKey = String(r.date || '').substring(0, 10);
            if (!dKey) return;
            if (!map[dKey]) {
                map[dKey] = { date: dKey, id: r.id, ids: [r.id], memo: r.memo || '', measurer: r.measurer || '' };
            } else {
                map[dKey].id = r.id;
                map[dKey].ids.push(r.id);
                if (r.memo) map[dKey].memo = r.memo;
                if (r.measurer) map[dKey].measurer = r.measurer;
            }
            Object.entries(r).forEach(([k, v]) => {
                if (['id', 'ids', 'playerId', 'date', 'memo', 'measurer'].includes(k)) return;
                if (v !== undefined && v !== null && String(v).trim() !== '') {
                    map[dKey][k] = v;
                }
            });
        });

        return Object.values(map).sort((a, b) => new Date(b.date) - new Date(a.date));
    }, [targetRecords]);

    const getLatestVal = (key) => {
        for (const r of mergedRecords) {
            if (r[key] !== undefined && r[key] !== null && r[key] !== '') {
                return r[key];
            }
        }
        return undefined;
    };

    const getPrevVal = (key) => {
        let foundFirst = false;
        for (const r of mergedRecords) {
            if (r[key] !== undefined && r[key] !== null && r[key] !== '') {
                if (foundFirst) return r[key];
                foundFirst = true;
            }
        }
        return undefined;
    };

    const latest = mergedRecords[0] || {};

    const getBestRecord = (key, reverse) => {
        const vals = mergedRecords.map(r => parseFloat(r[key])).filter(v => !isNaN(v));
        if (vals.length === 0) return '-';
        return reverse ? Math.min(...vals) : Math.max(...vals);
    };

    const renderDiff = (latestVal, prevVal, reverseGoodBad) => {
        if (latestVal === undefined || prevVal === undefined || latestVal === '' || prevVal === '') return <span className="text-slate-400">-</span>;
        const diff = parseFloat(latestVal) - parseFloat(prevVal);
        if (diff === 0) return <span className="text-slate-400 font-bold">±0</span>;
        
        const isGood = reverseGoodBad ? diff < 0 : diff > 0;
        const colorClass = isGood ? 'text-green-600' : 'text-red-500';
        const sign = diff > 0 ? '+' : '';
        const icon = diff > 0 ? '↑' : '↓';
        
        return <span className={`${colorClass} font-bold`}>{sign}{diff.toFixed(diff % 1 === 0 ? 0 : 2)} <span className="text-[10px]">{icon}</span></span>;
    };

    const openNewInput = () => {
        if (isPlayerRole && linkedPlayerId) {
            setSelectedPlayerId(String(linkedPlayerId));
        }
        setFormData({});
        setMemo('');
        setInputDate(new Date().toISOString().split('T')[0]);
        setMeasurer(isPlayerRole ? '選手本人入力' : '山岸コーチ');
        setEditingRecordId(null);
        setViewMode('input');
    };

    const openEditInput = (record) => {
        setFormData(record);
        setMemo(record.memo || '');
        setInputDate(String(record.date || '').substring(0, 10) || new Date().toISOString().split('T')[0]);
        setMeasurer(record.measurer || (isPlayerRole ? '選手本人入力' : ''));
        setEditingRecordId(record.id);
        setViewMode('input');
    };

    const handleInputChange = (key, value) => {
        setFormData(prev => ({ ...prev, [key]: value }));
    };

    const handleSave = async () => {
        const saveTargetId = isPlayerRole && linkedPlayerId ? String(linkedPlayerId) : String(targetPlayer.id);
        if (!saveTargetId) {
            Swal.fire('エラー', '選手が選択されていません', 'error');
            return;
        }

        const { id, ids, playerId, date, measurer: m, memo: mem, ...rawMeasurements } = formData;

        const nonEmptyNew = {};
        Object.entries(rawMeasurements).forEach(([k, v]) => {
            if (v !== undefined && v !== null && String(v).trim() !== '') {
                nonEmptyNew[k] = v;
            }
        });

        const normalizedInputDate = String(inputDate || '').substring(0, 10);

        const existingSameDay = !editingRecordId
            ? records.find(r =>
                String(r.playerId) === String(saveTargetId) &&
                String(r.date || '').substring(0, 10) === normalizedInputDate
              )
            : null;

        let targetIdToPatch = editingRecordId || (existingSameDay ? existingSameDay.id : null);
        let mergedMeasurements = nonEmptyNew;

        if (existingSameDay) {
            const { id: exId, ids: exIds, playerId: exPid, date: exDate, measurer: exM, memo: exMemo, ...exMeasurements } = existingSameDay;
            mergedMeasurements = { ...exMeasurements, ...nonEmptyNew };
        } else if (editingRecordId) {
            mergedMeasurements = rawMeasurements;
        }

        const payload = {
            playerId: parseInt(saveTargetId, 10),
            date: normalizedInputDate,
            measurer: measurer,
            memo: memo || (existingSameDay ? existingSameDay.memo || '' : ''),
            measurements: mergedMeasurements
        };

        try {
            const url = targetIdToPatch ? `${API_BASE}/physical-records/${targetIdToPatch}/` : `${API_BASE}/physical-records/`;
            const method = targetIdToPatch ? 'PATCH' : 'POST';
            const res = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            if (res.ok) {
                await fetchPhysicalRecords();
                Swal.fire({
                    title: targetIdToPatch ? '更新完了（同日データ統合）' : '保存完了',
                    text: existingSameDay ? '同じ日の既存記録に今回の種目を追加・統合しました。' : '身体能力データをデータベースに保存しました。',
                    icon: 'success',
                    timer: 1800,
                    showConfirmButton: false
                });
                setViewMode('dashboard');
                window.scrollTo({ top: 0, behavior: 'smooth' });
            } else {
                Swal.fire('エラー', '保存に失敗しました', 'error');
            }
        } catch (err) {
            Swal.fire('通信エラー', 'サーバーに接続できません', 'error');
        }
    };

    const handleDelete = (id) => {
        Swal.fire({
            title: '記録の削除', text: 'この測定記録をデータベースから削除しますか？', icon: 'warning',
            showCancelButton: true, confirmButtonColor: '#d33', cancelButtonColor: '#3085d6', confirmButtonText: '削除'
        }).then(async (result) => {
            if (result.isConfirmed) {
                try {
                    const res = await fetch(`${API_BASE}/physical-records/${id}/`, { method: 'DELETE' });
                    if (res.ok) {
                        await fetchPhysicalRecords();
                        Swal.fire('削除完了', '記録を削除しました。', 'success');
                    }
                } catch (e) {
                    Swal.fire('通信エラー', '削除に失敗しました', 'error');
                }
            }
        });
    };

    const FilterControls = () => (
        <div className="flex flex-col md:flex-row items-center gap-3 bg-white/5 p-2 rounded-xl border border-white/10 backdrop-blur-md shadow-inner justify-center w-full md:w-auto">
            <div className="flex bg-black/50 rounded-lg p-1 shrink-0 w-full md:w-auto">
                <button 
                    onClick={() => setFilterMode('year')}
                    className={`flex-1 md:flex-none px-4 py-1.5 rounded-md text-xs font-bold transition-all duration-300 ${filterMode === 'year' ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-md' : 'text-slate-400 hover:text-white'}`}
                >
                    年度
                </button>
                <button 
                    onClick={() => setFilterMode('custom')}
                    className={`flex-1 md:flex-none px-4 py-1.5 rounded-md text-xs font-bold transition-all duration-300 ${filterMode === 'custom' ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-md' : 'text-slate-400 hover:text-white'}`}
                >
                    期間指定
                </button>
            </div>
            <div className="flex items-center justify-center">
                {filterMode === 'year' ? (
                    <select 
                        value={selectedYear} 
                        onChange={(e) => setSelectedYear(parseInt(e.target.value))}
                        className="bg-black/40 text-cyan-100 border border-cyan-500/30 rounded-lg px-4 py-1.5 text-xs font-bold outline-none focus:border-cyan-400 cursor-pointer shadow-inner text-center w-32"
                    >
                        {availableYears.map(y => <option key={y} value={y}>{y}年度</option>)}
                    </select>
                ) : (
                    <div className="flex items-center gap-2">
                        <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="bg-black/40 text-cyan-100 border border-cyan-500/30 rounded-lg px-2 py-1.5 text-[10px] font-bold outline-none focus:border-cyan-400 cursor-pointer shadow-inner"/>
                        <span className="text-cyan-500 font-bold text-xs">〜</span>
                        <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="bg-black/40 text-cyan-100 border border-cyan-500/30 rounded-lg px-2 py-1.5 text-[10px] font-bold outline-none focus:border-cyan-400 cursor-pointer shadow-inner"/>
                    </div>
                )}
            </div>
        </div>
    );

    const renderTable = (cat) => (
        <div 
            key={cat.id}
            className="bg-white border border-slate-200 rounded-lg shadow-sm p-4 w-full cursor-pointer hover:shadow-md hover:border-blue-300 transition-all duration-300 transform hover:-translate-y-1 group relative overflow-hidden"
            onClick={() => setActiveCategory(cat)}
        >
            <div className="absolute top-0 right-0 p-2 opacity-100 md:opacity-0 group-hover:opacity-100 transition-opacity text-blue-500 text-[10px] md:text-xs font-bold flex items-center gap-1">
                詳細 <span className="text-sm md:text-lg">→</span>
            </div>
            <h3 className="text-[11px] font-bold text-slate-700 border-l-4 border-[#0b1c3a] pl-2 mb-4 flex items-center gap-2">
                <span className="bg-[#0b1c3a] text-white w-4 h-4 rounded-full flex items-center justify-center text-[8px]">{cat.id}</span>
                {cat.title}
            </h3>
            <div className="overflow-x-auto pointer-events-none">
                <table className="w-full text-[10px] text-center whitespace-nowrap">
                    <thead className="text-slate-400 border-b border-dashed border-slate-300">
                        <tr>
                            <th className="py-2 text-left font-normal">測定項目</th>
                            <th className="py-2 font-normal">最新記録</th>
                            <th className="py-2 font-normal">前回記録</th>
                            <th className="py-2 font-normal">過去最高</th>
                            <th className="py-2 font-normal">前回比</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-dashed divide-slate-100">
                        {cat.items.map(item => {
                            const valL = getLatestVal(item.key);
                            const valP = getPrevVal(item.key);
                            const best = getBestRecord(item.key, item.reverseGoodBad);
                            return (
                                <tr key={item.key} className="hover:bg-slate-50 transition-colors">
                                    <td className="py-2 text-left font-bold text-slate-700">{item.label}</td>
                                    <td className="py-2 font-bold text-[#0b1c3a]">{valL !== undefined && valL !== '' ? valL : '-'} <span className="text-[8px] text-slate-400 font-normal">{item.unit}</span></td>
                                    <td className="py-2 text-slate-500">{valP !== undefined && valP !== '' ? valP : '-'} <span className="text-[8px] font-normal">{item.unit}</span></td>
                                    <td className="py-2 text-slate-700 font-bold">{best} <span className="text-[8px] text-slate-400 font-normal">{item.unit}</span></td>
                                    <td className="py-2">{renderDiff(valL, valP, item.reverseGoodBad)}</td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );

    // ★ iPhone対応：min-w を解除し、スマホ幅いっぱいに横スクロールなしで収まるコンパクトグラフ
    const SvgLineChart = () => {
        const chartData = [...mergedRecords].reverse();

        if (chartData.length === 0) return <div className="text-center text-slate-400 text-xs py-6">データがありません</div>;

        const w = 640; const h = 210; const padding = { top: 18, right: 20, bottom: 28, left: 32 };
        const innerW = w - padding.left - padding.right;
        const innerH = h - padding.top - padding.bottom;
        
        const lines = [
            { key: 'vertical_jump', color: '#ef4444', label: '垂直跳び' },
            { key: 'broad_jump', color: '#3b82f6', label: '立ち幅跳び' },
            { key: 'sprint_30m', color: '#10b981', label: '30m走' },
            { key: 'back_run_10m', color: '#f59e0b', label: 'バック走10m' },
            { key: 'side_steps', color: '#8b5cf6', label: '反復横跳び' }
        ];

        const yTicks = [0, 60, 120, 180, 240, 300];
        const maxY = 300; 
        const getY = (val) => padding.top + innerH - (Math.min(maxY, val) / maxY) * innerH;
        const getX = (idx) => padding.left + (idx * (innerW / (chartData.length - 1 || 1)));

        return (
            <div className="w-full">
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] font-bold mb-2 px-1">
                    {lines.map((l, i) => (
                        <span key={i} className="flex items-center gap-1 whitespace-nowrap"><span style={{color: l.color}}>●</span> {l.label}</span>
                    ))}
                </div>
                <div className="w-full max-h-[220px] flex items-center justify-center">
                    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto max-h-[210px] drop-shadow-sm bg-slate-50/50 rounded-lg border border-slate-100" preserveAspectRatio="xMidYMid meet">
                        {yTicks.map(val => {
                            const y = getY(val);
                            return (
                                <g key={`grid-${val}`}>
                                    <line x1={padding.left} y1={y} x2={w - padding.right} y2={y} stroke="#e2e8f0" strokeWidth="1" strokeDasharray="4 4" />
                                    <text x={padding.left - 6} y={y + 3} textAnchor="end" fill="#94a3b8" fontSize="11">{val}</text>
                                </g>
                            );
                        })}
                        {chartData.map((d, i) => {
                            const x = getX(i);
                            return (
                                <g key={`x-${i}`}>
                                    <line x1={x} y1={padding.top} x2={x} y2={h - padding.bottom} stroke="#e2e8f0" strokeWidth="1" strokeDasharray="4 4" />
                                    <text x={x} y={h - 8} textAnchor="middle" fill="#64748b" fontSize="11" fontWeight="bold">{d.date.substring(5).replace(/-/g, '/')}</text>
                                </g>
                            );
                        })}
                        {lines.map(line => {
                            const points = chartData.map((d, i) => `${getX(i)},${getY(parseFloat(d[line.key]) || 0)}`).join(' ');
                            return (
                                <g key={line.key}>
                                    <polyline points={points} fill="none" stroke={line.color} strokeWidth="2.5" />
                                    {chartData.map((d, i) => (
                                        <circle key={i} cx={getX(i)} cy={getY(parseFloat(d[line.key]) || 0)} r="3.5" fill="white" stroke={line.color} strokeWidth="2" />
                                    ))}
                                </g>
                            );
                        })}
                    </svg>
                </div>
            </div>
        );
    };

    // ★ 詳細履歴モーダル（iPhoneでは横スクロール不要のカード一覧表示に自動切り替え）
    if (activeCategory) {
        const historyData = mergedRecords.slice(0, 12);
        
        return (
            <div className="fixed inset-0 bg-slate-900/60 z-[200] flex flex-col items-center justify-center p-2 md:p-6 backdrop-blur-sm animate-fade-in">
                <div className="bg-white w-full max-w-6xl h-[92vh] md:h-[90vh] rounded-2xl shadow-2xl overflow-hidden flex flex-col">
                    
                    <div className="bg-[#0b1c3a] px-4 md:px-6 py-3 md:py-4 border-b border-[#1e3a8a] bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] flex flex-col md:flex-row justify-between items-start md:items-center gap-3 shrink-0 relative">
                        <div className="absolute top-0 right-0 w-64 h-64 bg-cyan-500 rounded-full mix-blend-screen filter blur-[80px] opacity-10 animate-pulse pointer-events-none"></div>
                        <div className="flex items-center gap-2 md:gap-3 w-full md:w-auto relative z-10">
                            <button onClick={() => setActiveCategory(null)} className="text-cyan-300 hover:text-white transition-colors font-bold text-lg p-1">◀</button>
                            <div>
                                <h2 className="text-base md:text-xl font-black text-transparent bg-clip-text bg-gradient-to-r from-white to-cyan-300 flex items-center gap-2">
                                    <span className="bg-blue-600 text-white w-5 h-5 md:w-6 md:h-6 rounded-full flex items-center justify-center text-[10px] md:text-xs">{activeCategory.id}</span>
                                    {activeCategory.title} 詳細履歴
                                </h2>
                                <p className="text-[10px] text-cyan-200/70 mt-0.5">{targetPlayer.displayName || targetPlayer.name} #{targetPlayer.number}</p>
                            </div>
                        </div>
                        
                        <div className="w-full md:w-auto relative z-10">
                            <FilterControls />
                        </div>
                    </div>

                    <div className="p-3 md:p-6 flex-1 overflow-auto bg-slate-50">
                        {historyData.length === 0 ? (
                            <div className="flex flex-col items-center justify-center h-full text-slate-400">
                                <span className="text-4xl mb-3">📊</span>
                                <p className="font-bold text-sm">指定期間の測定データがありません</p>
                            </div>
                        ) : (
                            <>
                                {/* iPhone・スマホ用：横スクロール不要のカード一覧 */}
                                <div className="md:hidden space-y-3">
                                    {historyData.map((r, idx) => (
                                        <div key={idx} className="bg-white rounded-xl border border-slate-200 shadow-sm p-4">
                                            <div className="flex justify-between items-center border-b border-slate-100 pb-2 mb-3">
                                                <span className="font-black text-[#0b1c3a] text-sm">{r.date.replace(/-/g, '/')}</span>
                                                <span className="text-[10px] font-bold bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full">
                                                    {idx === 0 ? '最新' : `${idx}回前`}
                                                </span>
                                            </div>
                                            <div className="divide-y divide-dashed divide-slate-100">
                                                {activeCategory.items.map(item => {
                                                    const val = r[item.key];
                                                    const hasVal = val !== undefined && val !== null && val !== '';
                                                    let diffElement = null;
                                                    if (hasVal && idx < historyData.length - 1) {
                                                        const prevVal = historyData[idx + 1][item.key];
                                                        const hasPrev = prevVal !== undefined && prevVal !== null && prevVal !== '';
                                                        if (hasPrev) {
                                                            const diff = parseFloat(val) - parseFloat(prevVal);
                                                            if (diff !== 0) {
                                                                const isGood = item.reverseGoodBad ? diff < 0 : diff > 0;
                                                                const color = isGood ? 'text-green-600' : 'text-red-500';
                                                                const sign = diff > 0 ? '+' : '';
                                                                const icon = diff > 0 ? '↑' : '↓';
                                                                diffElement = <span className={`text-[10px] ml-1.5 font-bold ${color}`}>{sign}{diff.toFixed(diff % 1 === 0 ? 0 : 2)}{icon}</span>;
                                                            }
                                                        }
                                                    }
                                                    return (
                                                        <div key={item.key} className="flex justify-between items-center py-2 text-xs">
                                                            <span className="font-bold text-slate-600">{item.label}</span>
                                                            <span className="font-black text-[#0b1c3a]">
                                                                {hasVal ? <>{val}<span className="text-[10px] font-normal text-slate-400 ml-0.5">{item.unit}</span>{diffElement}</> : <span className="text-slate-300">-</span>}
                                                            </span>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                {/* PC・iPad用：横並びテーブル */}
                                <div className="hidden md:block bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                                    <div className="overflow-x-auto hide-scrollbar">
                                        <table className="w-full text-sm text-center whitespace-nowrap">
                                            <thead className="bg-slate-100 text-slate-600 font-bold border-b border-slate-200">
                                                <tr>
                                                    <th className="py-3 px-4 text-left border-r border-slate-200 bg-white sticky left-0 z-10 w-48 shadow-[2px_0_5px_rgba(0,0,0,0.05)]">
                                                        測定項目
                                                    </th>
                                                    {historyData.map((r, idx) => (
                                                        <th key={idx} className="py-3 px-6 border-r border-slate-200 min-w-[120px]">
                                                            <div className="text-xs text-slate-400 font-normal mb-1">{idx === 0 ? '最新' : `${idx}回前`}</div>
                                                            <div className="text-[#0b1c3a]">{r.date.replace(/-/g, '/')}</div>
                                                        </th>
                                                    ))}
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100">
                                                {activeCategory.items.map(item => (
                                                    <tr key={item.key} className="hover:bg-slate-50 transition-colors">
                                                        <td className="py-4 px-4 text-left font-bold text-slate-800 border-r border-slate-200 bg-white sticky left-0 z-10 shadow-[2px_0_5px_rgba(0,0,0,0.05)]">
                                                            <div className="flex items-center justify-between">
                                                                <span>{item.label}</span>
                                                                <span className="text-[10px] text-slate-400 font-normal ml-2">{item.unit}</span>
                                                            </div>
                                                        </td>
                                                        {historyData.map((r, idx) => {
                                                            const val = r[item.key];
                                                            const hasVal = val !== undefined && val !== null && val !== '';
                                                            
                                                            let diffElement = null;
                                                            if (hasVal && idx < historyData.length - 1) {
                                                                const prevVal = historyData[idx + 1][item.key];
                                                                const hasPrev = prevVal !== undefined && prevVal !== null && prevVal !== '';
                                                                if (hasPrev) {
                                                                    const diff = parseFloat(val) - parseFloat(prevVal);
                                                                    if (diff !== 0) {
                                                                        const isGood = item.reverseGoodBad ? diff < 0 : diff > 0;
                                                                        const color = isGood ? 'text-green-600' : 'text-red-500';
                                                                        const sign = diff > 0 ? '+' : '';
                                                                        const icon = diff > 0 ? '↑' : '↓';
                                                                        diffElement = <span className={`text-[10px] ml-2 ${color}`}>{sign}{diff.toFixed(diff % 1 === 0 ? 0 : 2)}{icon}</span>;
                                                                    } else {
                                                                        diffElement = <span className="text-[10px] ml-2 text-slate-300">±0</span>;
                                                                    }
                                                                }
                                                            }

                                                            return (
                                                                <td key={idx} className="py-4 px-6 border-r border-slate-100">
                                                                    {hasVal ? (
                                                                        <div className="flex items-center justify-center font-black text-[#0b1c3a] text-lg">
                                                                            {val} {diffElement}
                                                                        </div>
                                                                    ) : (
                                                                        <span className="text-slate-300">-</span>
                                                                    )}
                                                                </td>
                                                            );
                                                        })}
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            </>
                        )}
                        <div className="mt-4 text-right">
                            <button onClick={() => setActiveCategory(null)} className="w-full md:w-auto bg-slate-200 text-slate-700 px-6 py-2.5 rounded-lg font-bold hover:bg-slate-300 transition-colors">
                                閉じる
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    if (viewMode === 'dashboard') {
        const sHeight = targetPlayer.height || getLatestVal('height') || '-';
        const sWeight = targetPlayer.weight || getLatestVal('weight') || '-';

        return (
            <div className="w-full pb-20 font-sans">
                <div className="bg-[#0b1c3a] text-white overflow-hidden shadow-lg border-b border-blue-900 mb-4 md:mb-6 relative">
                    <div className="absolute top-0 right-0 w-64 h-64 bg-cyan-500 rounded-full mix-blend-screen filter blur-[80px] opacity-10 animate-pulse pointer-events-none"></div>
                    <div className="px-4 md:px-6 py-4 md:py-5 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] flex flex-col lg:flex-row lg:justify-between lg:items-center gap-4 relative z-10">
                        <div>
                            <h2 className="text-xl md:text-2xl font-black tracking-widest flex items-center gap-3 text-transparent bg-clip-text bg-gradient-to-r from-white to-cyan-300">
                                <span>🏃‍♂️</span> 身体能力データ
                            </h2>
                            <p className="text-[9px] md:text-[10px] text-cyan-200/70 mt-1 tracking-wide uppercase">Physical & Performance Analytics</p>
                        </div>
                        <div className="flex flex-col md:flex-row gap-3 items-center justify-end w-full lg:w-auto">
                            <FilterControls />
                            
                            {!isPlayerRole && (
                                <div className="flex items-center md:ml-2 md:border-l md:border-white/20 md:pl-4">
                                    <span className="text-[10px] text-cyan-200 mr-2 font-bold whitespace-nowrap">表示対象:</span>
                                    <select 
                                        value={playersMode} 
                                        onChange={handlePlayersModeChange}
                                        className="bg-white/10 text-white border border-cyan-500/50 rounded-lg px-2 py-1.5 text-[10px] font-bold outline-none focus:border-cyan-400 cursor-pointer shadow-inner"
                                    >
                                        <option value="active_only" className="text-slate-800">現役のみ (通常)</option>
                                        <option value="include_retired" className="text-slate-800">退団者も含む</option>
                                        <option value="retired_only" className="text-slate-800">退団者のみ (専用)</option>
                                    </select>
                                </div>
                            )}

                            {(isAdminOrCoach || (isPlayerRole && linkedPlayerId)) && (
                                <button onClick={openNewInput} className="relative flex items-center gap-1.5 px-6 py-2.5 bg-gradient-to-r from-cyan-600 to-blue-700 hover:from-cyan-500 hover:to-blue-600 text-white border border-cyan-400/30 rounded-xl text-xs font-black transition-all duration-300 shadow-[0_4px_15px_rgba(6,182,212,0.3)] hover:shadow-[0_6px_20px_rgba(6,182,212,0.5)] transform hover:-translate-y-0.5 group overflow-hidden shrink-0 w-full md:w-auto justify-center">
                                    <div className="absolute inset-0 w-full h-full bg-gradient-to-r from-transparent via-white/30 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700 ease-in-out"></div>
                                    <span className="relative z-10 text-base leading-none">＋</span>
                                    <span className="relative z-10 tracking-widest">
                                        {isPlayerRole ? '自分の測定結果を追加' : '測定結果を追加'}
                                    </span>
                                </button>
                            )}
                        </div>
                    </div>
                </div>

                <div className="p-3 md:p-6 bg-slate-50 min-h-screen border-x border-b border-slate-200 shadow-sm space-y-4">
                    
                    <div className="bg-white border border-slate-200 shadow-sm rounded-xl flex flex-col xl:flex-row p-4 md:p-5 gap-5 relative overflow-hidden">
                        <div className="flex gap-4 xl:w-[320px] xl:border-r border-dashed border-slate-300 xl:pr-6">
                            <div className="w-20 h-24 md:w-24 md:h-28 bg-slate-100 rounded-lg overflow-hidden border border-slate-200 shrink-0 shadow-sm flex items-center justify-center">
                                {targetPlayer.photo ? <img src={targetPlayer.photo} alt="face" className="w-full h-full object-cover" /> : <span className="text-4xl text-slate-300">👤</span>}
                            </div>
                            <div className="flex flex-col justify-center w-full">
                                <select 
                                    value={selectedPlayerId} 
                                    onChange={e => setSelectedPlayerId(e.target.value)} 
                                    className="text-lg md:text-xl font-black text-[#0b1c3a] outline-none border-b border-slate-300 bg-transparent w-full mb-2 pb-1 cursor-pointer"
                                >
                                    {displayPlayers.map(p => (
                                        <option 
                                            key={p.id} 
                                            value={p.id}
                                            className={p.isRetired ? "text-slate-400 font-normal" : "text-black"}
                                        >
                                            {p.displayName}
                                        </option>
                                    ))}
                                </select>
                                <div className="flex items-center gap-3 text-xs font-bold text-slate-700 mb-2">
                                    <span className="text-xl md:text-2xl pr-3 border-r border-slate-300">{targetPlayer.number}</span>
                                    <div className="flex flex-col text-[10px] text-slate-500 font-normal">
                                        <span>{targetPlayer.position}登録</span>
                                        <span>{targetPlayer.batting_hand}</span>
                                    </div>
                                </div>
                                <div className="text-[9px] text-slate-400 space-y-1">
                                    <div className="flex justify-between border-b border-slate-100 pb-0.5"><span className="w-12">生年月日</span><span className="text-slate-600 font-bold">{targetPlayer.birth_date ? `${targetPlayer.birth_date.replace(/-/g,'/')} (${calcAge(targetPlayer.birth_date)}歳)` : '未登録'}</span></div>
                                </div>
                            </div>
                        </div>

                        <div className="flex-1">
                            <h3 className="text-xs font-bold text-slate-700 mb-3 flex items-center gap-2 flex-wrap">
                                測定サマリー 
                                <span className="text-[9px] font-normal text-slate-400 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                                    {filterMode === 'year' ? `${selectedYear}年度` : `${startDate || '設定なし'} 〜 ${endDate || '設定なし'}`}
                                </span>
                                <span className="text-[9px] text-blue-500 font-bold ml-auto">(最新測定日: {latest.date || '-'})</span>
                            </h3>
                            
                            <div className="grid grid-cols-3 sm:grid-cols-6 gap-y-2 gap-x-1.5 md:gap-x-2">
                                <div className="border border-dashed border-slate-200 rounded p-1.5 md:p-2 text-center bg-blue-50/30"><p className="text-[8px] md:text-[9px] text-slate-500 mb-0.5">身長</p><p className="text-sm md:text-base font-black text-[#0b1c3a]">{sHeight}<span className="text-[8px] md:text-[9px] ml-0.5 text-slate-400 font-normal">cm</span></p></div>
                                <div className="border border-dashed border-slate-200 rounded p-1.5 md:p-2 text-center bg-blue-50/30"><p className="text-[8px] md:text-[9px] text-slate-500 mb-0.5">体重</p><p className="text-sm md:text-base font-black text-[#0b1c3a]">{sWeight}<span className="text-[8px] md:text-[9px] ml-0.5 text-slate-400 font-normal">kg</span></p></div>
                                <div className="border border-dashed border-slate-200 rounded p-1.5 md:p-2 text-center bg-blue-50/30"><p className="text-[8px] md:text-[9px] text-slate-500 mb-0.5">BMI</p><p className="text-sm md:text-base font-black text-blue-700">{calcBMI(sHeight === '-' ? 0 : sHeight, sWeight === '-' ? 0 : sWeight)}</p></div>
                                <div className="border border-dashed border-slate-200 rounded p-1.5 md:p-2 text-center bg-blue-50/30"><p className="text-[8px] md:text-[9px] text-slate-500 mb-0.5">体脂肪率</p><p className="text-sm md:text-base font-black text-blue-700">{getLatestVal('body_fat') ?? '-'}<span className="text-[8px] md:text-[9px] ml-0.5 text-slate-400 font-normal">%</span></p></div>
                                <div className="border border-dashed border-slate-200 rounded p-1.5 md:p-2 text-center bg-blue-50/30"><p className="text-[8px] md:text-[9px] text-slate-500 mb-0.5">筋肉量</p><p className="text-sm md:text-base font-black text-blue-700">{getLatestVal('muscle_mass') ?? '-'}<span className="text-[8px] md:text-[9px] ml-0.5 text-slate-400 font-normal">kg</span></p></div>
                                <div className="border border-dashed border-slate-200 rounded p-1.5 md:p-2 text-center"><p className="text-[8px] md:text-[9px] text-slate-500 mb-0.5">20mダッシュ</p><p className="text-sm md:text-base font-black text-[#0b1c3a]">{getLatestVal('sprint_20m') ?? '-'}<span className="text-[8px] md:text-[9px] ml-0.5 text-slate-400 font-normal">秒</span></p></div>
                                
                                <div className="border border-dashed border-slate-200 rounded p-1.5 md:p-2 text-center"><p className="text-[8px] md:text-[9px] text-slate-500 mb-0.5">垂直跳び</p><p className="text-sm md:text-base font-black text-[#0b1c3a]">{getLatestVal('vertical_jump') ?? '-'}<span className="text-[8px] md:text-[9px] ml-0.5 text-slate-400 font-normal">cm</span></p></div>
                                <div className="border border-dashed border-slate-200 rounded p-1.5 md:p-2 text-center"><p className="text-[8px] md:text-[9px] text-slate-500 mb-0.5">立ち幅跳び</p><p className="text-sm md:text-base font-black text-[#0b1c3a]">{getLatestVal('broad_jump') ?? '-'}<span className="text-[8px] md:text-[9px] ml-0.5 text-slate-400 font-normal">cm</span></p></div>
                                <div className="border border-dashed border-slate-200 rounded p-1.5 md:p-2 text-center"><p className="text-[8px] md:text-[9px] text-slate-500 mb-0.5">30m走</p><p className="text-sm md:text-base font-black text-[#0b1c3a]">{getLatestVal('sprint_30m') ?? '-'}<span className="text-[8px] md:text-[9px] ml-0.5 text-slate-400 font-normal">秒</span></p></div>
                                <div className="border border-dashed border-slate-200 rounded p-1.5 md:p-2 text-center"><p className="text-[8px] md:text-[9px] text-slate-500 mb-0.5">バック走10m</p><p className="text-sm md:text-base font-black text-[#0b1c3a]">{getLatestVal('back_run_10m') ?? '-'}<span className="text-[8px] md:text-[9px] ml-0.5 text-slate-400 font-normal">秒</span></p></div>
                                <div className="border border-dashed border-slate-200 rounded p-1.5 md:p-2 text-center"><p className="text-[8px] md:text-[9px] text-slate-500 mb-0.5">反復横跳び</p><p className="text-sm md:text-base font-black text-[#0b1c3a]">{getLatestVal('side_steps') ?? '-'}<span className="text-[8px] md:text-[9px] ml-0.5 text-slate-400 font-normal">回</span></p></div>
                                <div className="border border-dashed border-slate-200 rounded p-1.5 md:p-2 text-center"><p className="text-[8px] md:text-[9px] text-slate-500 mb-0.5">メディシン(下)</p><p className="text-sm md:text-base font-black text-[#0b1c3a]">{getLatestVal('med_ball_under') ?? '-'}<span className="text-[8px] md:text-[9px] ml-0.5 text-slate-400 font-normal">m</span></p></div>
                                
                                <div className="border border-dashed border-slate-200 rounded p-1.5 md:p-2 text-center"><p className="text-[8px] md:text-[9px] text-slate-500 mb-0.5">スクワット</p><p className="text-sm md:text-base font-black text-[#0b1c3a]">{getLatestVal('squat') ?? '-'}<span className="text-[8px] md:text-[9px] ml-0.5 text-slate-400 font-normal">kg</span></p></div>
                                <div className="border border-dashed border-slate-200 rounded p-1.5 md:p-2 text-center"><p className="text-[8px] md:text-[9px] text-slate-500 mb-0.5">デッドリフト</p><p className="text-sm md:text-base font-black text-[#0b1c3a]">{getLatestVal('deadlift') ?? '-'}<span className="text-[8px] md:text-[9px] ml-0.5 text-slate-400 font-normal">kg</span></p></div>
                                <div className="border border-dashed border-slate-200 rounded p-1.5 md:p-2 text-center"><p className="text-[8px] md:text-[9px] text-slate-500 mb-0.5">メディシン(後)</p><p className="text-sm md:text-base font-black text-[#0b1c3a]">{getLatestVal('med_ball_back') ?? '-'}<span className="text-[8px] md:text-[9px] ml-0.5 text-slate-400 font-normal">m</span></p></div>
                                <div className="border border-dashed border-slate-200 rounded p-1.5 md:p-2 text-center"><p className="text-[8px] md:text-[9px] text-slate-500 mb-0.5">握力 (右)</p><p className="text-sm md:text-base font-black text-[#0b1c3a]">{getLatestVal('grip_r') ?? '-'}<span className="text-[8px] md:text-[9px] ml-0.5 text-slate-400 font-normal">kg</span></p></div>
                                <div className="border border-dashed border-slate-200 rounded p-1.5 md:p-2 text-center"><p className="text-[8px] md:text-[9px] text-slate-500 mb-0.5">握力 (左)</p><p className="text-sm md:text-base font-black text-[#0b1c3a]">{getLatestVal('grip_l') ?? '-'}<span className="text-[8px] md:text-[9px] ml-0.5 text-slate-400 font-normal">kg</span></p></div>
                            </div>
                            <p className="text-[9px] text-slate-400 mt-1.5 text-right">※ 身長・体重は選手マスタ優先、その他は空欄を除く最新記録を表示しています</p>
                        </div>
                    </div>

                    <div className="bg-white border border-slate-200 shadow-sm rounded-xl p-3 md:p-4">
                        <div className="flex justify-between items-center mb-2">
                            <h3 className="text-xs font-bold text-slate-700 border-l-4 border-[#0b1c3a] pl-2">身体能力推移グラフ</h3>
                        </div>
                        <SvgLineChart />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        {CATEGORIES.map((cat) => (
                            <React.Fragment key={cat.id}>
                                {renderTable(cat)}
                            </React.Fragment>
                        ))}
                        
                        <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-4 w-full md:col-span-2 xl:col-span-3 flex flex-col">
                            <h3 className="text-[11px] font-bold text-slate-700 border-l-4 border-[#0b1c3a] pl-2 mb-4">直近の測定履歴</h3>
                            {mergedRecords.length === 0 ? (
                                <div className="text-center text-slate-400 text-xs py-10 my-auto">測定データがありません</div>
                            ) : (
                                <>
                                    {/* ★ iPhone・スマホ用：横スクロール不要のカード一覧 */}
                                    <div className="md:hidden space-y-2.5">
                                        {mergedRecords.map((r, i) => (
                                            <div key={i} className="border border-slate-200 rounded-lg p-3 bg-slate-50/50">
                                                <div className="flex justify-between items-center mb-2 pb-1.5 border-b border-dashed border-slate-200">
                                                    <span className="font-black text-slate-700 text-xs">{r.date.replace(/-/g, '/')}</span>
                                                    {canEditTargetPlayer && (
                                                        <div className="flex gap-1.5">
                                                            <button onClick={() => openEditInput(r)} className="text-[10px] font-bold text-blue-600 border border-blue-200 bg-blue-50 rounded px-2.5 py-0.5">編集</button>
                                                            <button onClick={() => handleDelete(r.id)} className="text-[10px] font-bold text-red-500 border border-red-200 bg-red-50 rounded px-2.5 py-0.5">削除</button>
                                                        </div>
                                                    )}
                                                </div>
                                                <div className="grid grid-cols-3 gap-2 text-center text-[10px]">
                                                    <div className="bg-white rounded p-1.5 border border-slate-100"><p className="text-slate-400 text-[8px]">垂直跳び</p><p className="font-bold text-slate-800">{r.vertical_jump || '-'}</p></div>
                                                    <div className="bg-white rounded p-1.5 border border-slate-100"><p className="text-slate-400 text-[8px]">立ち幅跳び</p><p className="font-bold text-slate-800">{r.broad_jump || '-'}</p></div>
                                                    <div className="bg-white rounded p-1.5 border border-slate-100"><p className="text-blue-500 text-[8px]">30m走</p><p className="font-bold text-blue-600">{r.sprint_30m || '-'}</p></div>
                                                    <div className="bg-white rounded p-1.5 border border-slate-100"><p className="text-orange-500 text-[8px]">バック走10m</p><p className="font-bold text-orange-500">{r.back_run_10m || '-'}</p></div>
                                                    <div className="bg-white rounded p-1.5 border border-slate-100"><p className="text-purple-500 text-[8px]">反復横跳び</p><p className="font-bold text-purple-500">{r.side_steps || '-'}</p></div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>

                                    {/* PC・iPad用：従来通りの表形式 */}
                                    <div className="hidden md:block overflow-x-auto hide-scrollbar flex-1">
                                        <table className="w-full text-[10px] text-center whitespace-nowrap">
                                            <thead className="text-slate-400 border-b border-dashed border-slate-300 bg-slate-50">
                                                <tr>
                                                    <th className="py-2 text-left font-normal px-2 rounded-tl">測定日</th>
                                                    <th className="py-2 font-normal px-2">垂直跳び</th>
                                                    <th className="py-2 font-normal px-2">立ち幅跳び</th>
                                                    <th className="py-2 font-normal px-2 text-blue-600">30m走</th>
                                                    <th className="py-2 font-normal px-2 text-orange-500">バック走10m</th>
                                                    <th className="py-2 font-normal px-2 text-purple-500">反復横跳び</th>
                                                    {canEditTargetPlayer && <th className="py-2 font-normal px-2 rounded-tr">操作</th>}
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-dashed divide-slate-100">
                                                {mergedRecords.map((r, i) => (
                                                    <tr key={i} className="hover:bg-slate-50">
                                                        <td className="py-2.5 text-left font-bold text-slate-600 px-2">{r.date.replace(/-/g, '/')}</td>
                                                        <td className="py-2.5 px-2 font-bold">{r.vertical_jump || '-'}</td>
                                                        <td className="py-2.5 px-2 font-bold">{r.broad_jump || '-'}</td>
                                                        <td className="py-2.5 px-2 font-bold text-blue-600">{r.sprint_30m || '-'}</td>
                                                        <td className="py-2.5 px-2 font-bold text-orange-500">{r.back_run_10m || '-'}</td>
                                                        <td className="py-2.5 px-2 font-bold text-purple-500">{r.side_steps || '-'}</td>
                                                        {canEditTargetPlayer && (
                                                            <td className="py-2.5 px-2 flex justify-center gap-1">
                                                                <button onClick={() => openEditInput(r)} className="text-[9px] text-blue-600 border border-blue-200 bg-blue-50 rounded px-1.5 py-0.5 hover:bg-blue-100">編集</button>
                                                                <button onClick={() => handleDelete(r.id)} className="text-[9px] text-red-500 border border-red-200 bg-red-50 rounded px-1.5 py-0.5 hover:bg-red-100">削除</button>
                                                            </td>
                                                        )}
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="bg-[#f8f9fa] min-h-screen pb-24 md:pb-12 animate-fade-in relative z-50">
            
            <div className="bg-[#0b1c3a] px-4 md:px-8 py-3 md:py-4 flex flex-col md:flex-row justify-between items-center shadow-lg border-b border-blue-900 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] gap-3 sticky top-0 z-20">
                <div className="flex items-center w-full md:w-auto">
                    <button onClick={() => setViewMode('dashboard')} className="text-blue-300 hover:text-white transition-colors font-bold flex items-center gap-1 mr-4">
                        ◀ <span className="hidden sm:inline">戻る</span>
                    </button>
                    <h2 className="text-base md:text-xl font-bold text-white flex items-center gap-2 tracking-widest">
                        {editingRecordId ? '身体能力データの編集' : '新規測定結果の追加'}
                    </h2>
                </div>
                
                {/* PC・iPad用の上部保存ボタン */}
                <div className="hidden md:flex items-center justify-end gap-6">
                    <button onClick={handleSave} className="relative flex items-center gap-1.5 px-8 py-2.5 bg-gradient-to-r from-cyan-600 to-blue-700 hover:from-cyan-500 hover:to-blue-600 text-white border border-cyan-400/30 rounded-lg text-sm font-black transition-all duration-300 shadow-[0_4px_15px_rgba(6,182,212,0.3)] hover:shadow-[0_6px_20px_rgba(6,182,212,0.5)] transform hover:-translate-y-0.5 group overflow-hidden whitespace-nowrap">
                        <div className="absolute inset-0 w-full h-full bg-gradient-to-r from-transparent via-white/30 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700 ease-in-out"></div>
                        <span className="relative z-10">💾 {editingRecordId ? '更新する' : '保存する'}</span>
                    </button>
                </div>
            </div>

            <div className="px-3 md:px-6 pt-4 md:pt-6 max-w-[1400px] mx-auto">
                <div className="bg-white border border-slate-200 rounded-xl p-4 md:p-5 flex flex-col md:flex-row gap-4 md:gap-6 items-center shadow-sm mb-5 relative">
                    <div className="md:absolute md:top-4 md:right-4 w-full md:w-auto flex justify-end">
                        {isPlayerRole ? (
                            <span className="border border-blue-200 rounded-lg px-3 py-1.5 text-xs font-bold text-blue-700 bg-blue-50">
                                #{targetPlayer.number} {targetPlayer.displayName} (本人入力)
                            </span>
                        ) : (
                            <select value={selectedPlayerId} onChange={(e) => setSelectedPlayerId(e.target.value)} className="border border-blue-300 rounded-lg px-3 py-1.5 text-xs font-bold text-blue-700 outline-none focus:border-blue-500 bg-blue-50/50 shadow-sm cursor-pointer">
                                {displayPlayers.map(p => (
                                    <option 
                                        key={p.id} 
                                        value={p.id}
                                        className={p.isRetired ? "text-slate-400 font-normal" : "text-black"}
                                    >
                                        #{p.number} {p.displayName}
                                    </option>
                                ))}
                            </select>
                        )}
                    </div>

                    <div className="w-20 h-24 md:w-24 md:h-28 bg-slate-100 rounded-lg overflow-hidden border border-slate-200 shrink-0 shadow-sm flex items-center justify-center">
                        {targetPlayer.photo ? <img src={targetPlayer.photo} alt="face" className="w-full h-full object-cover" /> : <span className="text-xs text-slate-400 font-bold">NO IMAGE</span>}
                    </div>
                    
                    <div className="flex-1 w-full grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6 pt-1">
                        <div className="col-span-2 md:col-span-4 border-b border-slate-100 pb-2 md:pb-3 mb-1">
                            <h2 className="text-xl md:text-2xl font-black text-[#0b1c3a] mb-0.5 flex items-end gap-2">
                                {targetPlayer.displayName || targetPlayer.name} <span className="text-slate-400 font-normal text-base md:text-lg">#{targetPlayer.number}</span>
                            </h2>
                            <p className="text-slate-500 font-bold text-xs md:text-sm">{targetPlayer.position} / {targetPlayer.batting_hand}</p>
                        </div>
                        <div><p className="text-[10px] text-slate-400 mb-1">生年月日</p><p className="font-bold text-slate-700 text-xs md:text-sm">{targetPlayer.birth_date ? `${targetPlayer.birth_date.replace(/-/g,'/')} (${calcAge(targetPlayer.birth_date)}歳)` : '未登録'}</p></div>
                        <div><p className="text-[10px] text-slate-400 mb-1">利き腕 / 打席</p><p className="font-bold text-slate-700 text-xs md:text-sm">{targetPlayer.batting_hand}</p></div>
                        <div><p className="text-[10px] text-slate-400 mb-1">ポジション</p><p className="font-bold text-slate-700 text-xs md:text-sm">{targetPlayer.position}</p></div>
                        <div>
                            <p className="text-[10px] font-bold text-red-500 mb-1 flex items-center gap-1">測定日 <span className="text-red-500">*</span></p>
                            <input type="date" value={inputDate} onChange={e=>setInputDate(e.target.value)} className="border-b-2 border-slate-300 outline-none focus:border-[#0b1c3a] text-slate-700 w-full font-bold bg-transparent pb-1 text-xs md:text-sm" />
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 md:gap-6">
                    {CATEGORIES.map((cat) => (
                        <div key={cat.id} className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden hover:shadow-md transition-shadow">
                            <h3 className="bg-slate-50 border-b border-slate-200 px-4 md:px-5 py-3 text-xs md:text-sm font-black text-[#0b1c3a] flex items-center gap-2">
                                <span className="bg-[#0b1c3a] text-white w-5 h-5 md:w-6 md:h-6 rounded-full flex items-center justify-center text-[10px] md:text-xs">{cat.id}</span> {cat.title}
                            </h3>
                            <div className="p-3 md:p-5">
                                <table className="w-full text-xs text-center whitespace-nowrap">
                                    <thead className="text-slate-400 border-b border-slate-100">
                                        <tr><th className="py-2 text-left font-normal">種目</th><th className="py-2 font-normal w-24">測定値</th><th className="py-2 font-normal w-10">単位</th><th className="py-2 font-normal text-slate-300">前回</th></tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-50">
                                        {cat.items.map((item) => (
                                            <tr key={item.key}>
                                                <td className="py-3 text-left font-bold text-slate-700 text-[11px] md:text-xs">{item.label}</td>
                                                <td className="py-3">
                                                    <input 
                                                        type="number" step="0.1"
                                                        value={formData[item.key] || ''} 
                                                        onChange={(e) => handleInputChange(item.key, e.target.value)}
                                                        className="w-20 border border-slate-300 rounded-lg px-2 py-2 text-center outline-none focus:border-[#0b1c3a] font-black text-[#0b1c3a] bg-slate-50 focus:bg-white transition-colors" 
                                                    />
                                                </td>
                                                <td className="py-3 text-slate-500 text-[11px]">{item.unit}</td>
                                                <td className="py-3 text-slate-300 font-mono text-[11px]">{getLatestVal(item.key) || '-'}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    ))}

                    <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden md:col-span-2 xl:col-span-3">
                        <div className="px-4 md:px-5 py-3 bg-slate-50 border-b border-slate-200">
                            <h3 className="font-black text-[#0b1c3a] text-xs md:text-sm flex items-center gap-2">
                                <span className="bg-[#0b1c3a] text-white w-5 h-5 md:w-6 md:h-6 rounded-full flex items-center justify-center text-[10px] md:text-xs">✎</span> 過去のケガ・備考
                            </h3>
                        </div>
                        <div className="p-4 md:p-5">
                            <textarea 
                                value={memo} 
                                onChange={e => setMemo(e.target.value)} 
                                placeholder="過去のケガの履歴や、現在の痛み・違和感などを入力してください"
                                className="w-full border-2 border-slate-200 rounded-xl p-3 md:p-4 text-xs md:text-sm outline-none focus:border-[#0b1c3a] bg-slate-50 resize-none h-28 md:h-32 transition-colors font-bold text-slate-700"
                            ></textarea>
                        </div>
                    </div>
                </div>
            </div>

            {/* ★ iPhone・スマホ用：親指でいつでも押せる下部固定フッター */}
            <div className="md:hidden fixed bottom-0 left-0 w-full bg-white border-t border-slate-200 shadow-[0_-6px_16px_rgba(0,0,0,0.1)] px-3 py-2.5 z-[100] flex gap-2.5" style={{ paddingBottom: 'calc(0.6rem + env(safe-area-inset-bottom))' }}>
                <button
                    type="button"
                    onClick={() => setViewMode('dashboard')}
                    className="w-24 bg-slate-100 text-slate-700 border border-slate-300 rounded-xl font-bold text-xs active:bg-slate-200 transition-colors"
                >
                    ◀ 戻る
                </button>
                <button
                    type="button"
                    onClick={handleSave}
                    className="flex-1 bg-gradient-to-r from-cyan-600 to-blue-700 text-white py-3 rounded-xl font-black text-sm shadow-md active:scale-95 transition-transform flex items-center justify-center gap-1.5"
                >
                    <span>💾 {editingRecordId ? '更新する' : '保存する'}</span>
                </button>
            </div>
        </div>
    );
}