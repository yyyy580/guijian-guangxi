package com.guijian.guangxi.filter;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.guijian.guangxi.session.SessionService;
import jakarta.servlet.Filter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletRequest;
import jakarta.servlet.ServletResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * 鉴权 Filter：order=100，白名单仅 /api/session 与 /api/health。
 *
 * <p>两条鉴权通道：
 * <ul>
 *   <li>演示 Token 通道（阶段 9）：请求头 {@code X-Demo-Token} 与 {@code app.demo.token}（${DEMO_TOKEN}）常量时间比对，
 *       命中则放行并写入独立限流桶 {@code auth.token=demo}；未配置 DEMO_TOKEN 或值不匹配一律 401，不静默放行。</li>
 *   <li>会话通道（既有）：{@code X-Session-Token} 匹配 43 位格式并经 SessionService 校验。</li>
 * </ul>
 * token 只写入 auth.token 供限流使用，审计 sessionId 保持 null。</p>
 */
public class AuthFilter implements Filter {

    /** 演示 Token 通道写入 auth.token 的固定限流桶名（与 43 位会话 token 不冲突，不落日志）。 */
    public static final String DEMO_TOKEN_BUCKET = "demo";

    private final Pattern tokenPattern;
    private final Set<String> whitelist;
    private final String wwwAuthenticate;
    private final ObjectMapper objectMapper;
    private final SessionService sessionService;
    private final String demoToken;

    public AuthFilter(Pattern tokenPattern, Set<String> whitelist,
                      String wwwAuthenticate, ObjectMapper objectMapper,
                      SessionService sessionService, String demoToken) {
        this.tokenPattern = tokenPattern;
        this.whitelist = whitelist;
        this.wwwAuthenticate = wwwAuthenticate;
        this.objectMapper = objectMapper;
        this.sessionService = sessionService;
        this.demoToken = demoToken == null ? "" : demoToken.trim();
    }

    @Override
    public void doFilter(ServletRequest request, ServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        HttpServletRequest httpRequest = (HttpServletRequest) request;
        HttpServletResponse httpResponse = (HttpServletResponse) response;

        String path = httpRequest.getRequestURI();
        if (whitelist.contains(path)) {
            chain.doFilter(request, response);
            return;
        }

        String demoHeader = httpRequest.getHeader("X-Demo-Token");
        if (demoHeader != null) {
            if (!demoToken.isEmpty() && constantTimeEquals(demoHeader, demoToken)) {
                httpRequest.setAttribute("auth.token", DEMO_TOKEN_BUCKET);
                httpRequest.setAttribute("audit.sessionId", null);
                chain.doFilter(request, response);
                return;
            }
            reject(httpRequest, httpResponse, "AUTH_REQUIRED", "演示 Token 无效或未启用。");
            return;
        }

        String token = httpRequest.getHeader("X-Session-Token");
        if (token == null || token.isBlank() || !tokenPattern.matcher(token).matches()) {
            reject(httpRequest, httpResponse, "AUTH_REQUIRED", "缺少会话凭证。");
            return;
        }

        var session = sessionService.getByToken(token);
        if (session.isEmpty()) {
            reject(httpRequest, httpResponse, "SESSION_EXPIRED", "会话已过期。");
            return;
        }

        httpRequest.setAttribute("auth.token", token);
        httpRequest.setAttribute("audit.sessionId", session.get().sessionId());
        chain.doFilter(request, response);
    }

    private void reject(HttpServletRequest request, HttpServletResponse response,
                        String code, String message) throws IOException {
        request.setAttribute("audit.stage", "AUTH");
        request.setAttribute("audit.result", "REJECTED");
        request.setAttribute("audit.status", 401);
        request.setAttribute("audit.sessionId", null);

        response.setStatus(401);
        response.setContentType("application/json;charset=UTF-8");
        response.setHeader("WWW-Authenticate", wwwAuthenticate);
        objectMapper.writeValue(response.getWriter(), Map.of(
                "code", code,
                "message", message,
                "requestId", requestId(request)
        ));
    }

    private static boolean constantTimeEquals(String a, String b) {
        return MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8), b.getBytes(StandardCharsets.UTF_8));
    }

    private static String requestId(HttpServletRequest request) {
        Object value = request.getAttribute("requestId");
        return value instanceof String text && !text.isBlank() ? text : UUID.randomUUID().toString();
    }
}
