package com.guijian.guangxi.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.guijian.guangxi.service.HealthService;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 健康检查（BE-13）：依赖状态由 {@link HealthService} 做纯配置检查，不发起外部调用；始终 HTTP 200。
 */
@RestController
@RequestMapping("/api/health")
public class HealthController {

    private final HealthService healthService;

    public HealthController(HealthService healthService) {
        this.healthService = healthService;
    }

    @GetMapping
    public HealthResponse get() {
        boolean llmUp = healthService.isLlmUp();
        boolean ttsUp = healthService.isTtsUp();
        boolean contentUp = healthService.isContentUp();
        String status = (llmUp && ttsUp && contentUp) ? "UP" : "DEGRADED";
        Map<String, String> deps = new LinkedHashMap<>();
        deps.put("llm", llmUp ? "UP" : "DOWN");
        deps.put("tts", ttsUp ? "UP" : "DOWN");
        deps.put("content", contentUp ? "UP" : "DOWN");
        return new HealthResponse(status, deps, Instant.now().toString());
    }

    public record HealthResponse(String status, Map<String, String> dependencies, String time) {
    }
}
