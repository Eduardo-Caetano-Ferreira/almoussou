package com.eduardo.pausaalmoco;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Ponte JS -> alarme/notificação nativos. Usado pelo app web via registerPlugin('NativeAlarm'). */
@CapacitorPlugin(name = "NativeAlarm")
public class AlarmPlugin extends Plugin {

    private AlarmManager am() {
        return (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
    }

    private void startTimerService(Intent i) {
        ContextCompat.startForegroundService(getContext(), i);
    }

    /** schedule({ endTime }): agenda o alarme exato e mostra a notificação com contagem ao vivo. */
    @PluginMethod
    public void schedule(PluginCall call) {
        Double end = call.getDouble("endTime");
        if (end == null) {
            call.reject("endTime ausente");
            return;
        }
        Context ctx = getContext();
        Intent open = new Intent(ctx, MainActivity.class);
        PendingIntent show = PendingIntent.getActivity(ctx, 2, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        // setAlarmClock: exato, atravessa Doze e não exige permissão especial.
        am().setAlarmClock(new AlarmManager.AlarmClockInfo(end.longValue(), show), AlarmReceiver.pending(ctx));

        Intent t = new Intent(ctx, TimerService.class)
                .putExtra(TimerService.EXTRA_MODE, "running")
                .putExtra(TimerService.EXTRA_END, end.longValue());
        startTimerService(t);
        call.resolve();
    }

    /** paused({ remainingMs }): sem alarme; notificação "pausado" fixa. */
    @PluginMethod
    public void paused(PluginCall call) {
        Double rem = call.getDouble("remainingMs");
        Context ctx = getContext();
        am().cancel(AlarmReceiver.pending(ctx));
        Intent t = new Intent(ctx, TimerService.class)
                .putExtra(TimerService.EXTRA_MODE, "paused")
                .putExtra(TimerService.EXTRA_REMAINING, rem == null ? 0L : rem.longValue());
        startTimerService(t);
        call.resolve();
    }

    /** Cancela tudo: alarme agendado, notificação do timer e som em andamento. */
    @PluginMethod
    public void cancel(PluginCall call) {
        Context ctx = getContext();
        am().cancel(AlarmReceiver.pending(ctx));
        ctx.stopService(new Intent(ctx, TimerService.class));
        ctx.stopService(new Intent(ctx, AlarmService.class));
        call.resolve();
    }

    /** Para o som/vibração se o alarme estiver tocando. */
    @PluginMethod
    public void stopRinging(PluginCall call) {
        Context ctx = getContext();
        ctx.stopService(new Intent(ctx, AlarmService.class));
        call.resolve();
    }

    /** Toca o alarme agora (usado se o app percebe o fim do tempo em primeiro plano). */
    @PluginMethod
    public void ring(PluginCall call) {
        Context ctx = getContext();
        ctx.stopService(new Intent(ctx, TimerService.class));
        ContextCompat.startForegroundService(ctx, new Intent(ctx, AlarmService.class));
        call.resolve();
    }

    /** Devolve (e limpa) a ação tomada nos botões da notificação: "stop" | "reset" | null. */
    @PluginMethod
    public void consumePending(PluginCall call) {
        JSObject r = new JSObject();
        String a = Pending.consume(getContext());
        r.put("action", a == null ? JSObject.NULL : a);
        call.resolve(r);
    }
}
