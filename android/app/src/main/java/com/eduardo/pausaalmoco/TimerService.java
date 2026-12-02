package com.eduardo.pausaalmoco;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.util.Log;

import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Notificação fixa do timer (serviço em primeiro plano), visível também na TELA BLOQUEADA.
 * Em contagem: o próprio Android mostra o cronômetro regressivo ao vivo (setUsesChronometer),
 * sem precisar atualizar a cada segundo. Pausado: mostra o tempo restante.
 */
public class TimerService extends Service {
    private static final String TAG = "PausaTimer";
    private static final String CHANNEL = "almoco_timer";
    private static final int NOTIF_ID = 4243;
    static final String ACTION_RESET = "com.eduardo.pausaalmoco.RESET";
    static final String EXTRA_MODE = "mode"; // "running" | "paused"
    static final String EXTRA_END = "endTime";
    static final String EXTRA_REMAINING = "remainingMs";

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            stopSelf();
            return START_NOT_STICKY;
        }
        if (ACTION_RESET.equals(intent.getAction())) {
            // Botão "Resetar" da notificação: cancela o alarme e avisa o app web.
            AlarmManager am = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
            am.cancel(AlarmReceiver.pending(this));
            Pending.set(this, "reset");
            stopSelf();
            return START_NOT_STICKY;
        }

        boolean paused = "paused".equals(intent.getStringExtra(EXTRA_MODE));
        long end = intent.getLongExtra(EXTRA_END, 0);
        long remaining = intent.getLongExtra(EXTRA_REMAINING, 0);
        Notification n = build(paused, end, remaining);
        try {
            int type = Build.VERSION.SDK_INT >= 34 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE : 0;
            ServiceCompat.startForeground(this, NOTIF_ID, n, type);
        } catch (Exception e) {
            Log.e(TAG, "startForeground falhou", e);
            ((NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE)).notify(NOTIF_ID, n);
        }
        return START_NOT_STICKY;
    }

    private Notification build(boolean paused, long end, long remaining) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(
                    CHANNEL, "Timer do intervalo", NotificationManager.IMPORTANCE_LOW);
            ch.setSound(null, null);
            ch.enableVibration(false);
            ch.setShowBadge(false);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC); // aparece na tela bloqueada
            nm.createNotificationChannel(ch);
        }

        Intent open = new Intent(this, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent openPi = PendingIntent.getActivity(this, 5, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Intent reset = new Intent(this, TimerService.class).setAction(ACTION_RESET);
        PendingIntent resetPi = PendingIntent.getService(this, 6, reset,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        NotificationCompat.Builder b = new NotificationCompat.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_alarm)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
                .setContentIntent(openPi)
                .addAction(R.drawable.ic_stat_alarm, "↺ Resetar", resetPi);

        if (paused) {
            long s = (remaining + 999) / 1000;
            b.setContentTitle("⏸ Timer pausado")
                    .setContentText(String.format(Locale.getDefault(), "Restam %d:%02d", s / 60, s % 60))
                    .setShowWhen(false);
        } else {
            String hhmm = new SimpleDateFormat("HH:mm", Locale.getDefault()).format(new Date(end));
            b.setContentTitle("⏳ Intervalo em andamento")
                    .setContentText("Voltar às " + hhmm)
                    .setWhen(end)
                    .setShowWhen(true)
                    .setUsesChronometer(true)
                    .setChronometerCountDown(true); // cronômetro regressivo ao vivo, feito pelo sistema
        }
        return b.build();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
