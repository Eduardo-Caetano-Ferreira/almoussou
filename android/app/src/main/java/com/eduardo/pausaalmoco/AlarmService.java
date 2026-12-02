package com.eduardo.pausaalmoco;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.Log;

import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;

/**
 * Alarme de verdade: toca um som EMBUTIDO (res/raw/alarm.wav) em loop pelo stream de ALARME
 * (soa mesmo no silencioso/vibrar e com a tela bloqueada), no volume máximo, com vibração e
 * notificação em tela cheia. Só para quando o usuário toca em "Parar alarme".
 */
public class AlarmService extends Service {
    private static final String TAG = "PausaAlarm";
    private static final String CHANNEL = "almoco_alarme_v2";
    private static final int NOTIF_ID = 4242;
    private static final String ACTION_STOP = "com.eduardo.pausaalmoco.STOP";

    private MediaPlayer player;
    private Vibrator vibrator;
    private PowerManager.WakeLock wakeLock;
    private AudioManager audio;
    private AudioFocusRequest focus;

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            Pending.set(this, "stop"); // avisa o app web (tela vermelha -> inicial)
            stopSelf();
            return START_NOT_STICKY;
        }
        if (player != null) return START_NOT_STICKY; // já tocando (disparo duplicado)

        showNotification();
        acquireWakeLock();
        startSound();
        startVibration();
        return START_NOT_STICKY;
    }

    private void showNotification() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(
                    CHANNEL, "Alarme do intervalo", NotificationManager.IMPORTANCE_HIGH);
            ch.setSound(null, null); // o som é tocado pelo MediaPlayer, em loop
            ch.enableVibration(false);
            ch.setBypassDnd(true);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        }

        Intent open = new Intent(this, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent openPi = PendingIntent.getActivity(this, 3, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Intent stop = new Intent(this, AlarmService.class).setAction(ACTION_STOP);
        PendingIntent stopPi = PendingIntent.getService(this, 4, stop,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Notification n = new NotificationCompat.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_alarm)
                .setContentTitle("⏰ Hora de voltar!")
                .setContentText("Seu intervalo acabou. Registre o ponto.")
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setContentIntent(openPi)
                .setFullScreenIntent(openPi, true) // acende a tela / aparece sobre o bloqueio
                .addAction(R.drawable.ic_stat_alarm, "✅ Parar alarme", stopPi)
                .build();

        try {
            int type = Build.VERSION.SDK_INT >= 29 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK : 0;
            ServiceCompat.startForeground(this, NOTIF_ID, n, type);
        } catch (Exception e) {
            // Mesmo que o sistema recuse o modo foreground, ainda tentamos tocar.
            Log.e(TAG, "startForeground falhou", e);
            nm.notify(NOTIF_ID, n);
        }
    }

    private void acquireWakeLock() {
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "pausaalmoco:alarm");
        wakeLock.acquire(60 * 60 * 1000L); // segurança: libera em 1h no máximo
    }

    private void startSound() {
        audio = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .setFlags(AudioAttributes.FLAG_AUDIBILITY_ENFORCED)
                .build();
        try {
            // Alarme sempre no volume máximo (como o app de relógio).
            audio.setStreamVolume(AudioManager.STREAM_ALARM,
                    audio.getStreamMaxVolume(AudioManager.STREAM_ALARM), 0);
        } catch (Exception e) {
            Log.w(TAG, "não foi possível ajustar o volume do alarme", e);
        }
        if (Build.VERSION.SDK_INT >= 26) {
            focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_EXCLUSIVE)
                    .setAudioAttributes(attrs).build();
            audio.requestAudioFocus(focus);
        }
        try {
            player = new MediaPlayer();
            player.setAudioAttributes(attrs);
            AssetFileDescriptor afd = getResources().openRawResourceFd(R.raw.alarm);
            player.setDataSource(afd.getFileDescriptor(), afd.getStartOffset(), afd.getLength());
            afd.close();
            player.setLooping(true);
            player.setVolume(1f, 1f);
            player.setOnErrorListener((mp, what, extra) -> {
                Log.e(TAG, "MediaPlayer erro " + what + "/" + extra);
                return false;
            });
            player.prepare();
            player.start();
        } catch (Exception e) {
            Log.e(TAG, "falha ao tocar o alarme", e);
        }
    }

    @SuppressWarnings("deprecation")
    private void startVibration() {
        vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        if (vibrator == null) return;
        long[] pattern = {0, 600, 400, 600, 400, 600, 1200};
        if (Build.VERSION.SDK_INT >= 26) {
            vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0)); // 0 = repete
        } else {
            vibrator.vibrate(pattern, 0);
        }
    }

    @Override
    public void onDestroy() {
        if (player != null) {
            try { player.stop(); } catch (Exception ignored) { }
            player.release();
            player = null;
        }
        if (vibrator != null) vibrator.cancel();
        if (audio != null && focus != null && Build.VERSION.SDK_INT >= 26) audio.abandonAudioFocusRequest(focus);
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
