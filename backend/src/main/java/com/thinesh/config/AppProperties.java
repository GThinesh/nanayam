package com.thinesh.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app")
public record AppProperties(Auth auth, Frankfurter frankfurter, Scheduling scheduling) {

    public AppProperties {
        if (auth == null) {
            auth = new Auth(false, 30, 5, 15);
        }
        if (frankfurter == null) {
            frankfurter = new Frankfurter("https://api.frankfurter.dev");
        }
        if (scheduling == null) {
            scheduling = new Scheduling("Europe/Stockholm");
        }
    }

    public record Auth(boolean cookieSecure, int sessionDays, int loginMaxAttempts, int loginWindowMinutes) {
        public Auth {
            if (sessionDays <= 0) {
                sessionDays = 30;
            }
            if (loginMaxAttempts <= 0) {
                loginMaxAttempts = 5;
            }
            if (loginWindowMinutes <= 0) {
                loginWindowMinutes = 15;
            }
        }
    }

    public record Frankfurter(String baseUrl) {
        public Frankfurter {
            if (baseUrl == null || baseUrl.isBlank()) {
                baseUrl = "https://api.frankfurter.dev";
            }
        }
    }

    public record Scheduling(String zone) {
        public Scheduling {
            if (zone == null || zone.isBlank()) {
                zone = "Europe/Stockholm";
            }
        }
    }
}
