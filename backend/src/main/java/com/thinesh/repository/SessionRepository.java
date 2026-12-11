package com.thinesh.repository;

import com.thinesh.domain.Session;
import java.time.Instant;
import java.util.Optional;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface SessionRepository extends MongoRepository<Session, String> {

    Optional<Session> findByTokenHash(String tokenHash);

    long deleteByTokenHash(String tokenHash);

    long deleteByExpiresAtBefore(Instant now);

    long deleteByTokenHashNot(String tokenHash);
}
