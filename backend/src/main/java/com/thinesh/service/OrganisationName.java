package com.thinesh.service;

import java.util.Locale;

/** Display and lookup forms for organisation names. Kept pure so both migrations and CRUD share it. */
public final class OrganisationName {

    private OrganisationName() {
    }

    /** Trimmed, with internal whitespace collapsed. Returns null for a blank value. */
    public static String display(String value) {
        if (value == null) {
            return null;
        }
        String collapsed = value.trim().replaceAll("\\s+", " ");
        return collapsed.isEmpty() ? null : collapsed;
    }

    /** The unique lookup key for a name. Returns null for a blank value. */
    public static String key(String value) {
        String display = display(value);
        return display == null ? null : display.toLowerCase(Locale.ROOT);
    }
}
