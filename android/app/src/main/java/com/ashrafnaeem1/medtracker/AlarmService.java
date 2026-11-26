package com.ashrafnaeem1.medtracker;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.os.VibrationEffect;
import android.os.Vibrator;
import androidx.core.app.NotificationCompat;

public class AlarmService extends Service {

    public static final String CHANNEL_ID = "medtracker_alarm_channel_v4";
    public static final String ACTION_START_ALARM = "com.ashrafnaeem1.medtracker.START_ALARM";
    public static final String ACTION_STOP_ALARM = "com.ashrafnaeem1.medtracker.STOP_ALARM";
    public static final String ACTION_OPEN = "com.ashrafnaeem1.medtracker.ACTION_OPEN";
    public static final String ACTION_TAKEN = "com.ashrafnaeem1.medtracker.ACTION_TAKEN";
    public static final String ACTION_MISSED = "com.ashrafnaeem1.medtracker.ACTION_MISSED";
    public static final String ACTION_SNOOZE = "com.ashrafnaeem1.medtracker.ACTION_SNOOZE";

    public static boolean isAlarmRinging = false;
    public static String currentSlotKey = null;
    public static String currentMedicineName = null;
    public static String currentTime = null;
    public static String currentFormula = null;

    private MediaPlayer mediaPlayer;
    private Vibrator vibrator;

    private void broadcastState(boolean ringing, String slotKey, String medicineName, String time, String formula) {
        isAlarmRinging = ringing;
        currentSlotKey = ringing ? slotKey : null;
        currentMedicineName = ringing ? medicineName : null;
        currentTime = ringing ? time : null;
        currentFormula = ringing ? formula : null;

        Intent stateBroadcast = new Intent("com.ashrafnaeem1.medtracker.ALARM_STATE");
        stateBroadcast.putExtra("ringing", ringing);
        stateBroadcast.putExtra("slotKey", slotKey);
        stateBroadcast.putExtra("medicineName", medicineName);
        stateBroadcast.putExtra("time", time);
        stateBroadcast.putExtra("formula", formula);
        sendBroadcast(stateBroadcast);
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            stopSelf();
            return START_NOT_STICKY;
        }

        String action = intent.getAction();

        if (ACTION_STOP_ALARM.equals(action)) {
            stopRinging();
            stopForeground(true);
            stopSelf();
            return START_NOT_STICKY;
        }

        if (ACTION_OPEN.equals(action) || ACTION_TAKEN.equals(action) || ACTION_MISSED.equals(action) || ACTION_SNOOZE.equals(action)) {
            String slotKey = intent.getStringExtra("slotKey");
            String medicineName = intent.getStringExtra("medicineName");

            Intent broadcast = new Intent("com.ashrafnaeem1.medtracker.ALARM_ACTION");
            broadcast.putExtra("action", action);
            broadcast.putExtra("slotKey", slotKey);
            broadcast.putExtra("medicineName", medicineName);
            sendBroadcast(broadcast);

            if (ACTION_OPEN.equals(action) || ACTION_TAKEN.equals(action)) {
                Intent mainIntent = new Intent(this, MainActivity.class);
                mainIntent.putExtra("slotKey", slotKey);
                mainIntent.putExtra("action", "OPEN");
                mainIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                startActivity(mainIntent);
            }

            stopRinging();
            stopForeground(true);
            stopSelf();
            return START_NOT_STICKY;
        }

        if (ACTION_START_ALARM.equals(action)) {
            String medicineName = intent.getStringExtra("medicineName");
            if (medicineName == null) medicineName = "Medicine";
            String formula = intent.getStringExtra("formula");
            if (formula == null) formula = "";
            String time = intent.getStringExtra("time");
            if (time == null) time = "";
            String slotKey = intent.getStringExtra("slotKey");

            broadcastState(true, slotKey, medicineName, time, formula);
            startRinging();
            startForegroundNotification(medicineName, formula, time, slotKey);
        }

        return START_STICKY;
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "Dose Alarms",
                    NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("Ringing alarm notifications for scheduled medicine doses");
            channel.enableVibration(true);
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);

            Uri soundUri = Uri.parse("android.resource://" + getPackageName() + "/" + R.raw.dose_alarm);
            AudioAttributes audioAttributes = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
            channel.setSound(soundUri, audioAttributes);

            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }

    @android.annotation.SuppressLint("NotificationTrampoline")
    private void startForegroundNotification(String medicineName, String formula, String time, String slotKey) {
        Intent fullScreenIntent = new Intent(this, AlarmActivity.class);
        fullScreenIntent.putExtra("medicineName", medicineName);
        fullScreenIntent.putExtra("formula", formula);
        fullScreenIntent.putExtra("time", time);
        fullScreenIntent.putExtra("slotKey", slotKey);
        fullScreenIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);

        PendingIntent fullScreenPendingIntent = PendingIntent.getActivity(
                this,
                0,
                fullScreenIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0)
        );

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setAction(ACTION_OPEN);
        openIntent.putExtra("slotKey", slotKey);
        openIntent.putExtra("action", "OPEN");
        openIntent.putExtra("medicineName", medicineName);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent openPendingIntent = PendingIntent.getActivity(
                this, 1, openIntent, PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0)
        );

        Intent snoozeIntent = new Intent(this, AlarmService.class);
        snoozeIntent.setAction(ACTION_SNOOZE);
        snoozeIntent.putExtra("slotKey", slotKey);
        snoozeIntent.putExtra("medicineName", medicineName);
        PendingIntent snoozePendingIntent = PendingIntent.getService(
                this, 2, snoozeIntent, PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0)
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle("DOSE ALARM: " + medicineName)
                .setContentText(formula.isEmpty() ? "Time for your dose (" + time + ")" : formula + " · Due at " + time)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setFullScreenIntent(fullScreenPendingIntent, true)
                .setContentIntent(fullScreenPendingIntent)
                .setOngoing(true)
                .setAutoCancel(false)
                .addAction(0, "OPEN", openPendingIntent)
                .addAction(0, "SNOOZE", snoozePendingIntent);

        startForeground(1001, builder.build());
    }

    private void startRinging() {
        try {
            Uri doseAlarmUri = Uri.parse("android.resource://" + getPackageName() + "/" + R.raw.dose_alarm);
            mediaPlayer = new MediaPlayer();
            mediaPlayer.setDataSource(this, doseAlarmUri);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                mediaPlayer.setAudioAttributes(
                        new AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_ALARM)
                                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                                .build()
                );
            }
            mediaPlayer.setLooping(true);
            mediaPlayer.prepare();
            mediaPlayer.start();
        } catch (Exception e) {
            try {
                Uri defaultAlarmUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
                if (defaultAlarmUri == null) {
                    defaultAlarmUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
                }
                mediaPlayer = new MediaPlayer();
                mediaPlayer.setDataSource(this, defaultAlarmUri);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    mediaPlayer.setAudioAttributes(
                            new AudioAttributes.Builder()
                                    .setUsage(AudioAttributes.USAGE_ALARM)
                                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                                    .build()
                    );
                }
                mediaPlayer.setLooping(true);
                mediaPlayer.prepare();
                mediaPlayer.start();
            } catch (Exception ex) {
                ex.printStackTrace();
            }
        }

        try {
            vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            if (vibrator != null) {
                long[] pattern = {0, 600, 600};
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0));
                } else {
                    vibrator.vibrate(pattern, 0);
                }
            }
        } catch (Exception e) {
            e.printStackTrace();
        }
    }

    private void stopRinging() {
        broadcastState(false, null, null, null, null);
        if (mediaPlayer != null) {
            try {
                if (mediaPlayer.isPlaying()) {
                    mediaPlayer.stop();
                }
                mediaPlayer.release();
            } catch (Exception e) {
                e.printStackTrace();
            }
            mediaPlayer = null;
        }

        if (vibrator != null) {
            try {
                vibrator.cancel();
            } catch (Exception e) {
                e.printStackTrace();
            }
            vibrator = null;
        }

        NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) {
            manager.cancel(1001);
        }
    }

    @Override
    public void onDestroy() {
        stopRinging();
        super.onDestroy();
    }
}
