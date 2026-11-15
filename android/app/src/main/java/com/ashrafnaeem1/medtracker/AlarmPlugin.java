package com.ashrafnaeem1.medtracker;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "NativeAlarm")
public class AlarmPlugin extends Plugin {

    private BroadcastReceiver actionReceiver;

    @Override
    public void load() {
        super.load();
        registerActionReceiver();
    }

    @android.annotation.SuppressLint("UnspecifiedRegisterReceiverFlag")
    private void registerActionReceiver() {
        actionReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (intent == null) return;
                String action = intent.getStringExtra("action");
                String slotKey = intent.getStringExtra("slotKey");
                String medicineName = intent.getStringExtra("medicineName");

                JSObject data = new JSObject();
                data.put("action", action);
                data.put("slotKey", slotKey);
                data.put("medicineName", medicineName);

                notifyListeners("alarmAction", data);
            }
        };

        IntentFilter filter = new IntentFilter("com.ashrafnaeem1.medtracker.ALARM_ACTION");
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            getContext().registerReceiver(actionReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        } else {
            getContext().registerReceiver(actionReceiver, filter);
        }
    }

    @PluginMethod
    public void setAlarm(PluginCall call) {
        Integer requestCode = call.getInt("requestCode");
        Long timestamp = call.getLong("timestamp");
        String medicineName = call.getString("medicineName", "Medicine");
        String formula = call.getString("formula", "");
        String time = call.getString("time", "");
        String slotKey = call.getString("slotKey", "");

        if (requestCode == null || timestamp == null) {
            call.reject("requestCode and timestamp are required");
            return;
        }

        try {
            AlarmManager alarmManager = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
            if (alarmManager != null) {
                Intent intent = new Intent(getContext(), AlarmReceiver.class);
                intent.putExtra("medicineName", medicineName);
                intent.putExtra("formula", formula);
                intent.putExtra("time", time);
                intent.putExtra("slotKey", slotKey);

                PendingIntent pendingIntent = PendingIntent.getBroadcast(
                        getContext(),
                        requestCode,
                        intent,
                        PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0)
                );

                Intent showIntent = new Intent(getContext(), AlarmActivity.class);
                showIntent.putExtra("medicineName", medicineName);
                showIntent.putExtra("formula", formula);
                showIntent.putExtra("time", time);
                showIntent.putExtra("slotKey", slotKey);

                PendingIntent showPendingIntent = PendingIntent.getActivity(
                        getContext(),
                        requestCode,
                        showIntent,
                        PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0)
                );

                AlarmManager.AlarmClockInfo clockInfo = new AlarmManager.AlarmClockInfo(timestamp, showPendingIntent);
                alarmManager.setAlarmClock(clockInfo, pendingIntent);

                JSObject ret = new JSObject();
                ret.put("success", true);
                call.resolve(ret);
            } else {
                call.reject("AlarmManager is unavailable");
            }
        } catch (Exception e) {
            call.reject("Failed to schedule exact alarm: " + e.getMessage());
        }
    }

    @PluginMethod
    public void cancelAlarm(PluginCall call) {
        Integer requestCode = call.getInt("requestCode");
        if (requestCode == null) {
            call.reject("requestCode is required");
            return;
        }

        try {
            AlarmManager alarmManager = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
            if (alarmManager != null) {
                Intent intent = new Intent(getContext(), AlarmReceiver.class);
                PendingIntent pendingIntent = PendingIntent.getBroadcast(
                        getContext(),
                        requestCode,
                        intent,
                        PendingIntent.FLAG_NO_CREATE | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0)
                );
                if (pendingIntent != null) {
                    alarmManager.cancel(pendingIntent);
                    pendingIntent.cancel();
                }
            }
            JSObject ret = new JSObject();
            ret.put("success", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to cancel alarm: " + e.getMessage());
        }
    }

    @PluginMethod
    public void stopRinging(PluginCall call) {
        try {
            Intent serviceIntent = new Intent(getContext(), AlarmService.class);
            serviceIntent.setAction(AlarmService.ACTION_STOP_ALARM);
            getContext().startService(serviceIntent);

            JSObject ret = new JSObject();
            ret.put("success", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to stop ringing: " + e.getMessage());
        }
    }

    @Override
    protected void handleOnDestroy() {
        if (actionReceiver != null) {
            try {
                getContext().unregisterReceiver(actionReceiver);
            } catch (Exception e) {
                e.printStackTrace();
            }
        }
        super.handleOnDestroy();
    }
}
