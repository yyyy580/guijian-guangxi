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
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * 鉴权 Filter：order=100，白名单仅 /api/session 与 /api/health。
 * token 只写入 auth.token 供限流使用，审计 sessionId 保持 null。
 */
public class AuthFilter implements Filter {

    private final Pattern tokenPattern;
    private final Set<String> whitelist;
    private final String wwwAuthenticate;
    private final ObjectMapper objectMapper;
    private final SessionService sessionService;

    public AuthFilter(Pattern tokenPattern, Set<String> whitelist,
                      String wwwAuthenticate, ObjectMapper objectMapper,
                      SessionService sessionService) {
        this.tokenPattern = tokenPattern;
        this.whitelist = whitelist;
        this.wwwAuthenticate = wwwAuthenticate;
        this.objectMapper = objectMapper;
        this.sessionService = sessionService;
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

    private static String requestId(HttpServletRequest request) {
        Object value = request.getAttribute("requestId");
        return value instanceof String text && !text.isBlank() ? text : UUID.randomUUID().toString();
    }
}
