package com.eduardo.pausaalmoco;

import android.content.Context;
import android.content.SharedPreferences;

/**
 * Ações tomadas nos botões das notificações (Parar alarme / Resetar) enquanto o app estava
 * fechado. O app web lê isso ao voltar ao primeiro plano e ajusta a tela.
 */
final class Pending {
    private static final String PREFS = "pausa";
    private static final String KEY = "pending_action";

    private Pending() {}

    static void set(Context ctx, String action) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, action).apply();
    }

    /** Devolve e limpa a ação pendente (ou null). */
    static String consume(Context ctx) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String a = p.getString(KEY, null);
        if (a != null) p.edit().remove(KEY).apply();
        return a;
    }
}
