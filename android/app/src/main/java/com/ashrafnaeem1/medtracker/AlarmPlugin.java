package com.ashrafnaeem1.medtracker;

import android.app.AlarmManager;
import android.app.DownloadManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.media.MediaScannerConnection;
import android.os.Build;
import android.os.Environment;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "NativeAlarm")
public class AlarmPlugin extends Plugin {

    private BroadcastReceiver actionReceiver;
    private BroadcastReceiver stateReceiver;

    @Override
    public void load() {
        super.load();
        registerActionReceiver();
        registerStateReceiver();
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

    @android.annotation.SuppressLint("UnspecifiedRegisterReceiverFlag")
    private void registerStateReceiver() {
        stateReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (intent == null) return;
                boolean ringing = intent.getBooleanExtra("ringing", false);
                String slotKey = intent.getStringExtra("slotKey");
                String medicineName = intent.getStringExtra("medicineName");
                String time = intent.getStringExtra("time");
                String formula = intent.getStringExtra("formula");

                JSObject data = new JSObject();
                data.put("ringing", ringing);
                data.put("slotKey", slotKey);
                data.put("medicineName", medicineName);
                data.put("time", time);
                data.put("formula", formula);

                notifyListeners("alarmState", data);
            }
        };

        IntentFilter filter = new IntentFilter("com.ashrafnaeem1.medtracker.ALARM_STATE");
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            getContext().registerReceiver(stateReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        } else {
            getContext().registerReceiver(stateReceiver, filter);
        }
    }

    @PluginMethod
    public void getActiveAlarm(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("ringing", AlarmService.isAlarmRinging);
        ret.put("slotKey", AlarmService.currentSlotKey);
        ret.put("medicineName", AlarmService.currentMedicineName);
        ret.put("time", AlarmService.currentTime);
        ret.put("formula", AlarmService.currentFormula);
        call.resolve(ret);
    }

    @PluginMethod
    public void getPendingLaunchSlot(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("slotKey", MainActivity.pendingSlotKey);
        ret.put("action", MainActivity.pendingAction);
        MainActivity.pendingSlotKey = null;
        MainActivity.pendingAction = null;
        call.resolve(ret);
    }

    @PluginMethod
    public void checkExactAlarmPermission(PluginCall call) {
        JSObject ret = new JSObject();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            AlarmManager alarmManager = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
            boolean canSchedule = alarmManager != null && alarmManager.canScheduleExactAlarms();
            ret.put("granted", canSchedule);
        } else {
            ret.put("granted", true);
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void requestExactAlarmPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            try {
                Intent intent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
                intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
            } catch (Exception e) {
                e.printStackTrace();
            }
        }
        JSObject ret = new JSObject();
        ret.put("success", true);
        call.resolve(ret);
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

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    if (!alarmManager.canScheduleExactAlarms()) {
                        try {
                            alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, timestamp, pendingIntent);
                            JSObject ret = new JSObject();
                            ret.put("success", true);
                            ret.put("exact", false);
                            call.resolve(ret);
                            return;
                        } catch (Exception ex) {
                            // Continue to setAlarmClock below
                        }
                    }
                }

                AlarmManager.AlarmClockInfo clockInfo = new AlarmManager.AlarmClockInfo(timestamp, showPendingIntent);
                alarmManager.setAlarmClock(clockInfo, pendingIntent);

                JSObject ret = new JSObject();
                ret.put("success", true);
                ret.put("exact", true);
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

    @PluginMethod
    public void downloadFile(PluginCall call) {
        String fileName = call.getString("fileName");
        String content = call.getString("content");
        String mimeType = call.getString("mimeType", "text/plain");

        if (fileName == null || content == null) {
            call.reject("fileName and content are required");
            return;
        }

        try {
            File downloadsDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
            if (!downloadsDir.exists()) {
                downloadsDir.mkdirs();
            }

            File file = new File(downloadsDir, fileName);
            try (FileOutputStream fos = new FileOutputStream(file)) {
                fos.write(content.getBytes(StandardCharsets.UTF_8));
                fos.flush();
            }

            DownloadManager downloadManager = (DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE);
            if (downloadManager != null) {
                downloadManager.addCompletedDownload(
                        file.getName(),
                        "MedTracker Export",
                        true,
                        mimeType,
                        file.getAbsolutePath(),
                        file.length(),
                        true
                );
            }

            MediaScannerConnection.scanFile(
                    getContext(),
                    new String[]{file.getAbsolutePath()},
                    new String[]{mimeType},
                    null
            );

            JSObject ret = new JSObject();
            ret.put("success", true);
            ret.put("path", file.getAbsolutePath());
            call.resolve(ret);
        } catch (Exception e) {
            try {
                File fallbackDir = getContext().getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                if (fallbackDir != null) {
                    if (!fallbackDir.exists()) {
                        fallbackDir.mkdirs();
                    }
                    File file = new File(fallbackDir, fileName);
                    try (FileOutputStream fos = new FileOutputStream(file)) {
                        fos.write(content.getBytes(StandardCharsets.UTF_8));
                        fos.flush();
                    }
                    DownloadManager downloadManager = (DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE);
                    if (downloadManager != null) {
                        downloadManager.addCompletedDownload(
                                file.getName(),
                                "MedTracker Export",
                                true,
                                mimeType,
                                file.getAbsolutePath(),
                                file.length(),
                                true
                        );
                    }
                    JSObject ret = new JSObject();
                    ret.put("success", true);
                    ret.put("path", file.getAbsolutePath());
                    call.resolve(ret);
                    return;
                }
            } catch (Exception ex) {
                // Ignore fallback exception
            }
            call.reject("Failed to save file to Downloads: " + e.getMessage());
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
        if (stateReceiver != null) {
            try {
                getContext().unregisterReceiver(stateReceiver);
            } catch (Exception e) {
                e.printStackTrace();
            }
        }
        super.handleOnDestroy();
    }
}
