package com.ashrafnaeem1.medtracker;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

public class AlarmActivity extends Activity {

    private String medicineName;
    private String formula;
    private String time;
    private String slotKey;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        unlockAndTurnScreenOn();

        Intent intent = getIntent();
        if (intent != null) {
            medicineName = intent.getStringExtra("medicineName");
            formula = intent.getStringExtra("formula");
            time = intent.getStringExtra("time");
            slotKey = intent.getStringExtra("slotKey");
        }

        if (medicineName == null) medicineName = "Medicine";
        if (formula == null) formula = "";
        if (time == null) time = "";

        setContentView(buildLayout());
    }

    private void unlockAndTurnScreenOn() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
            KeyguardManager keyguardManager = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
            if (keyguardManager != null) {
                keyguardManager.requestDismissKeyguard(this, null);
            }
        } else {
            getWindow().addFlags(
                    WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED |
                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON |
                    WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON |
                    WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD
            );
        }
    }

    private View buildLayout() {
        LinearLayout mainLayout = new LinearLayout(this);
        mainLayout.setOrientation(LinearLayout.VERTICAL);
        mainLayout.setGravity(Gravity.CENTER_HORIZONTAL);

        // Fullscreen Translucent Gradient Background
        GradientDrawable mainBg = new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM,
                new int[] {
                    Color.parseColor("#CC0F172A"),
                    Color.parseColor("#E6020617"),
                    Color.parseColor("#F20F172A")
                }
        );
        mainLayout.setBackground(mainBg);
        mainLayout.setPadding(48, 64, 48, 64);

        // 1. TOP HEADER: "MedTracker" Badge
        TextView appTitle = new TextView(this);
        appTitle.setText("MedTracker");
        appTitle.setTextSize(18);
        appTitle.setTextColor(Color.parseColor("#E2E8F0"));
        appTitle.setTypeface(Typeface.DEFAULT_BOLD);
        appTitle.setGravity(Gravity.CENTER);

        GradientDrawable titleBg = new GradientDrawable();
        titleBg.setColor(Color.parseColor("#26FFFFFF"));
        titleBg.setCornerRadius(99);
        titleBg.setStroke(2, Color.parseColor("#33FFFFFF"));
        appTitle.setBackground(titleBg);
        appTitle.setPadding(36, 12, 36, 12);

        LinearLayout.LayoutParams titleParams = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        mainLayout.addView(appTitle, titleParams);

        // SPACER 1: Pushes Time & Medicine Name to vertical center
        View spacerTop = new View(this);
        LinearLayout.LayoutParams spacerTopParams = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1.0f);
        mainLayout.addView(spacerTop, spacerTopParams);

        // 2. MIDDLE SECTION: Time + Medicine Name (Centered Vertically)
        LinearLayout infoContainer = new LinearLayout(this);
        infoContainer.setOrientation(LinearLayout.VERTICAL);
        infoContainer.setGravity(Gravity.CENTER);

        // Time (Big)
        TextView timeView = new TextView(this);
        timeView.setText(time.isEmpty() ? "Dose Due" : time);
        timeView.setTextSize(52);
        timeView.setTextColor(Color.WHITE);
        timeView.setTypeface(Typeface.DEFAULT_BOLD);
        timeView.setGravity(Gravity.CENTER);

        LinearLayout.LayoutParams timeParams = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        timeParams.bottomMargin = 20;
        infoContainer.addView(timeView, timeParams);

        // Medicine Name (Big)
        TextView nameView = new TextView(this);
        nameView.setText(medicineName);
        nameView.setTextSize(32);
        nameView.setTextColor(Color.WHITE);
        nameView.setTypeface(Typeface.DEFAULT_BOLD);
        nameView.setGravity(Gravity.CENTER);

        LinearLayout.LayoutParams nameParams = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        nameParams.bottomMargin = 8;
        infoContainer.addView(nameView, nameParams);

        // Formula
        if (!formula.isEmpty()) {
            TextView formulaView = new TextView(this);
            formulaView.setText(formula);
            formulaView.setTextSize(18);
            formulaView.setTextColor(Color.parseColor("#CBD5E1"));
            formulaView.setGravity(Gravity.CENTER);

            LinearLayout.LayoutParams formulaParams = new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            infoContainer.addView(formulaView, formulaParams);
        }

        LinearLayout.LayoutParams infoParams = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        mainLayout.addView(infoContainer, infoParams);

        // SPACER 2: Equal weight space above buttons
        View spacerMid = new View(this);
        LinearLayout.LayoutParams spacerMidParams = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1.0f);
        mainLayout.addView(spacerMid, spacerMidParams);

        // 3. ACTION BUTTONS SECTION: Centered between infoContainer and bottom edge
        LinearLayout buttonLayout = new LinearLayout(this);
        buttonLayout.setOrientation(LinearLayout.VERTICAL);
        buttonLayout.setGravity(Gravity.CENTER);

        // OPEN BUTTON
        Button btnOpen = createGlassButton("OPEN", "#E616A34A", "#8086EFAC", "#FFFFFF");
        btnOpen.setOnClickListener(v -> performAction(AlarmService.ACTION_OPEN));
        buttonLayout.addView(btnOpen);

        // SNOOZE BUTTON
        Button btnSnooze = createGlassButton("SNOOZE (10m)", "#E6D97706", "#80FDE68A", "#FFFFFF");
        btnSnooze.setOnClickListener(v -> performAction(AlarmService.ACTION_SNOOZE));
        buttonLayout.addView(btnSnooze);

        LinearLayout.LayoutParams btnContainerParams = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        mainLayout.addView(buttonLayout, btnContainerParams);

        // SPACER 3: Equal weight space below buttons to bottom edge
        View spacerBottom = new View(this);
        LinearLayout.LayoutParams spacerBottomParams = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1.0f);
        mainLayout.addView(spacerBottom, spacerBottomParams);

        return mainLayout;
    }

    private Button createGlassButton(String text, String bgColorHex, String borderColorHex, String textColorHex) {
        Button btn = new Button(this);
        btn.setText(text);
        btn.setTextSize(17);
        btn.setTextColor(Color.parseColor(textColorHex));
        btn.setTypeface(Typeface.DEFAULT_BOLD);

        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor(bgColorHex));
        bg.setCornerRadius(32);
        bg.setStroke(2, Color.parseColor(borderColorHex));
        btn.setBackground(bg);

        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 140);
        params.bottomMargin = 20;
        btn.setLayoutParams(params);

        return btn;
    }

    private void performAction(String action) {
        Intent immediateBroadcast = new Intent("com.ashrafnaeem1.medtracker.ALARM_ACTION");
        immediateBroadcast.putExtra("action", action);
        immediateBroadcast.putExtra("slotKey", slotKey);
        immediateBroadcast.putExtra("medicineName", medicineName);
        sendBroadcast(immediateBroadcast);

        Intent serviceIntent = new Intent(this, AlarmService.class);
        serviceIntent.setAction(action);
        serviceIntent.putExtra("slotKey", slotKey);
        serviceIntent.putExtra("medicineName", medicineName);
        startService(serviceIntent);

        if (AlarmService.ACTION_OPEN.equals(action) || AlarmService.ACTION_TAKEN.equals(action)) {
            Intent mainIntent = new Intent(this, MainActivity.class);
            mainIntent.putExtra("slotKey", slotKey);
            mainIntent.putExtra("action", "OPEN");
            mainIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            startActivity(mainIntent);
        }

        finish();
        overridePendingTransition(0, 0);
    }

    @Override
    protected void onDestroy() {
        if (isFinishing()) {
            Intent stopIntent = new Intent(this, AlarmService.class);
            stopIntent.setAction(AlarmService.ACTION_STOP_ALARM);
            startService(stopIntent);
        }
        super.onDestroy();
    }
}
