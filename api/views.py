from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django.db import transaction
import pandas as pd

from .models import (
    Team, Player, AppUser, Game, AtBatRecord, PitchRecord, 
    GameBattingResult, GamePitchingResult, PhysicalRecord
)
from .serializers import (
    TeamSerializer, PlayerSerializer, AppUserSerializer, GameSerializer, 
    AtBatRecordSerializer, PitchRecordSerializer, 
    GameBattingResultSerializer, GamePitchingResultSerializer, PhysicalRecordSerializer
)


def ensure_default_team_migration():
    """既存データ（teamが未設定のユーザー・選手・試合）を既存の先頭チームへ自動紐付け"""
    default_team = Team.objects.order_by('id').first()
    if default_team:
        AppUser.objects.filter(team__isnull=True).exclude(role='super_admin').update(team=default_team)
        Player.objects.filter(team__isnull=True).update(team=default_team)
        Game.objects.filter(team__isnull=True).update(team=default_team)


class TeamViewSet(viewsets.ModelViewSet):
    queryset = Team.objects.all().order_by('id')
    serializer_class = TeamSerializer

    def list(self, request, *args, **kwargs):
        ensure_default_team_migration()
        return super().list(request, *args, **kwargs)

    @action(detail=False, methods=['post'], url_path='register')
    def register_team(self, request):
        """新規チーム ＋ 初期チーム管理者アカウントを同時作成（セルフ登録・運用管理者発行の両対応）"""
        team_name = str(request.data.get('teamName', '')).strip()
        admin_username = str(request.data.get('adminUsername', '')).strip()
        admin_password = str(request.data.get('adminPassword', '')).strip()
        admin_email = str(request.data.get('adminEmail', '')).strip()
        must_change = bool(request.data.get('mustChangePassword', False))

        if not team_name or not admin_username or not admin_password:
            return Response(
                {'error': 'チーム名、管理者ユーザーID、パスワードはすべて必須です。'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if AppUser.objects.filter(username=admin_username).exists():
            return Response(
                {'error': 'このユーザーIDは既に使用されています。別のIDを指定してください。'},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            with transaction.atomic():
                team = Team.objects.create(
                    name=team_name,
                    season_start_month=int(request.data.get('seasonStartMonth', 4)),
                    season_start_day=int(request.data.get('seasonStartDay', 1)),
                    season_end_month=int(request.data.get('seasonEndMonth', 3)),
                    season_end_day=int(request.data.get('seasonEndDay', 31)),
                    is_active=True
                )
                admin_user = AppUser.objects.create(
                    team=team,
                    username=admin_username,
                    email=admin_email,
                    password=admin_password,
                    role='admin',
                    is_active=True,
                    must_change_password=must_change
                )
            return Response({
                'team': TeamSerializer(team).data,
                'user': AppUserSerializer(admin_user).data
            }, status=status.HTTP_201_CREATED)
        except Exception as e:
            return Response({'error': f'登録処理に失敗しました: {str(e)}'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class PlayerViewSet(viewsets.ModelViewSet):
    queryset = Player.objects.all()
    serializer_class = PlayerSerializer

    def get_queryset(self):
        ensure_default_team_migration()
        qs = Player.objects.all()
        team_id = self.request.query_params.get('team')
        if team_id:
            qs = qs.filter(team_id=team_id)
        return qs


class GameViewSet(viewsets.ModelViewSet):
    queryset = Game.objects.all()
    serializer_class = GameSerializer

    def get_queryset(self):
        ensure_default_team_migration()
        qs = Game.objects.all()
        team_id = self.request.query_params.get('team')
        if team_id:
            qs = qs.filter(team_id=team_id)
        return qs

    @action(detail=True, methods=['post'], url_path='upload-excel')
    def upload_excel(self, request, pk=None):
        game = self.get_object()
        excel_file = request.FILES.get('file')
        upload_type = request.POST.get('type')

        if not excel_file:
            return Response({'error': 'ファイルが選択されていません'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            file_name = excel_file.name.lower()
            # ★ CSV（UTF-8 / Shift-JIS）と Excel（.xlsx / .xls）の両方に自動対応
            if file_name.endswith('.csv'):
                try:
                    df = pd.read_csv(excel_file, encoding='utf-8-sig')
                except UnicodeDecodeError:
                    excel_file.seek(0)
                    df = pd.read_csv(excel_file, encoding='cp932')
            else:
                df = pd.read_excel(excel_file)

            df.columns = df.columns.astype(str).str.strip()
            df = df.fillna(0)
            
            players = list(Player.objects.filter(team=game.team))
            if not players:
                players = list(Player.objects.all())
                
            success_count = 0

            def to_int(val):
                try:
                    if pd.isna(val) or str(val).strip() == '':
                        return 0
                    return int(float(val))
                except Exception:
                    return 0

            def to_float(val):
                try:
                    if pd.isna(val) or str(val).strip() == '':
                        return 0.0
                    return float(val)
                except Exception:
                    return 0.0

            def find_player(row):
                p_num = row.get('背番号')
                if pd.notna(p_num) and str(p_num).strip() not in ['', '0', '0.0']:
                    try:
                        num_str = str(int(float(p_num)))
                        for p in players:
                            if p.number is not None and str(p.number) == num_str:
                                return p
                    except Exception:
                        pass
                
                p_name = str(row.get('選手名', '')).replace(' ', '').replace('\u3000', '')
                if p_name and p_name != '0':
                    for p in players:
                        if p.name and p.name.replace(' ', '').replace('\u3000', '') == p_name:
                            return p
                return None

            if upload_type == 'batting':
                for index, row in df.iterrows():
                    player = find_player(row)
                    if not player:
                        continue
                    
                    GameBattingResult.objects.update_or_create(
                        game=game, player=player,
                        defaults={
                            'batting_order': str(row.get('打順', '')) if row.get('打順') != 0 else '',
                            'position': str(row.get('位置', '')) if row.get('位置') != 0 else '',
                            'plate_appearances': to_int(row.get('打席', 0)),
                            'at_bats': to_int(row.get('打数', 0)),
                            'runs': to_int(row.get('得点', 0)),
                            'hits': to_int(row.get('安打', 0)),
                            'doubles': to_int(row.get('二塁打', 0)),
                            'triples': to_int(row.get('三塁打', 0)),
                            'home_runs': to_int(row.get('本塁打', 0)),
                            'rbi': to_int(row.get('打点', 0)),
                            'steals': to_int(row.get('盗塁', 0)),
                            'steal_caught': to_int(row.get('盗刺', 0)),
                            'sacrifice_bunts': to_int(row.get('犠打', 0)),
                            'sacrifice_flies': to_int(row.get('犠飛', 0)),
                            'walks': to_int(row.get('四球', 0)),
                            'hit_by_pitch': to_int(row.get('死球', 0)),
                            'strikeouts': to_int(row.get('三振', 0)),
                            'double_plays': to_int(row.get('併殺打', 0)),
                            'errors': to_int(row.get('失策', 0)),
                            'total_bases': to_int(row.get('塁打数', 0)),
                        }
                    )
                    success_count += 1

            elif upload_type == 'pitching':
                for index, row in df.iterrows():
                    player = find_player(row)
                    if not player:
                        continue
                    
                    GamePitchingResult.objects.update_or_create(
                        game=game, player=player,
                        defaults={
                            'games_played': to_int(row.get('試合', 0)) or to_int(row.get('登板', 0)),
                            'appearances': to_int(row.get('登板', 0)),
                            'innings_pitched': to_float(row.get('イニング', 0)) or to_float(row.get('投球回', 0)),
                            'outs': to_int(row.get('アウト', 0)),
                            'sacrifice_outs': to_int(row.get('犠アウト', 0)),
                            'ground_outs': to_int(row.get('ゴロo', 0)),
                            'fly_outs': to_int(row.get('フライo', 0)),
                            'strikeouts_right': to_int(row.get('奪三振右', 0)) or to_int(row.get('奪三振(右)', 0)),
                            'strikeouts_left': to_int(row.get('奪三振左', 0)) or to_int(row.get('奪三振(左)', 0)),
                            'other_outs': to_int(row.get('その他o', 0)),
                            'batters_faced_right': to_int(row.get('打席右', 0)),
                            'batters_faced_left': to_int(row.get('打席左', 0)),
                            'at_bats_right': to_int(row.get('打数右', 0)),
                            'at_bats_left': to_int(row.get('打数左', 0)),
                            'hits_allowed_right': to_int(row.get('被安打右', 0)) or to_int(row.get('被安打(右)', 0)),
                            'hits_allowed_left': to_int(row.get('被安打左', 0)) or to_int(row.get('被安打(左)', 0)),
                            'home_runs_allowed': to_int(row.get('被本塁打', 0)),
                            'walks_allowed_right': to_int(row.get('与四球右', 0)),
                            'walks_allowed_left': to_int(row.get('与四球左', 0)),
                            'hit_batters_right': to_int(row.get('与死球右', 0)),
                            'hit_batters_left': to_int(row.get('与死球左', 0)),
                            'wild_pitches': to_int(row.get('暴投', 0)),
                            'balks': to_int(row.get('ボーク', 0)),
                            'runs_allowed': to_int(row.get('失点', 0)),
                            'earned_runs': to_int(row.get('自責点', 0)),
                            'wins': to_int(row.get('勝ち', 0)),
                            'losses': to_int(row.get('負け', 0)),
                            'saves': to_int(row.get('セーブ', 0)),
                            'holds': to_int(row.get('ホールド', 0)),
                            'starts': to_int(row.get('先発', 0)),
                            'first_pitch_strikes': to_int(row.get('初球S', 0)),
                            'pitch_count': to_int(row.get('投球数', 0)),
                        }
                    )
                    success_count += 1
            else:
                return Response({'error': '不正な取込タイプです'}, status=status.HTTP_400_BAD_REQUEST)

            if success_count == 0:
                return Response(
                    {'error': '一致する選手が0名でした。選手マスタに同じ「背番号」または「選手名」が登録されているか確認してください。'},
                    status=status.HTTP_400_BAD_REQUEST
                )

            return Response({'message': f'{success_count}名の選手データを一括登録しました！'}, status=status.HTTP_200_OK)

        except Exception as e:
            return Response({'error': f'取込エラー: {str(e)}'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class AtBatRecordViewSet(viewsets.ModelViewSet):
    queryset = AtBatRecord.objects.all()
    serializer_class = AtBatRecordSerializer

    def get_queryset(self):
        qs = AtBatRecord.objects.all()
        team_id = self.request.query_params.get('team')
        if team_id:
            qs = qs.filter(game__team_id=team_id)
        return qs


class PitchRecordViewSet(viewsets.ModelViewSet):
    queryset = PitchRecord.objects.all()
    serializer_class = PitchRecordSerializer

    def get_queryset(self):
        qs = PitchRecord.objects.all()
        team_id = self.request.query_params.get('team')
        if team_id:
            qs = qs.filter(game__team_id=team_id)
        return qs


class GameBattingResultViewSet(viewsets.ModelViewSet):
    queryset = GameBattingResult.objects.all()
    serializer_class = GameBattingResultSerializer

    def get_queryset(self):
        qs = GameBattingResult.objects.all()
        team_id = self.request.query_params.get('team')
        if team_id:
            qs = qs.filter(game__team_id=team_id)
        return qs


class GamePitchingResultViewSet(viewsets.ModelViewSet):
    queryset = GamePitchingResult.objects.all()
    serializer_class = GamePitchingResultSerializer

    def get_queryset(self):
        qs = GamePitchingResult.objects.all()
        team_id = self.request.query_params.get('team')
        if team_id:
            qs = qs.filter(game__team_id=team_id)
        return qs


class AppUserViewSet(viewsets.ModelViewSet):
    queryset = AppUser.objects.all().order_by('-id')
    serializer_class = AppUserSerializer

    def get_queryset(self):
        ensure_default_team_migration()
        qs = AppUser.objects.all().order_by('-id')
        team_id = self.request.query_params.get('team')
        if team_id:
            qs = qs.filter(team_id=team_id)
        return qs


class PhysicalRecordViewSet(viewsets.ModelViewSet):
    queryset = PhysicalRecord.objects.all().order_by('-date', '-id')
    serializer_class = PhysicalRecordSerializer

    def get_queryset(self):
        qs = PhysicalRecord.objects.all().order_by('-date', '-id')
        team_id = self.request.query_params.get('team')
        if team_id:
            qs = qs.filter(player__team_id=team_id)
        return qs