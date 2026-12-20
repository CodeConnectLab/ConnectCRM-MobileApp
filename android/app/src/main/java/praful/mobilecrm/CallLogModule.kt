package com.calllog

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.database.Cursor
import android.provider.CallLog
import android.telephony.SubscriptionInfo
import android.telephony.SubscriptionManager
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableArray
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

class CallLogModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String {
        return "CallLogModule"
    }

    private fun hasPhoneStatePermission(): Boolean {
        return reactApplicationContext.checkSelfPermission(Manifest.permission.READ_PHONE_STATE) ==
            PackageManager.PERMISSION_GRANTED
    }

    private fun activeSubscriptions(): List<SubscriptionInfo> {
        if (!hasPhoneStatePermission()) return emptyList()
        return try {
            val subscriptionManager = reactApplicationContext
                .getSystemService(Context.TELEPHONY_SUBSCRIPTION_SERVICE) as SubscriptionManager
            subscriptionManager.activeSubscriptionInfoList ?: emptyList()
        } catch (e: Exception) {
            emptyList()
        }
    }

    /**
     * Match a call-log phone_account_id (the "subscription_id" column; OEMs
     * store either the numeric subscription id or the SIM ICCID in it) to an
     * active subscription.
     */
    private fun findSubscription(
        phoneAccountId: String?,
        subscriptions: List<SubscriptionInfo>
    ): SubscriptionInfo? {
        if (phoneAccountId.isNullOrEmpty()) return null
        return subscriptions.find { info ->
            phoneAccountId == info.subscriptionId.toString() ||
                (!info.iccId.isNullOrEmpty() &&
                    (phoneAccountId == info.iccId || phoneAccountId.endsWith(info.iccId)))
        }
    }

    /**
     * Default dialer package. Google Dialer keeps call recordings in private
     * storage no other app can read, so JS warns the user instead of
     * promising recording upload on such devices.
     */
    @ReactMethod
    fun getDefaultDialer(promise: Promise) {
        try {
            val telecom = reactApplicationContext.getSystemService(Context.TELECOM_SERVICE)
                    as android.telecom.TelecomManager
            promise.resolve(telecom.defaultDialerPackage)
        } catch (e: Exception) {
            promise.resolve(null)
        }
    }

    /**
     * Active SIMs on the device. Returns an empty array when READ_PHONE_STATE
     * has not been granted. iccId may be empty on Android 10+ without carrier
     * privileges — JS should match by subscriptionId first.
     */
    @ReactMethod
    fun getSimInfo(promise: Promise) {
        val simArray: WritableArray = Arguments.createArray()
        try {
            for (info in activeSubscriptions()) {
                val sim = Arguments.createMap()
                sim.putInt("subscriptionId", info.subscriptionId)
                sim.putInt("slotIndex", info.simSlotIndex)
                sim.putString("carrierName", info.carrierName?.toString() ?: "")
                sim.putString("displayName", info.displayName?.toString() ?: "")
                sim.putString("iccId", info.iccId ?: "")
                simArray.pushMap(sim)
            }
            promise.resolve(simArray)
        } catch (e: Exception) {
            promise.reject("SIM_INFO_ERROR", e)
        }
    }

    @ReactMethod
    fun getCallLogs(type: String, simSlot: String, limit: Int, promise: Promise) {
        val callLogsArray: WritableArray = Arguments.createArray()

        try {
            val cursor: Cursor? = reactApplicationContext.contentResolver.query(
                CallLog.Calls.CONTENT_URI,
                null,
                null,
                null,
                CallLog.Calls.DATE + " DESC"
            )

            val subscriptions = activeSubscriptions()

            cursor?.use {
                // CallLog.Calls.PHONE_ACCOUNT_ID is the column literally named
                // "subscription_id"; its value format varies per OEM.
                val phoneAccountIndex = it.getColumnIndex(CallLog.Calls.PHONE_ACCOUNT_ID)
                // ISO 8601 in real UTC. The format has a literal 'Z', so the
                // formatter must run in UTC or the value is mislabeled local time.
                val dateFormat = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.getDefault())
                dateFormat.timeZone = TimeZone.getTimeZone("UTC")
                val totalRecords = it.count // Total available records
                val actualLimit = if (limit > totalRecords) totalRecords else limit // Adjust limit based on available records

                var count = 0
                while (it.moveToNext() && count < actualLimit) {
                    val callLog = Arguments.createMap()
                    callLog.putString("name", it.getString(it.getColumnIndexOrThrow(CallLog.Calls.CACHED_NAME)))
                    callLog.putString("phoneNumber", it.getString(it.getColumnIndexOrThrow(CallLog.Calls.NUMBER)))

                    val callType = when (it.getInt(it.getColumnIndexOrThrow(CallLog.Calls.TYPE))) {
                        CallLog.Calls.INCOMING_TYPE -> "INCOMING"
                        CallLog.Calls.OUTGOING_TYPE -> "OUTGOING"
                        CallLog.Calls.MISSED_TYPE -> "MISSED"
                        CallLog.Calls.REJECTED_TYPE -> "REJECTED"
                        else -> "UNKNOWN"
                    }
                    callLog.putString("type", callType)

                    val dateMillis = it.getLong(it.getColumnIndexOrThrow(CallLog.Calls.DATE))
                    val formattedDate = dateFormat.format(Date(dateMillis))
                    callLog.putString("dateTime", formattedDate)
                    callLog.putString("timestamp", it.getString(it.getColumnIndexOrThrow(CallLog.Calls.DATE)))
                    callLog.putInt("duration", it.getInt(it.getColumnIndexOrThrow(CallLog.Calls.DURATION)))

                    val phoneAccountId = if (phoneAccountIndex != -1) it.getString(phoneAccountIndex) else null
                    callLog.putString("phoneAccountId", phoneAccountId)

                    val subscription = findSubscription(phoneAccountId, subscriptions)
                    if (subscription != null) {
                        callLog.putInt("subscriptionId", subscription.subscriptionId)
                        callLog.putString("simSlot", "SIM ${subscription.simSlotIndex + 1}")
                    } else {
                        callLog.putNull("subscriptionId")
                        callLog.putString("simSlot", "Unknown SIM")
                    }

                    callLogsArray.pushMap(callLog)
                    count++
                }
            }

            promise.resolve(callLogsArray)
        } catch (e: Exception) {
            promise.reject("ERROR", e)
        }
    }
}
