package com.thinesh.domain;

import java.util.List;
import java.util.Locale;

/**
 * Currency codes are uppercase ISO 4217 three-letter strings. The supported
 * set is stored in app settings; these are the seed defaults and the USD base.
 */
public final class CurrencyCode {

    public static final String USD = "USD";
    public static final String SEK = "SEK";
    public static final String LKR = "LKR";
    public static final List<String> DEFAULTS = List.of(SEK, LKR, USD);

    private CurrencyCode() {
    }

    public static String normalize(String value) {
        return value == null ? "" : value.trim().toUpperCase(Locale.ROOT);
    }

    public static boolean isValid(String code) {
        return code != null && code.matches("^[A-Z]{3}$");
    }
}
