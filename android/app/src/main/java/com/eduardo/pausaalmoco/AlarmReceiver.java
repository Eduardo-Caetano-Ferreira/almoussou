package com.eduardo.pausaalmoco;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import androidx.core.content.ContextCompat;

/** Recebe o disparo do AlarmManager: troca a notificação do timer pelo alarme tocando. */
public class AlarmReceiver extends BroadcastReceiver {

    /** PendingIntent único usado para agendar e cancelar o alarme. */
    static PendingIntent pending(Context ctx) {
        return PendingIntent.getBroadcast(ctx, 1, new Intent(ctx, AlarmReceiver.class),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        context.stopService(new Intent(context, TimerService.class));
        ContextCompat.startForegroundService(context, new Intent(context, AlarmService.class));
    }
}
