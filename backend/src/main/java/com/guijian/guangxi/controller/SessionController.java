package com.guijian.guangxi.controller;

import com.guijian.guangxi.session.SessionService;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 会话创建端点：响应字段严格按 api/openapi.yaml 的 SessionResponse。
 */
@RestController
@RequestMapping("/api/session")
public class SessionController {

    private final SessionService sessionService;

    public SessionController(SessionService sessionService) {
        this.sessionService = sessionService;
    }

    @PostMapping
    public SessionResponse create() {
        SessionService.SessionData data = sessionService.create();
        return new SessionResponse(data.sessionId(), data.token(), data.expiresAt().toString());
    }

    public record SessionResponse(String sessionId, String sessionToken, String expiresAt) {
    }
}
