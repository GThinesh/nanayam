package com.thinesh.security;

import com.thinesh.config.AppProperties;
import com.thinesh.domain.Session;
import com.thinesh.repository.SessionRepository;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class SessionService {

    private static final Logger log = LoggerFactory.getLogger(SessionService.class);
    private static final int TOKEN_BYTES = 32;

    private final SessionRepository repository;
    private final AppProperties properties;
    private final Clock clock;
    private final SecureRandom random = new SecureRandom();

    public SessionService(SessionRepository repository, AppProperties properties, Clock clock) {
        this.repository = repository;
        this.properties = properties;
        this.clock = clock;
    }

    public record CreatedSession(String token, Instant expiresAt) {
    }

    public CreatedSession create() {
        byte[] bytes = new byte[TOKEN_BYTES];
        random.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        Instant now = Instant.now(clock);
        Instant expiresAt = now.plus(Duration.ofDays(properties.auth().sessionDays()));
        repository.save(new Session(UUID.randomUUID().toString(), hash(token), now, expiresAt));
        return new CreatedSession(token, expiresAt);
    }

    public Optional<Session> validate(String token) {
        if (token == null || token.isBlank()) {
            return Optional.empty();
        }
        Optional<Session> session = repository.findByTokenHash(hash(token));
        if (session.isEmpty()) {
            return Optional.empty();
        }
        if (!session.get().getExpiresAt().isAfter(Instant.now(clock))) {
            repository.deleteById(session.get().getId());
            return Optional.empty();
        }
        return session;
    }

    /** Sliding expiry, written at most about once per day of use. */
    public void touch(Session session) {
        Instant now = Instant.now(clock);
        Instant target = now.plus(Duration.ofDays(properties.auth().sessionDays()));
        Instant refreshThreshold = target.minus(Duration.ofDays(1));
        if (session.getExpiresAt().isBefore(refreshThreshold)) {
            session.setExpiresAt(target);
            repository.save(session);
        }
    }

    public void delete(String token) {
        if (token != null && !token.isBlank()) {
            repository.deleteByTokenHash(hash(token));
        }
    }

    public void deleteOthers(String keepToken) {
        if (keepToken == null || keepToken.isBlank()) {
            return;
        }
        repository.deleteByTokenHashNot(hash(keepToken));
    }

    public void purgeExpired() {
        long removed = repository.deleteByExpiresAtBefore(Instant.now(clock));
        if (removed > 0) {
            log.debug("Purged {} expired sessions", removed);
        }
    }

    static String hash(String token) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hashed = digest.digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hashed);
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 is unavailable", exception);
        }
    }
}
