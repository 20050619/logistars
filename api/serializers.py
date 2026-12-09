from rest_framework import serializers
from .models import (
    Team, Player, AppUser, Game, AtBatRecord, PitchRecord, 
    GameBattingResult, GamePitchingResult, PhysicalRecord
)

class TeamSerializer(serializers.ModelSerializer):
    playerCount = serializers.SerializerMethodField()
    gameCount = serializers.SerializerMethodField()
    userCount = serializers.SerializerMethodField()
    lastUpdatedAt = serializers.SerializerMethodField()

    class Meta: 
        model = Team
        fields = '__all__'

    def get_playerCount(self, obj):
        return obj.players.count()

    def get_gameCount(self, obj):
        return obj.games.count()

    def get_userCount(self, obj):
        return obj.users.count()

    def get_lastUpdatedAt(self, obj):
        timestamps = []
        if obj.created_at:
            timestamps.append(obj.created_at)

        latest_user = obj.users.order_by('-created_at').values_list('created_at', flat=True).first()
        if latest_user:
            timestamps.append(latest_user)

        latest_ab = AtBatRecord.objects.filter(game__team=obj).order_by('-created_at').values_list('created_at', flat=True).first()
        if latest_ab:
            timestamps.append(latest_ab)

        latest_pitch = PitchRecord.objects.filter(game__team=obj).order_by('-created_at').values_list('created_at', flat=True).first()
        if latest_pitch:
            timestamps.append(latest_pitch)

        latest_bat_excel = GameBattingResult.objects.filter(game__team=obj).order_by('-created_at').values_list('created_at', flat=True).first()
        if latest_bat_excel:
            timestamps.append(latest_bat_excel)

        latest_pit_excel = GamePitchingResult.objects.filter(game__team=obj).order_by('-created_at').values_list('created_at', flat=True).first()
        if latest_pit_excel:
            timestamps.append(latest_pit_excel)

        latest_phys = PhysicalRecord.objects.filter(player__team=obj).order_by('-created_at').values_list('created_at', flat=True).first()
        if latest_phys:
            timestamps.append(latest_phys)

        if not timestamps:
            return None
        return max(timestamps).isoformat()

class PlayerSerializer(serializers.ModelSerializer):
    retirementDate = serializers.DateField(source='retirement_date', required=False, allow_null=True)

    class Meta: 
        model = Player
        fields = '__all__'

class AppUserSerializer(serializers.ModelSerializer):
    teamId = serializers.PrimaryKeyRelatedField(
        source='team', queryset=Team.objects.all(), required=False, allow_null=True
    )
    teamName = serializers.CharField(source='team.name', read_only=True)
    linkedPlayerId = serializers.PrimaryKeyRelatedField(
        source='linked_player', queryset=Player.objects.all(), required=False, allow_null=True
    )
    isActive = serializers.BooleanField(source='is_active', default=True)
    mustChangePassword = serializers.BooleanField(source='must_change_password', default=True)

    class Meta:
        model = AppUser
        fields = ['id', 'teamId', 'teamName', 'username', 'email', 'password', 'role', 'linkedPlayerId', 'isActive', 'mustChangePassword']

class GameSerializer(serializers.ModelSerializer):
    class Meta: 
        model = Game
        fields = '__all__'

class AtBatRecordSerializer(serializers.ModelSerializer):
    class Meta: 
        model = AtBatRecord
        fields = '__all__'

class PitchRecordSerializer(serializers.ModelSerializer):
    class Meta: 
        model = PitchRecord
        fields = '__all__'

class GameBattingResultSerializer(serializers.ModelSerializer):
    class Meta: 
        model = GameBattingResult
        fields = '__all__'

class GamePitchingResultSerializer(serializers.ModelSerializer):
    class Meta: 
        model = GamePitchingResult
        fields = '__all__'

class PhysicalRecordSerializer(serializers.ModelSerializer):
    playerId = serializers.PrimaryKeyRelatedField(source='player', queryset=Player.objects.all())

    class Meta:
        model = PhysicalRecord
        fields = ['id', 'playerId', 'date', 'measurer', 'memo', 'measurements']