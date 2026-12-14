package com.connectgrc.app

import android.content.Context
import android.content.Intent
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.TotalCaloriesBurnedRecord
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import java.time.Duration
import java.time.Instant
import java.time.temporal.ChronoUnit

object HealthConnectHelper {

    val REQUIRED_PERMISSIONS: Set<String> = setOf(
        HealthPermission.getReadPermission(ExerciseSessionRecord::class),
        HealthPermission.getReadPermission(HeartRateRecord::class),
        HealthPermission.getReadPermission(DistanceRecord::class),
        HealthPermission.getReadPermission(StepsRecord::class),
        HealthPermission.getReadPermission(TotalCaloriesBurnedRecord::class)
    )

    fun createPermissionIntent(context: Context): Intent {
        return PermissionController.createRequestPermissionResultContract()
            .createIntent(context, REQUIRED_PERMISSIONS)
    }

    fun readRecentWorkouts(
        context: Context,
        days: Int,
        onPermissionNeeded: () -> Unit,
        onResult: (JSObject) -> Unit
    ) {
        CoroutineScope(Dispatchers.IO).launch {
            val result = JSObject()
            val workoutsArray = JSArray()
            val safeDays = days.coerceIn(1, 90)
            result.put("daysScanned", safeDays)

            try {
                val sdkStatus = HealthConnectClient.getSdkStatus(context)
                if (sdkStatus != HealthConnectClient.SDK_AVAILABLE) {
                    result.put("status", "unavailable")
                    result.put(
                        "message",
                        "이 단말에서 Android Health Connect를 사용할 수 없습니다. Google Play에서 'Health Connect'를 설치/업데이트해 주세요."
                    )
                    result.put("workouts", workoutsArray)
                    onResult(result)
                    return@launch
                }

                val client = HealthConnectClient.getOrCreate(context)
                val granted = client.permissionController.getGrantedPermissions()
                val hasExercisePerm = granted.contains(
                    HealthPermission.getReadPermission(ExerciseSessionRecord::class)
                )
                if (!hasExercisePerm) {
                    onPermissionNeeded()
                    result.put("status", "permission_required")
                    result.put(
                        "message",
                        "Health Connect 읽기 권한 요청 화면을 열었습니다. 운동·심박·거리 권한을 허용한 뒤 다시 동기화 버튼을 눌러주세요."
                    )
                    result.put("workouts", workoutsArray)
                    onResult(result)
                    return@launch
                }

                val endTime = Instant.now()
                val startTime = endTime.minus(safeDays.toLong(), ChronoUnit.DAYS)

                val sessionResponse = client.readRecords(
                    ReadRecordsRequest(
                        recordType = ExerciseSessionRecord::class,
                        timeRangeFilter = TimeRangeFilter.between(startTime, endTime)
                    )
                )

                for (session in sessionResponse.records) {
                    val sportType = mapExerciseType(session.exerciseType) ?: continue
                    val durationSec = Duration.between(session.startTime, session.endTime).seconds.coerceAtLeast(60)
                    val sessionRange = TimeRangeFilter.between(session.startTime, session.endTime)

                    var distanceMeters = 0.0
                    if (granted.contains(HealthPermission.getReadPermission(DistanceRecord::class))) {
                        try {
                            val distRes = client.readRecords(
                                ReadRecordsRequest(DistanceRecord::class, sessionRange)
                            )
                            distanceMeters = distRes.records.sumOf { it.distance.inMeters }
                        } catch (_: Exception) {
                        }
                    }

                    var avgHr: Int? = null
                    var maxHr: Int? = null
                    if (granted.contains(HealthPermission.getReadPermission(HeartRateRecord::class))) {
                        try {
                            val hrRes = client.readRecords(
                                ReadRecordsRequest(HeartRateRecord::class, sessionRange)
                            )
                            val bpms = hrRes.records.flatMap { rec -> rec.samples.map { it.beatsPerMinute } }
                            if (bpms.isNotEmpty()) {
                                avgHr = bpms.average().toInt()
                                maxHr = bpms.maxOrNull()?.toInt()
                            }
                        } catch (_: Exception) {
                        }
                    }

                    var calories: Int? = null
                    if (granted.contains(HealthPermission.getReadPermission(TotalCaloriesBurnedRecord::class))) {
                        try {
                            val calRes = client.readRecords(
                                ReadRecordsRequest(TotalCaloriesBurnedRecord::class, sessionRange)
                            )
                            val totalKcal = calRes.records.sumOf { it.energy.inKilocalories }
                            if (totalKcal > 0) calories = totalKcal.toInt()
                        } catch (_: Exception) {
                        }
                    }

                    var steps: Long? = null
                    if (granted.contains(HealthPermission.getReadPermission(StepsRecord::class))) {
                        try {
                            val stepRes = client.readRecords(
                                ReadRecordsRequest(StepsRecord::class, sessionRange)
                            )
                            val sumSteps = stepRes.records.sumOf { it.count }
                            if (sumSteps > 0) steps = sumSteps
                        } catch (_: Exception) {
                        }
                    }

                    val sourcePkg = session.metadata.dataOrigin.packageName
                    val sourceLabel = friendlySourceName(sourcePkg)
                    val distanceKm = Math.round((distanceMeters / 1000.0) * 100.0) / 100.0

                    val obj = JSObject()
                    obj.put("id", "hc_${session.metadata.id}")
                    obj.put("sportType", sportType)
                    obj.put("title", session.title?.takeIf { it.isNotBlank() } ?: defaultTitle(sportType, sourceLabel))
                    obj.put("startedAt", session.startTime.toString())
                    obj.put("durationSec", durationSec)
                    obj.put("distanceKm", distanceKm)
                    if (avgHr != null) obj.put("avgHr", avgHr)
                    if (maxHr != null) obj.put("maxHr", maxHr)
                    if (calories != null) obj.put("calories", calories)
                    if (steps != null) obj.put("steps", steps)
                    obj.put("sourceApp", sourceLabel)
                    workoutsArray.put(obj)
                }

                if (workoutsArray.length() == 0) {
                    result.put("status", "empty")
                    result.put(
                        "message",
                        "최근 ${safeDays}일간 Health Connect에 기록된 달리기/트레일/걷기/웨이트 운동이 없습니다. Garmin Connect 또는 삼성헬스 설정에서 'Health Connect 연동'이 켜져 있는지 확인해 주세요."
                    )
                } else {
                    result.put("status", "synced")
                    result.put(
                        "message",
                        "Health Connect에서 최근 ${safeDays}일 실제 운동 ${workoutsArray.length()}건을 성공적으로 가져왔습니다."
                    )
                }
                result.put("workouts", workoutsArray)
                onResult(result)
            } catch (e: Exception) {
                result.put("status", "error")
                result.put("message", "Health Connect 조회 실패: ${e.message ?: "알 수 없는 오류"}")
                result.put("workouts", workoutsArray)
                onResult(result)
            }
        }
    }

    private fun mapExerciseType(type: Int): String? {
        return when (type) {
            ExerciseSessionRecord.EXERCISE_TYPE_RUNNING,
            ExerciseSessionRecord.EXERCISE_TYPE_RUNNING_TREADMILL -> "running"
            ExerciseSessionRecord.EXERCISE_TYPE_HIKING -> "trail"
            ExerciseSessionRecord.EXERCISE_TYPE_WALKING -> "walking"
            ExerciseSessionRecord.EXERCISE_TYPE_WEIGHTLIFTING,
            ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING,
            ExerciseSessionRecord.EXERCISE_TYPE_CALISTHENICS -> "weight"
            else -> null
        }
    }

    private fun friendlySourceName(pkg: String): String {
        return when {
            pkg.contains("garmin", ignoreCase = true) -> "Garmin Connect"
            pkg.contains("shealth", ignoreCase = true) || pkg.contains("samsung", ignoreCase = true) -> "Samsung Health"
            pkg.contains("strava", ignoreCase = true) -> "Strava"
            pkg.contains("coros", ignoreCase = true) -> "COROS"
            pkg.contains("huami", ignoreCase = true) || pkg.contains("zepp", ignoreCase = true) -> "Zepp"
            else -> "Health Connect"
        }
    }

    private fun defaultTitle(sportType: String, sourceLabel: String): String {
        val label = when (sportType) {
            "running" -> "달리기"
            "trail" -> "트레일러닝"
            "walking" -> "걷기"
            else -> "웨이트"
        }
        return "$sourceLabel $label"
    }
}
