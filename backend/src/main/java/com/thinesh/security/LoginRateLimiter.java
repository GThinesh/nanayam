package com.thinesh.security;

import com.thinesh.config.AppProperties;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

/** In-memory login failure limiter, keyed by client address. */
@Component
public class LoginRateLimiter {

    private final int maxAttempts;
    private final Duration window;
    private final Clock clock;
    private final Map<String, Deque<Instant>> failures = new ConcurrentHashMap<>();

    public LoginRateLimiter(AppProperties properties, Clock clock) {
        this.maxAttempts = properties.auth().loginMaxAttempts();
        this.window = Duration.ofMinutes(properties.auth().loginWindowMinutes());
        this.clock = clock;
    }

    public boolean isAllowed(String key) {
        Deque<Instant> attempts = failures.get(key);
        if (attempts == null) {
            return true;
        }
        Instant cutoff = Instant.now(clock).minus(window);
        synchronized (attempts) {
            prune(attempts, cutoff);
            return attempts.size() < maxAttempts;
        }
    }

    public void recordFailure(String key) {
        Deque<Instant> attempts = failures.computeIfAbsent(key, ignored -> new ArrayDeque<>());
        Instant now = Instant.now(clock);
        synchronized (attempts) {
            prune(attempts, now.minus(window));
            attempts.addLast(now);
        }
    }

    public void reset(String key) {
        failures.remove(key);
    }

    private static void prune(Deque<Instant> attempts, Instant cutoff) {
        while (!attempts.isEmpty() && attempts.peekFirst().isBefore(cutoff)) {
            attempts.pollFirst();
        }
    }
}
