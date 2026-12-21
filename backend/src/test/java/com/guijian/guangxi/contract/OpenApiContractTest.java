package com.guijian.guangxi.contract;

import org.junit.jupiter.api.Test;
import org.yaml.snakeyaml.Yaml;

import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;

/**
 * 契约测试骨架：只校验 api/openapi.yaml 的结构与门禁，不包含业务实现。
 * 最后一个用例按当前阶段刻意失败，用于证明测试不是空跑；阶段 3 实现 Controller 后改为真实 CT-10 断言。
 */
class OpenApiContractTest {

    private static final Set<String> METHODS = Set.of("get", "post", "put", "patch", "delete", "head", "options");
    private static final Path SPEC = resolveSpec();

    @Test
    void specHasExactlyElevenOperations() throws Exception {
        Map<String, Object> root = loadSpec();
        assertEquals(11, operations(root).size(), "CT-02 要求恰好 11 个 operation");
    }

    @Test
    void onlySessionAndHealthAreUnsecured() throws Exception {
        Map<String, Object> root = loadSpec();
        List<String> unsecured = new ArrayList<>();
        for (Map.Entry<String, Map<String, Object>> path : operations(root).entrySet()) {
            for (Map.Entry<String, Object> method : path.getValue().entrySet()) {
                Map<String, Object> operation = asMap(method.getValue());
                Object security = operation.get("security");
                if (security == null || ((List<?>) security).isEmpty()) {
                    unsecured.add(path.getKey());
                }
            }
        }
        assertEquals(Set.of("/api/session", "/api/health"), Set.copyOf(unsecured),
                "BE-02 只允许 /api/session 与 /api/health 不声明 security");
    }

    @Test
    void everyOperationHasRateLimit() throws Exception {
        Map<String, Object> root = loadSpec();
        List<String> missing = new ArrayList<>();
        for (Map.Entry<String, Map<String, Object>> path : operations(root).entrySet()) {
            for (Map.Entry<String, Object> method : path.getValue().entrySet()) {
                Map<String, Object> operation = asMap(method.getValue());
                if (!operation.containsKey("x-rate-limit")) {
                    missing.add(path.getKey() + " " + method.getKey().toUpperCase());
                }
            }
        }
        assertTrue(missing.isEmpty(), "BE-05 要求每个 operation 声明 x-rate-limit；缺失=" + missing);
    }

    @Test
    void sseEventSetsAreClosed() throws Exception {
        Map<String, Object> root = loadSpec();
        Map<String, Object> paths = asMap(root.get("paths"));
        assertSse(paths, "/api/chat", Set.of("sources", "tool_call", "delta", "degraded", "done", "error"));
        assertSse(paths, "/api/narrate", Set.of("sentence", "delta", "degraded", "done", "error"));
        assertSse(paths, "/api/plan", Set.of("plan", "delta", "degraded", "done", "error"));
    }

    @Test
    void errorEnvelopeHasTwelveCodes() throws Exception {
        Map<String, Object> root = loadSpec();
        Map<String, Object> schemas = asMap(asMap(root.get("components")).get("schemas"));
        Map<String, Object> code = asMap(asMap(asMap(schemas.get("ErrorEnvelope")).get("properties")).get("code"));
        List<?> codes = (List<?>) code.get("enum");
        assertEquals(12, codes.size(), "CT-04 要求 12 码封闭集合");
        assertTrue(codes.contains("INTERNAL_ERROR"), "500 INTERNAL_ERROR 必须存在");
        assertFalse(codes.contains("CONTENT_UNAVAILABLE"), "v1.2 不允许新增 503 错误码");
    }

    @Test
    void chatUsesQuestionWithoutSessionId() throws Exception {
        Map<String, Object> root = loadSpec();
        Map<String, Object> paths = asMap(root.get("paths"));
        Map<String, Object> chat = asMap(asMap(paths.get("/api/chat")).get("post"));
        Map<String, Object> schema = asMap(asMap(asMap(asMap(chat.get("requestBody")).get("content"))
                .get("application/json")).get("schema"));
        Map<String, Object> properties = asMap(schema.get("properties"));
        assertTrue(properties.containsKey("question"), "输入校验表 L328 要求 question");
        assertFalse(properties.containsKey("sessionId"), "BE-03 禁止请求体 sessionId");
    }

    @Test
    void sessionDeclaresInternalError500() throws Exception {
        Map<String, Object> root = loadSpec();
        Map<String, Object> paths = asMap(root.get("paths"));
        Map<String, Object> session = asMap(asMap(paths.get("/api/session")).get("post"));
        assertTrue(asMap(session.get("responses")).containsKey("500"),
                "v1.2 要求 /api/session 声明 500 ErrorEnvelope");
    }

    @Test
    void controllersMustMatchSpec() {
        fail("阶段 3 前 Controller 尚未迁移到 11 条契约；按 CT-10 此测试应失败，用于证明契约测试不是空跑");
    }

    private static void assertSse(Map<String, Object> paths, String path, Set<String> expected) {
        Map<String, Object> operation = asMap(asMap(paths.get(path)).get("post"));
        List<?> actual = (List<?>) operation.get("x-sse-events");
        assertEquals(expected, Set.copyOf(actual), path + " 的 SSE 事件集合不符合 CT-05");
    }

    private static Map<String, Map<String, Object>> operations(Map<String, Object> root) {
        Map<String, Map<String, Object>> result = new java.util.LinkedHashMap<>();
        Map<String, Object> paths = asMap(root.get("paths"));
        for (Map.Entry<String, Object> path : paths.entrySet()) {
            Map<String, Object> methods = new java.util.LinkedHashMap<>();
            for (Map.Entry<String, Object> entry : asMap(path.getValue()).entrySet()) {
                if (METHODS.contains(entry.getKey())) {
                    methods.put(entry.getKey(), entry.getValue());
                }
            }
            result.put(path.getKey(), methods);
        }
        return result;
    }

    private static Map<String, Object> loadSpec() throws Exception {
        try (InputStream input = Files.newInputStream(SPEC)) {
            return asMap(new Yaml().load(input));
        }
    }

    private static Path resolveSpec() {
        Path fromModule = Path.of("..", "api", "openapi.yaml");
        if (Files.exists(fromModule)) {
            return fromModule;
        }
        Path fromRoot = Path.of("api", "openapi.yaml");
        if (Files.exists(fromRoot)) {
            return fromRoot;
        }
        return fromModule;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> asMap(Object value) {
        return (Map<String, Object>) value;
    }
}
