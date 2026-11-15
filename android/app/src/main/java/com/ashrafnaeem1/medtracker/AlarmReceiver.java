package com.ashrafnaeem1.medtracker;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

public class AlarmReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;

        String medicineName = intent.getStringExtra("medicineName");
        String formula = intent.getStringExtra("formula");
        String time = intent.getStringExtra("time");
        String slotKey = intent.getStringExtra("slotKey");

        Intent serviceIntent = new Intent(context, AlarmService.class);
        serviceIntent.setAction(AlarmService.ACTION_START_ALARM);
        serviceIntent.putExtra("medicineName", medicineName);
        serviceIntent.putExtra("formula", formula);
        serviceIntent.putExtra("time", time);
        serviceIntent.putExtra("slotKey", slotKey);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.startForegroundService(serviceIntent);
        } else {
            context.startService(serviceIntent);
        }
    }
}
