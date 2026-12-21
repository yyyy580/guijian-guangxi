package com.guijian.guangxi.filter;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.Filter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletRequest;
import jakarta.servlet.ServletResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import java.io.IOException;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * 固定窗口限流 Filter：order=200，按 BE-05 的 IP / session-IP / token-content / token-AI 四维判定。
 * token 从 auth.token 读取，绝不读取 audit.sessionId。
 */
public class RateLimitFilter implements Filter {

    private final int windowSeconds;
    private final int perTokenContent;
    private final int perTokenAi;
    private final int perIp;
    private final int perIpSession;
    private final ObjectMapper objectMapper;
    private final ConcurrentHashMap<String, AtomicInteger> counters = new ConcurrentHashMap<>();

    private volatile long currentWindow = -1;

    public RateLimitFilter(int windowSeconds, int perTokenContent, int perTokenAi,
                           int perIp, int perIpSession, ObjectMapper objectMapper) {
        this.windowSeconds = windowSeconds;
        this.perTokenContent = perTokenContent;
        this.perTokenAi = perTokenAi;
        this.perIp = perIp;
        this.perIpSession = perIpSession;
        this.objectMapper = objectMapper;
    }

    @Override
    public void doFilter(ServletRequest request, ServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        HttpServletRequest httpRequest = (HttpServletRequest) request;
        HttpServletResponse httpResponse = (HttpServletResponse) response;

        long nowSeconds = System.currentTimeMillis() / 1000;
        long windowStart = (nowSeconds / windowSeconds) * windowSeconds;
        cleanupIfNeeded(windowStart);

        String ip = httpRequest.getRemoteAddr();
        String path = httpRequest.getRequestURI();
        String method = httpRequest.getMethod();
        String token = (String) httpRequest.getAttribute("auth.token");

        boolean exceeded = increment("ip:" + ip + ":" + windowStart) > perIp;

        if (!exceeded && "POST".equalsIgnoreCase(method) && "/api/session".equals(path)) {
            exceeded = increment("session-ip:" + ip + ":" + windowStart) > perIpSession;
        }

        if (!exceeded && token != null) {
            if (isAiEndpoint(path)) {
                exceeded = increment("token-ai:" + token + ":" + windowStart) > perTokenAi;
            } else if (isContentEndpoint(path)) {
                exceeded = increment("token-content:" + token + ":" + windowStart) > perTokenContent;
            }
        }

        if (exceeded) {
            reject(httpRequest, httpResponse, Math.max(1L, windowStart + windowSeconds - nowSeconds));
            return;
        }
        chain.doFilter(request, response);
    }

    private int increment(String key) {
        return counters.computeIfAbsent(key, ignored -> new AtomicInteger()).incrementAndGet();
    }

    private void cleanupIfNeeded(long windowStart) {
        if (currentWindow == windowStart) {
            return;
        }
        String suffix = ":" + windowStart;
        counters.keySet().removeIf(key -> !key.endsWith(suffix));
        currentWindow = windowStart;
    }

    private static boolean isAiEndpoint(String path) {
        return "/api/chat".equals(path)
                || "/api/narrate".equals(path)
                || "/api/plan".equals(path)
                || "/api/vision".equals(path)
                || "/api/tts".equals(path);
    }

    private static boolean isContentEndpoint(String path) {
        return "/api/cities".equals(path)
                || "/api/foods".equals(path)
                || path.startsWith("/api/attractions/")
                || path.startsWith("/api/geojson/");
    }

    private void reject(HttpServletRequest request, HttpServletResponse response, long retryAfter)
            throws IOException {
        request.setAttribute("audit.stage", "RATE_LIMIT");
        request.setAttribute("audit.result", "REJECTED");
        request.setAttribute("audit.status", 429);

        response.setStatus(429);
        response.setContentType("application/json;charset=UTF-8");
        response.setHeader("Retry-After", Long.toString(retryAfter));
        objectMapper.writeValue(response.getWriter(), Map.of(
                "code", "RATE_LIMITED",
                "message", "请求过于频繁，请稍后再试。",
                "requestId", requestId(request)
        ));
    }

    private static String requestId(HttpServletRequest request) {
        Object value = request.getAttribute("requestId");
        return value instanceof String text && !text.isBlank() ? text : UUID.randomUUID().toString();
    }
}
