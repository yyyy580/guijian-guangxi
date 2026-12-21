package com.guijian.guangxi.filter;

import com.guijian.guangxi.audit.AuditRecord;
import com.guijian.guangxi.audit.AuditWriter;
import jakarta.servlet.Filter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletRequest;
import jakarta.servlet.ServletResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import java.io.IOException;
import java.time.Instant;
import java.util.UUID;

/**
 * 环绕全链路的审计 Filter：order=50，最先进入、最后退出。
 * 只读取 audit.* attribute，不读取 auth.token。
 */
public class AuditFilter implements Filter {

    private final AuditWriter auditWriter;

    public AuditFilter(AuditWriter auditWriter) {
        this.auditWriter = auditWriter;
    }

    @Override
    public void doFilter(ServletRequest request, ServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        HttpServletRequest httpRequest = (HttpServletRequest) request;
        HttpServletResponse httpResponse = (HttpServletResponse) response;

        String requestId = httpRequest.getHeader("X-Request-Id");
        if (requestId == null || requestId.isBlank()) {
            requestId = UUID.randomUUID().toString();
        }
        httpRequest.setAttribute("requestId", requestId);
        httpResponse.setHeader("X-Request-Id", requestId);

        long startTime = System.currentTimeMillis();
        try {
            chain.doFilter(request, response);
        } catch (IOException | ServletException | RuntimeException e) {
            httpRequest.setAttribute("audit.result", "FAILED");
            httpRequest.setAttribute("audit.status", 500);
            throw e;
        } finally {
            int status = statusOf(httpRequest, httpResponse);
            String stage = stringAttribute(httpRequest, "audit.stage", "BUSINESS");
            String result = stringAttribute(httpRequest, "audit.result",
                    status < 400 ? "SUCCESS" : "FAILED");
            String sessionId = (String) httpRequest.getAttribute("audit.sessionId");
            String model = (String) httpRequest.getAttribute("audit.model");
            boolean degraded = Boolean.TRUE.equals(httpRequest.getAttribute("audit.degraded"));

            AuditRecord record = new AuditRecord();
            record.setTs(Instant.now().toString());
            record.setRequestId(requestId);
            record.setSessionId(sessionId);
            record.setMethod(httpRequest.getMethod());
            record.setPath(httpRequest.getRequestURI());
            record.setStatus(status);
            record.setStage(stage);
            record.setResult(result);
            record.setDurationMs(System.currentTimeMillis() - startTime);
            record.setModel(model);
            record.setDegraded(degraded);
            auditWriter.write(record);
        }
    }

    private static int statusOf(HttpServletRequest request, HttpServletResponse response) {
        Object status = request.getAttribute("audit.status");
        return status instanceof Integer value ? value : response.getStatus();
    }

    private static String stringAttribute(HttpServletRequest request, String name, String fallback) {
        Object value = request.getAttribute(name);
        return value instanceof String text && !text.isBlank() ? text : fallback;
    }
}
