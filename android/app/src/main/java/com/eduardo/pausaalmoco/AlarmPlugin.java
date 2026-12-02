package com.eduardo.pausaalmoco;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Ponte JS -> AlarmManager. Usado pelo app web via registerPlugin('NativeAlarm'). */
@CapacitorPlugin(name = "NativeAlarm")
public class AlarmPlugin extends Plugin {

    private PendingIntent alarmIntent(Context ctx) {
        Intent i = new Intent(ctx, AlarmReceiver.class);
        return PendingIntent.getBroadcast(ctx, 1, i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** schedule({ endTime }) — endTime em ms (epoch). */
    @PluginMethod
    public void schedule(PluginCall call) {
        Double end = call.getDouble("endTime");
        if (end == null) {
            call.reject("endTime ausente");
            return;
        }
        Context ctx = getContext();
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        // Toque no ícone de "alarme" da barra abre o app.
        Intent open = new Intent(ctx, MainActivity.class);
        PendingIntent show = PendingIntent.getActivity(ctx, 2, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        // setAlarmClock: exato, atravessa Doze e não exige permissão especial.
        am.setAlarmClock(new AlarmManager.AlarmClockInfo(end.longValue(), show), alarmIntent(ctx));
        call.resolve();
    }

    /** Cancela o alarme agendado (pausar/resetar). */
    @PluginMethod
    public void cancel(PluginCall call) {
        Context ctx = getContext();
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        am.cancel(alarmIntent(ctx));
        call.resolve();
    }

    /** Para o som/vibração se o alarme estiver tocando. */
    @PluginMethod
    public void stopRinging(PluginCall call) {
        Context ctx = getContext();
        ctx.stopService(new Intent(ctx, AlarmService.class));
        call.resolve();
    }
}
