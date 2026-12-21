package com.guijian.guangxi.filter;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.Filter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletRequest;
import jakarta.servlet.ServletResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * 最小输入校验 Filter：order=300。
 * 执行 BE-08 路径级请求体上限、geojson path pattern、POST Content-Type 校验，
 * 以及 BE-07 的 5 个 AI 端点 requestBody 字段校验（按 api/openapi.yaml schema）。
 */
public class InputValidationFilter implements Filter {

    private static final Pattern GEOJSON_NAME = Pattern.compile("^[a-z][a-z0-9-]{1,31}$");

    private static final Pattern ATTRACTION_ID = Pattern.compile("^[a-z0-9-]{3,40}$");

    private static final Pattern IMAGE_PREFIX = Pattern.compile("^data:image/(jpeg|png|webp);base64,");

    private static final Set<String> PLAN_TAGS = Set.of("山水", "红色", "海滨", "美食");

    private final long textBodyLimit;
    private final long visionBodyLimit;
    private final ObjectMapper objectMapper;

    public InputValidationFilter(long textBodyLimit, long visionBodyLimit, ObjectMapper objectMapper) {
        this.textBodyLimit = textBodyLimit;
        this.visionBodyLimit = visionBodyLimit;
        this.objectMapper = objectMapper;
    }

    @Override
    public void doFilter(ServletRequest request, ServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        HttpServletRequest httpRequest = (HttpServletRequest) request;
        HttpServletResponse httpResponse = (HttpServletResponse) response;

        String path = httpRequest.getRequestURI();
        String method = httpRequest.getMethod();
        long contentLength = httpRequest.getContentLengthLong();

        long bodyLimit = bodyLimitFor(path);
        if (bodyLimit > 0 && contentLength > bodyLimit) {
            reject(httpRequest, httpResponse, 413, "PAYLOAD_TOO_LARGE", "请求内容过大。");
            return;
        }
        if (bodyLimit > 0 && contentLength < 0) {
            // TODO 3b 补流式读取上限；本批无法判定时放行，不假实现。
        }

        String geojsonPrefix = "/api/geojson/";
        if (path.startsWith(geojsonPrefix)) {
            String name = path.substring(geojsonPrefix.length());
            if (!GEOJSON_NAME.matcher(name).matches()) {
                reject(httpRequest, httpResponse, 400, "INVALID_ARGUMENT", "参数不合法。");
                return;
            }
        }

        String attractionsPrefix = "/api/attractions/";
        if (path.startsWith(attractionsPrefix)) {
            String attractionId = path.substring(attractionsPrefix.length());
            if (!ATTRACTION_ID.matcher(attractionId).matches()) {
                reject(httpRequest, httpResponse, 400, "INVALID_ARGUMENT", "参数不合法。");
                return;
            }
        }

        if (contentLength > 0 && "POST".equalsIgnoreCase(method) && path.startsWith("/api/")) {
            String contentType = httpRequest.getContentType();
            if (contentType == null || !contentType.toLowerCase().contains("application/json")) {
                reject(httpRequest, httpResponse, 415, "UNSUPPORTED_MEDIA_TYPE", "不支持的媒体类型。");
                return;
            }
        }

        boolean bodySchemaChecked = switch (path) {
            case "/api/chat", "/api/narrate", "/api/plan", "/api/vision", "/api/tts" -> true;
            default -> false;
        };
        if (bodySchemaChecked && "POST".equalsIgnoreCase(method)) {
            int readLimit = (int) Math.min(bodyLimit + 1L, Integer.MAX_VALUE);
            byte[] body = httpRequest.getInputStream().readNBytes(readLimit);
            if (body.length > bodyLimit) {
                reject(httpRequest, httpResponse, 413, "PAYLOAD_TOO_LARGE", "请求内容过大。");
                return;
            }
            String bodyJson = new String(body, StandardCharsets.UTF_8);
            if (!validateRequestBody(path, bodyJson)) {
                reject(httpRequest, httpResponse, 400, "INVALID_ARGUMENT", "参数不合法。");
                return;
            }
            chain.doFilter(new ReplayableRequestWrapper(httpRequest, body), response);
            return;
        }

        chain.doFilter(request, response);
    }

    private long bodyLimitFor(String path) {
        return switch (path) {
            case "/api/chat", "/api/narrate", "/api/plan", "/api/session", "/api/tts" -> textBodyLimit;
            case "/api/vision" -> visionBodyLimit;
            default -> -1L;
        };
    }

    /**
     * 按 openapi.yaml requestBody schema 校验 5 个 AI 端点的字段；其他 path 一律放行。
     * 返回 false 表示应拒绝（400 INVALID_ARGUMENT），JSON 解析失败同样视为不合法。
     */
    private boolean validateRequestBody(String path, String bodyJson) {
        JsonNode root;
        try {
            root = objectMapper.readTree(bodyJson);
        } catch (JsonProcessingException e) {
            return false;
        }
        if (root == null || !root.isObject()) {
            return false;
        }
        if (root.has("sessionId")) {
            return false;
        }
        Set<String> allowedFields = switch (path) {
            case "/api/chat" -> Set.of("question", "attractionId");
            case "/api/narrate" -> Set.of("attractionId");
            case "/api/plan" -> Set.of("days", "budget", "tags");
            case "/api/vision" -> Set.of("image", "hint");
            case "/api/tts" -> Set.of("text");
            default -> Set.of();
        };
        var fieldNames = root.fieldNames();
        while (fieldNames.hasNext()) {
            if (!allowedFields.contains(fieldNames.next())) {
                return false;
            }
        }
        if ("/api/chat".equals(path)) {
            JsonNode question = root.get("question");
            if (question == null || !question.isTextual()) {
                return false;
            }
            String trimmed = question.textValue().strip();
            int length = trimmed.codePointCount(0, trimmed.length());
            if (length < 1 || length > 500) {
                return false;
            }
            JsonNode attractionId = root.get("attractionId");
            return attractionId == null || (attractionId.isTextual()
                    && ATTRACTION_ID.matcher(attractionId.textValue()).matches());
        }
        if ("/api/narrate".equals(path)) {
            JsonNode attractionId = root.get("attractionId");
            return attractionId != null && attractionId.isTextual()
                    && ATTRACTION_ID.matcher(attractionId.textValue()).matches();
        }
        if ("/api/plan".equals(path)) {
            JsonNode days = root.get("days");
            if (days == null || !days.isIntegralNumber() || !days.canConvertToInt()
                    || days.intValue() < 1 || days.intValue() > 7) {
                return false;
            }
            JsonNode budget = root.get("budget");
            if (budget != null && (!budget.isIntegralNumber() || !budget.canConvertToInt()
                    || budget.intValue() < 0 || budget.intValue() > 100_000)) {
                return false;
            }
            JsonNode tags = root.get("tags");
            if (tags != null) {
                if (!tags.isArray() || tags.size() > 4) {
                    return false;
                }
                Set<String> seen = new HashSet<>();
                for (JsonNode tag : tags) {
                    if (!tag.isTextual() || !PLAN_TAGS.contains(tag.textValue())
                            || !seen.add(tag.textValue())) {
                        return false;
                    }
                }
            }
            return true;
        }
        if ("/api/vision".equals(path)) {
            JsonNode image = root.get("image");
            if (image == null || !image.isTextual() || !IMAGE_PREFIX.matcher(image.textValue()).find()) {
                return false;
            }
            if (image.textValue().length() > 7_000_000) {
                return false;
            }
            JsonNode hint = root.get("hint");
            if (hint != null) {
                if (!hint.isTextual()) {
                    return false;
                }
                String hintText = hint.textValue();
                return hintText.codePointCount(0, hintText.length()) <= 100;
            }
            return true;
        }
        if ("/api/tts".equals(path)) {
            JsonNode text = root.get("text");
            if (text == null || !text.isTextual()) {
                return false;
            }
            String value = text.textValue();
            int length = value.codePointCount(0, value.length());
            return length >= 1 && length <= 2000;
        }
        return true;
    }

    private void reject(HttpServletRequest request, HttpServletResponse response,
                        int status, String code, String message) throws IOException {
        request.setAttribute("audit.stage", "VALIDATION");
        request.setAttribute("audit.result", "REJECTED");
        request.setAttribute("audit.status", status);

        response.setStatus(status);
        response.setContentType("application/json;charset=UTF-8");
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
