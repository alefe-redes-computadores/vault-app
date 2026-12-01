package com.alefejohsefe.vault

import android.content.Intent
import android.net.Uri
import androidx.activity.result.ActivityResult
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.*
import androidx.health.connect.client.records.metadata.DataOrigin
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import com.getcapacitor.*
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.*
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import kotlin.reflect.KClass
import kotlin.math.roundToInt

/** Read-only Samsung Health bridge. Foreground use only, no writes or sensor access. */
@CapacitorPlugin(name = "VaultHealthConnect")
class VaultHealthConnectPlugin : Plugin() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private val origin = "com.sec.android.app.shealth"
    // Excluded from Android backup/restore: an installation never inherits another device binding.
    private fun deviceBinding() = android.util.AtomicFile(java.io.File(context.noBackupFilesDir,"vault-hc-scope-v1"))
    private fun scopeToken(call:PluginCall):String {
        val token=call.getString("scopeToken") ?: error("Confirme o vínculo deste aparelho em Minha Saúde.")
        require(Regex("^[a-f0-9]{64}$").matches(token)) { "Vínculo inválido." }; return token
    }
    private fun requireDeviceScope(call:PluginCall) {
        val token=scopeToken(call); val saved=try { deviceBinding().readFully().toString(Charsets.UTF_8) } catch(e:java.io.FileNotFoundException) { error("Confirme o vínculo deste aparelho em Minha Saúde.") }
        check(saved==token) { "Este perfil Android está vinculado a outra pessoa ou conta. Nenhum dado foi importado." }
    }
    @PluginMethod fun bindDeviceScope(call:PluginCall) = work(call) {
        check(call.getBoolean("confirmed")==true) { "Confirme a titularidade dos dados." }
        val token=scopeToken(call); val file=deviceBinding()
        val existing=try { file.readFully().toString(Charsets.UTF_8) } catch(e:java.io.FileNotFoundException) { null }
        if(existing!=null) requireDeviceScope(call) else {
            val stream=file.startWrite()
            try { stream.write(token.toByteArray(Charsets.UTF_8)); file.finishWrite(stream) }
            catch(e:Exception) { file.failWrite(stream); throw e }
        }
        JSObject().put("bound",true)
    }
    @PluginMethod fun verifyDeviceScope(call:PluginCall) = work(call) {
        requireDeviceScope(call); JSObject().put("bound",true)
    }
    private val types: Map<String, KClass<out Record>> = mapOf(
        "sono" to SleepSessionRecord::class, "peso" to WeightRecord::class,
        "pressao_arterial" to BloodPressureRecord::class, "frequencia_cardiaca" to HeartRateRecord::class,
        "oxigenacao" to OxygenSaturationRecord::class, "caminhada" to ExerciseSessionRecord::class,
        "passos" to StepsRecord::class,
        "hrv_rmssd" to HeartRateVariabilityRmssdRecord::class
    )
    private val permissionContract = PermissionController.createRequestPermissionResultContract()
    private fun client(): HealthConnectClient {
        check(HealthConnectClient.getSdkStatus(context) == HealthConnectClient.SDK_AVAILABLE) { "Health Connect não está disponível. Instale ou atualize o serviço no Android." }
        return HealthConnectClient.getOrCreate(context)
    }
    private fun selected(call: PluginCall): List<String> {
        val a = call.getArray("types") ?: error("Selecione os tipos de dado.")
        val selected = (0 until a.length()).map { a.getString(it) }.distinct()
        require(selected.isNotEmpty() && selected.all { types.containsKey(it) }) { "Tipo de dado inválido." }
        return selected
    }
    private suspend fun result(): JSObject {
        val status = HealthConnectClient.getSdkStatus(context)
        val value = when(status) {
            HealthConnectClient.SDK_AVAILABLE -> "available"
            HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> "update_required"
            else -> "unavailable"
        }
        val permissions = if(status == HealthConnectClient.SDK_AVAILABLE) client().permissionController.getGrantedPermissions() else emptySet()
        return JSObject().put("availability",value).put("granted",JSArray(types.filter { HealthPermission.getReadPermission(it.value) in permissions }.keys.toList()))
            .put("supported",JSArray(types.keys.toList())).put("scopeBindingVersion",1)
    }
    private fun work(call: PluginCall, task: suspend () -> JSObject) {
        scope.launch {
            try { call.resolve(task()) }
            catch(e: CancellationException) { call.reject("Leitura interrompida. Abra o Vault e tente novamente.") }
            catch(e: Exception) { call.reject(e.message ?: "Não foi possível ler o Health Connect.") }
        }
    }
    @PluginMethod fun status(call: PluginCall) = work(call) { result() }
    @PluginMethod override fun requestPermissions(call: PluginCall) {
        scope.launch { try {
            client()
            val permissions = selected(call).map { HealthPermission.getReadPermission(types.getValue(it)) }.toSet()
            startActivityForResult(call,permissionContract.createIntent(context,permissions),"permissionResult")
        } catch(e: Exception) { call.reject(e.message ?: "Não foi possível pedir autorização.") } }
    }
    @ActivityCallback private fun permissionResult(call: PluginCall?, response: ActivityResult) {
        if(call != null) work(call) { result() }
    }
    @PluginMethod fun openSettings(call: PluginCall) {
        scope.launch { try {
            val status = HealthConnectClient.getSdkStatus(context)
            val intent = if(status == HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED)
                Intent(Intent.ACTION_VIEW,Uri.parse("https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata"))
            else HealthConnectClient.getHealthConnectManageDataIntent(context)
            activity.startActivity(intent); call.resolve()
        } catch(e: Exception) { call.reject("Abra as configurações do Android e procure Health Connect.") } }
    }
    // F2: independent explicit foreground permission; existing eight metric contracts stay unchanged.
    private val nutritionPermission get() = HealthPermission.getReadPermission(NutritionRecord::class)
    private suspend fun nutritionStatusResult(): JSObject {
        val available = HealthConnectClient.getSdkStatus(context) == HealthConnectClient.SDK_AVAILABLE
        val granted = available && nutritionPermission in client().permissionController.getGrantedPermissions()
        return JSObject().put("available", available).put("granted", granted)
    }
    @PluginMethod fun nutritionStatus(call: PluginCall) = work(call) { nutritionStatusResult() }
    @PluginMethod fun requestNutritionPermission(call: PluginCall) {
        scope.launch { try {
            client()
            startActivityForResult(call, permissionContract.createIntent(context, setOf(nutritionPermission)), "nutritionPermissionResult")
        } catch(e: Exception) { call.reject("Não foi possível solicitar a leitura de nutrição.") } }
    }
    @ActivityCallback private fun nutritionPermissionResult(call: PluginCall?, response: ActivityResult) {
        if(call != null) work(call) { nutritionStatusResult() }
    }
    @PluginMethod fun readNutritionPage(call: PluginCall) = work(call) {
        requireDeviceScope(call)
        val hc = client()
        check(nutritionPermission in hc.permissionController.getGrantedPermissions()) { "Permissão nutricional indisponível." }
        val start = Instant.parse(call.getString("start") ?: error("Início ausente."))
        val end = Instant.parse(call.getString("end") ?: error("Fim ausente."))
        require(start.isBefore(end) && Duration.between(start,end) <= Duration.ofDays(28) && !end.isAfter(Instant.now())) { "Período inválido." }
        val token = call.getString("cursor")
        require(token == null || (token.isNotBlank() && token.length <= 4096)) { "Cursor inválido." }
        val page = hc.readRecords(ReadRecordsRequest(recordType=NutritionRecord::class,timeRangeFilter=TimeRangeFilter.between(start,end),dataOriginFilter=setOf(DataOrigin(origin)),pageSize=500,pageToken=token))
        val rows = JSArray()
        page.records.forEach { n ->
            check(n.metadata.dataOrigin.packageName == origin) { "Origem nutricional divergente." }
            val nutrients = JSObject()
            fun put(key:String, amount:Double?, unit:String) {
                if(amount == null) return
                check(amount.isFinite() && amount >= 0) { "Valor nutricional externo inválido." }
                nutrients.put(key, if(amount == 0.0) JSObject().put("state","unknown")
                    else JSObject().put("state","known").put("amount",amount).put("unit",unit))
            }
            put("energy_kcal",n.energy?.inKilocalories,"kcal")
            put("protein_g",n.protein?.inGrams,"g")
            put("carbohydrate_g",n.totalCarbohydrate?.inGrams,"g")
            put("fat_g",n.totalFat?.inGrams,"g")
            put("fiber_g",n.dietaryFiber?.inGrams,"g")
            put("saturated_fat_g",n.saturatedFat?.inGrams,"g")
            put("trans_fat_g",n.transFat?.inGrams,"g")
            put("sugar_g",n.sugar?.inGrams,"g")
            put("sodium_mg",n.sodium?.inMilligrams,"mg")
            put("calcium_mg",n.calcium?.inMilligrams,"mg")
            put("iron_mg",n.iron?.inMilligrams,"mg")
            put("potassium_mg",n.potassium?.inMilligrams,"mg")
            put("magnesium_mg",n.magnesium?.inMilligrams,"mg")
            put("vitamin_c_mg",n.vitaminC?.inMilligrams,"mg")
            put("vitamin_b12_ug",n.vitaminB12?.inMicrograms,"ug")
            put("vitamin_d_ug",n.vitaminD?.inMicrograms,"ug")
            put("vitamin_k_ug",n.vitaminK?.inMicrograms,"ug")
            put("folate_ug",n.folate?.inMicrograms,"ug")
            put("selenium_ug",n.selenium?.inMicrograms,"ug")
            put("zinc_mg",n.zinc?.inMilligrams,"mg")
            put("phosphorus_mg",n.phosphorus?.inMilligrams,"mg")
            put("vitamin_e_mg",n.vitaminE?.inMilligrams,"mg")
            put("vitamin_b6_mg",n.vitaminB6?.inMilligrams,"mg")
            put("thiamin_mg",n.thiamin?.inMilligrams,"mg")
            put("riboflavin_mg",n.riboflavin?.inMilligrams,"mg")
            put("niacin_mg",n.niacin?.inMilligrams,"mg")
            // No added sugar or vitamin A RAE inference; no folic acid/folate summation.
            val kind = when(n.mealType) {
                MealType.MEAL_TYPE_BREAKFAST -> "breakfast"
                MealType.MEAL_TYPE_LUNCH -> "lunch"
                MealType.MEAL_TYPE_DINNER -> "dinner"
                MealType.MEAL_TYPE_SNACK -> "snack"
                else -> "unknown"
            }
            rows.put(JSObject().put("recordId",n.metadata.id).put("origin",n.metadata.dataOrigin.packageName)
                .put("type","nutrition").put("start",n.startTime.toString()).put("end",n.endTime.toString())
                .put("lastModified",n.metadata.lastModifiedTime.toString()).put("mealType",kind)
                .put("mealName",n.name ?: org.json.JSONObject.NULL).put("nutrients",nutrients))
        }
        requireDeviceScope(call)
        check(nutritionPermission in hc.permissionController.getGrantedPermissions()) { "Permissão nutricional revogada." }
        JSObject().put("records",rows).put("next",page.pageToken ?: org.json.JSONObject.NULL).put("permission",true)
    }
    private suspend fun <T : Record> readAll(hc: HealthConnectClient, type: KClass<T>, start: Instant, end: Instant): List<T> {
        val rows = mutableListOf<T>(); var token: String? = null
        do {
            val response = hc.readRecords(ReadRecordsRequest(recordType = type,timeRangeFilter = TimeRangeFilter.between(start,end),dataOriginFilter = setOf(DataOrigin(origin)),pageSize = 500,pageToken = token))
            rows.addAll(response.records)
            check(rows.size <= 6000) { "Muitos dados neste período. Tente novamente com menos tipos selecionados." }
            token = response.pageToken
        } while(token != null)
        return rows
    }
    private fun row(id: String, type: String, time: Instant, value: Number): JSObject = JSObject().put("id",id).put("origin",origin).put("type",type).put("time",time.toString()).put("value",value)
    @PluginMethod fun read(call: PluginCall) = work(call) {
        requireDeviceScope(call)
        val selected = selected(call)
        val days = call.getInt("days",28) ?: 28
        require(days in 1..28) { "Período de leitura inválido." }
        val hc = client(); val permissions = hc.permissionController.getGrantedPermissions()
        val allowed = selected.filter { HealthPermission.getReadPermission(types.getValue(it)) in permissions }
        val end = Instant.now(); val start = end.minus(Duration.ofDays(days.toLong()))
        val records = JSArray()
        if("sono" in allowed) readAll(hc,SleepSessionRecord::class,start,end).filter { !it.endTime.isAfter(end) }.forEach {
            val min = Duration.between(it.startTime,it.endTime).toMillis().toDouble().div(60000).roundToInt()
            records.put(row(it.metadata.id,"sono",it.endTime,min).put("start",it.startTime.toString()).put("end",it.endTime.toString()).put("lastModified",it.metadata.lastModifiedTime.toString()))
        }
        if("peso" in allowed) readAll(hc,WeightRecord::class,start,end).forEach { records.put(row(it.metadata.id,"peso",it.time,it.weight.inKilograms).put("lastModified",it.metadata.lastModifiedTime.toString())) }
        if("pressao_arterial" in allowed) readAll(hc,BloodPressureRecord::class,start,end).forEach {
            records.put(row(it.metadata.id,"pressao_arterial",it.time,it.systolic.inMillimetersOfMercury.roundToInt()).put("second",it.diastolic.inMillimetersOfMercury.roundToInt()).put("lastModified",it.metadata.lastModifiedTime.toString()))
        }
        if("oxigenacao" in allowed) readAll(hc,OxygenSaturationRecord::class,start,end).forEach { records.put(row(it.metadata.id,"oxigenacao",it.time,it.percentage.value.roundToInt()).put("lastModified",it.metadata.lastModifiedTime.toString())) }
        if("caminhada" in allowed) readAll(hc,ExerciseSessionRecord::class,start,end).filter { it.exerciseType == ExerciseSessionRecord.EXERCISE_TYPE_WALKING && !it.endTime.isAfter(end) }.forEach {
            val min = Duration.between(it.startTime,it.endTime).toMillis().toDouble().div(60000).roundToInt()
            records.put(row(it.metadata.id,"caminhada",it.endTime,min).put("start",it.startTime.toString()).put("end",it.endTime.toString()).put("lastModified",it.metadata.lastModifiedTime.toString()))
        }
        // M101 P2 — passos são cumulativos. Agregação por dia na origem Samsung,
        // sem somar linhas repetidas nem converter ausência de leitura em zero.
        // O Android pode gerar passos de outras origens; estes NÃO são atribuídos
        // automaticamente ao relógio/anel nem à origem Samsung.
        if("passos" in allowed) {
            val zone = ZoneId.systemDefault()
            var day = LocalDate.now(zone).minusDays(days.toLong()-1)
            val today = LocalDate.now(zone)
            while(!day.isAfter(today)) {
                val a = maxOf(day.atStartOfDay(zone).toInstant(), start)
                val b = minOf(day.plusDays(1).atStartOfDay(zone).toInstant(), end)
                if(b.isAfter(a)) {
                    val total = hc.aggregate(AggregateRequest(
                        metrics = setOf(StepsRecord.COUNT_TOTAL),
                        timeRangeFilter = TimeRangeFilter.between(a,b),
                        dataOriginFilter = setOf(DataOrigin(origin))
                    ))[StepsRecord.COUNT_TOTAL]
                    if(total != null && total > 0L) records.put(
                        row("daily-$day", "passos", b.minusMillis(1), total).put("dailyTotal",true)
                    )
                }
                day = day.plusDays(1)
            }
        }
        // M101 P3 — RMSSD é uma medição pontual (ms), não a frequência cardíaca.
        // Somente registros Samsung com permissão de leitura explícita; não se
        // infere sensor, média do dia nem estado clínico a partir dos valores.
        if("hrv_rmssd" in allowed) {
            readAll(hc,HeartRateVariabilityRmssdRecord::class,start,end)
                .filter { !it.time.isAfter(end) && it.heartRateVariabilityMillis.isFinite()
                    && it.heartRateVariabilityMillis in 1.0..200.0 }
                .forEach { records.put(row(it.metadata.id,"hrv_rmssd",it.time,it.heartRateVariabilityMillis).put("lastModified",it.metadata.lastModifiedTime.toString())) }
        }
        // Daily aggregation avoids importing thousands of heart-rate samples and counting wearable sources twice.
        if("frequencia_cardiaca" in allowed) {
            val zone = ZoneId.systemDefault(); var day = LocalDate.now(zone).minusDays(days.toLong()-1)
            val today = LocalDate.now(zone)
            while(!day.isAfter(today)) {
                val a = day.atStartOfDay(zone).toInstant(); val b = minOf(day.plusDays(1).atStartOfDay(zone).toInstant(),end)
                val aggregate = hc.aggregate(AggregateRequest(metrics = setOf(HeartRateRecord.BPM_AVG),timeRangeFilter = TimeRangeFilter.between(a,b),dataOriginFilter = setOf(DataOrigin(origin))))
                val avg = aggregate[HeartRateRecord.BPM_AVG]
                if(avg != null) records.put(row("daily-$day","frequencia_cardiaca",b.minusMillis(1),avg.toDouble().roundToInt()).put("dailyAverage",true))
                day = day.plusDays(1)
            }
        }
        check(records.length() <= 6000) { "Muitos dados neste período. Reduza os tipos selecionados." }
        requireDeviceScope(call)
        val stillGranted=hc.permissionController.getGrantedPermissions()
        check(allowed.all { HealthPermission.getReadPermission(types.getValue(it)) in stillGranted }) { "Permissão revogada durante a leitura." }
        JSObject().put("records",records).put("granted",JSArray(allowed))
    }
    override fun handleOnDestroy() { scope.cancel(); super.handleOnDestroy() }
}
