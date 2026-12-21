package com.guijian.guangxi.session;

import org.springframework.stereotype.Service;

import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 3b-1 最小会话服务：内存 Map，key=token，TTL=30 分钟。
 */
@Service
public class SessionService {

    private final ConcurrentHashMap<String, SessionData> sessions = new ConcurrentHashMap<>();
    private final SecureRandom secureRandom = new SecureRandom();

    public SessionData create() {
        String sessionId = UUID.randomUUID().toString();
        byte[] bytes = new byte[32];
        secureRandom.nextBytes(bytes);
        // 32 bytes → base64url without padding → 43 chars
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        Instant expiresAt = Instant.now().plus(30, ChronoUnit.MINUTES);
        SessionData data = new SessionData(sessionId, token, expiresAt);
        sessions.put(token, data);
        return data;
    }

    public Optional<SessionData> getByToken(String token) {
        if (token == null || token.isBlank()) {
            return Optional.empty();
        }
        SessionData data = sessions.get(token);
        if (data == null) {
            return Optional.empty();
        }
        if (data.expiresAt().isBefore(Instant.now())) {
            sessions.remove(token);
            return Optional.empty();
        }
        return Optional.of(data);
    }

    public record SessionData(String sessionId, String token, Instant expiresAt) {
    }
}
