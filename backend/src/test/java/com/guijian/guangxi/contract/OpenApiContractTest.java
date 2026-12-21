package com.guijian.guangxi.contract;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.config.BeanDefinition;
import org.springframework.context.annotation.ClassPathScanningCandidateComponentProvider;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.core.type.filter.AnnotationTypeFilter;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RestController;
import org.yaml.snakeyaml.Yaml;

import java.io.InputStream;
import java.lang.reflect.Method;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * 契约测试：校验 api/openapi.yaml 的结构与门禁，并将 Controller 实际路由与 spec 逐条对齐（CT-10）。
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

    /**
     * CT-10 路由/契约对齐：
     * 1) 反射扫描生效的 Controller（仅 com.guijian.guangxi.controller 包，legacy 已被组件扫描排除），
     *    经 AnnotatedElementUtils 合并类级与方法级 @RequestMapping 得到实际 (HTTP method, path) 集合；
     * 2) 解析 openapi.yaml 的 paths 得到 spec 声明的 (method, path) 集合；
     * 3) 路径参数统一归一化为 {}（{attractionId} 与 {name} 等价）后双向比对；
     * 4) 失败信息同时列出「缺失的 spec 端点」与「多余的 Controller 映射」，便于定位差异。
     */
    @Test
    void controllersMustMatchSpec() throws Exception {
        Set<String> specOps = specOperations(loadSpec());
        Set<String> controllerOps = controllerOperations();
        assertFalse(specOps.isEmpty(), "CT-10 spec 端点集合为空，无法校验路由对齐");

        Set<String> missing = new TreeSet<>(specOps);
        missing.removeAll(controllerOps);
        Set<String> extra = new TreeSet<>(controllerOps);
        extra.removeAll(specOps);

        String message = "CT-10 路由/契约不一致：缺失的 spec 端点=" + missing
                + "；多余的 Controller 映射=" + extra
                + "（spec=" + specOps.size() + "，controller=" + controllerOps.size() + "）";
        assertTrue(missing.isEmpty() && extra.isEmpty(), message);
    }

    private static Set<String> specOperations(Map<String, Object> root) {
        Set<String> result = new TreeSet<>();
        for (Map.Entry<String, Map<String, Object>> path : operations(root).entrySet()) {
            for (String method : path.getValue().keySet()) {
                if (METHODS.contains(method)) {
                    result.add(method.toUpperCase(Locale.ROOT) + " " + normalizePath(path.getKey()));
                }
            }
        }
        return result;
    }

    private static Set<String> controllerOperations() throws Exception {
        Set<String> result = new TreeSet<>();
        ClassPathScanningCandidateComponentProvider scanner = new ClassPathScanningCandidateComponentProvider(false);
        scanner.addIncludeFilter(new AnnotationTypeFilter(RestController.class));
        for (BeanDefinition candidate : scanner.findCandidateComponents("com.guijian.guangxi.controller")) {
            Class<?> type = Class.forName(candidate.getBeanClassName());
            RequestMapping typeMapping = AnnotatedElementUtils.findMergedAnnotation(type, RequestMapping.class);
            String[] basePaths = typeMapping == null ? new String[]{""} : declaredPaths(typeMapping);
            for (Method method : type.getDeclaredMethods()) {
                RequestMapping mapping = AnnotatedElementUtils.findMergedAnnotation(method, RequestMapping.class);
                if (mapping == null) {
                    continue;
                }
                String[] methodPaths = declaredPaths(mapping);
                RequestMethod[] httpMethods = mapping.method();
                if (httpMethods.length == 0) {
                    httpMethods = RequestMethod.values();
                }
                for (String base : basePaths) {
                    for (String sub : methodPaths) {
                        String path = normalizePath(joinPath(base, sub));
                        for (RequestMethod httpMethod : httpMethods) {
                            result.add(httpMethod.name() + " " + path);
                        }
                    }
                }
            }
        }
        return result;
    }

    private static String[] declaredPaths(RequestMapping mapping) {
        String[] paths = mapping.path().length > 0 ? mapping.path() : mapping.value();
        return paths.length > 0 ? paths : new String[]{""};
    }

    private static String joinPath(String base, String sub) {
        String left = base == null ? "" : base.trim();
        String right = sub == null ? "" : sub.trim();
        if (left.isEmpty()) {
            return right.isEmpty() ? "/" : right;
        }
        if (right.isEmpty()) {
            return left;
        }
        String normalizedLeft = left.endsWith("/") ? left.substring(0, left.length() - 1) : left;
        String normalizedRight = right.startsWith("/") ? right.substring(1) : right;
        return normalizedLeft + "/" + normalizedRight;
    }

    /** 路径归一化：补齐前导 /、合并重复 /、去除尾 /，并把路径参数 {name} / {id:regex} 统一成 {}。 */
    private static String normalizePath(String raw) {
        String path = raw == null || raw.isBlank() ? "/" : raw.trim();
        path = path.replaceAll("/{2,}", "/");
        if (!path.startsWith("/")) {
            path = "/" + path;
        }
        path = path.replaceAll("\\{[^/}]+}", "{}");
        if (path.length() > 1 && path.endsWith("/")) {
            path = path.substring(0, path.length() - 1);
        }
        return path;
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
