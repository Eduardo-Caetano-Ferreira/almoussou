package com.eduardo.pausaalmoco;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import androidx.core.content.ContextCompat;

/** Recebe o disparo do AlarmManager e liga o serviço que toca o alarme. */
public class AlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        ContextCompat.startForegroundService(context, new Intent(context, AlarmService.class));
    }
}
