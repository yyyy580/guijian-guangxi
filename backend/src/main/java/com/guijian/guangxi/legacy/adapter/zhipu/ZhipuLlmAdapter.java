package com.guijian.guangxi.legacy.adapter.zhipu;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.guijian.guangxi.adapter.ChatMessage;
import com.guijian.guangxi.adapter.LlmAdapter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * 智谱 AI 适配器（open.bigmodel.cn）：
 * - 对话/流式：glm-4-flash（免费档）；多模态识景：glm-4v-flash（免费档）
 * - 向量：embedding-3（RAG 检索）
 * 接入方式：LLM_PROVIDER=zhipu + LLM_API_KEY=xxx，其余模型名均可用环境变量覆盖。
 */
@Component
@ConditionalOnProperty(name = "app.llm.provider", havingValue = "zhipu")
public class ZhipuLlmAdapter implements LlmAdapter {

    private final HttpClient client = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();
    private final ObjectMapper mapper = new ObjectMapper();

    @Value("${app.llm.base-url:https://open.bigmodel.cn/api/paas/v4}")
    private String baseUrl;

    @Value("${app.llm.api-key:}")
    private String apiKey;

    @Value("${app.llm.model:glm-4-flash}")
    private String chatModel;

    @Value("${app.llm.vision-model:glm-4v-flash}")
    private String visionModel;

    @Value("${app.llm.embedding-model:embedding-3}")
    private String embeddingModel;

    @Override
    public String chat(List<ChatMessage> messages) {
        ObjectNode body = mapper.createObjectNode();
        body.put("model", chatModel);
        fillMessages(body, messages);
        try {
            JsonNode root = postForJson("/chat/completions", body, Duration.ofSeconds(120));
            return root.path("choices").path(0).path("message").path("content").asText("");
        } catch (IOException e) {
            throw new IllegalStateException("对话调用失败：" + e.getMessage(), e);
        }
    }

    @Override
    public void chatStream(List<ChatMessage> messages, StreamHandler handler) {
        try {
            ObjectNode body = mapper.createObjectNode();
            body.put("model", chatModel);
            body.put("stream", true);
            fillMessages(body, messages);

            HttpRequest request = builder("/chat/completions", Duration.ofSeconds(120))
                    .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body)))
                    .build();
            HttpResponse<Stream<String>> resp = client.send(request, HttpResponse.BodyHandlers.ofLines());
            if (resp.statusCode() != 200) {
                // 鉴权失败/欠费等：把智谱的真实错误抛出去，前端才能给出准确提示
                throw new IOException("智谱接口返回 " + resp.statusCode() + "："
                        + truncate(resp.body().collect(Collectors.joining())));
            }
            // 逐行读 SSE：data: {...} / data: [DONE]；try-with-resources 确保连接流关闭
            try (Stream<String> lines = resp.body()) {
                lines.forEach(line -> {
                    if (!line.startsWith("data:")) {
                        return;
                    }
                    String payload = line.substring(5).trim();
                    if (payload.isEmpty() || "[DONE]".equals(payload)) {
                        return;
                    }
                    try {
                        String delta = mapper.readTree(payload)
                                .path("choices").path(0).path("delta").path("content").asText("");
                        if (!delta.isEmpty()) {
                            handler.onDelta(delta);
                        }
                    } catch (Exception ignored) {
                        // 坏帧丢弃，不中断流
                    }
                });
            }
            handler.onComplete();
        } catch (Exception e) {
            handler.onError(e);
        }
    }

    /**
     * 带工具调用的流式对话（GLM function calling，OpenAI 兼容协议）：
     * 每轮带 tools 流式请求——delta 直接推给前端（体验不退化），
     * 同时聚合 delta.tool_calls 增量；检测到工具调用则执行、回填、进入下一轮；
     * 超过 MAX_TOOL_ROUNDS 轮后去掉 tools 强制收尾，防止模型循环调用。
     */
    @Override
    public void chatWithTools(List<ChatMessage> messages, List<ToolDef> tools,
                              ToolInvoker invoker, ToolStreamHandler handler) {
        try {
            List<ChatMessage> convo = new ArrayList<>(messages);
            for (int round = 0; round < MAX_TOOL_ROUNDS; round++) {
                PendingTools pending = streamRound(convo, tools, handler);
                if (pending.isEmpty()) {
                    handler.onComplete();
                    return;
                }
                // 回填：assistant(tool_calls) + tool 结果，进入下一轮
                convo.add(ChatMessage.assistantToolCalls(pending.toToolCalls()));
                for (ChatMessage.ToolCall tc : pending.toToolCalls()) {
                    handler.onToolCall(tc.name(), tc.arguments());
                    String result = invoker.invoke(tc.name(), tc.arguments());
                    convo.add(ChatMessage.tool(tc.id(), result));
                }
            }
            // 轮数耗尽：不带 tools 普通流式收尾，保证一定有最终回答
            chatStream(convo, new StreamHandler() {
                @Override
                public void onDelta(String delta) {
                    handler.onDelta(delta);
                }

                @Override
                public void onComplete() {
                    handler.onComplete();
                }

                @Override
                public void onError(Throwable t) {
                    handler.onError(t);
                }
            });
        } catch (Exception e) {
            handler.onError(e);
        }
    }

    /** 单轮流式请求（带 tools）：delta 实时推送；聚合 tool_calls 增量，返回待执行集合 */
    private PendingTools streamRound(List<ChatMessage> messages, List<ToolDef> tools,
                                     ToolStreamHandler handler) throws Exception {
        ObjectNode body = mapper.createObjectNode();
        body.put("model", chatModel);
        body.put("stream", true);
        fillMessages(body, messages);
        if (tools != null && !tools.isEmpty()) {
            ArrayNode tarr = body.putArray("tools");
            for (ToolDef t : tools) {
                ObjectNode tnode = tarr.addObject();
                tnode.put("type", "function");
                ObjectNode fn = tnode.putObject("function");
                fn.put("name", t.name()).put("description", t.description());
                fn.set("parameters", mapper.readTree(t.parametersJson()));
            }
            body.put("tool_choice", "auto");
        }

        HttpRequest request = builder("/chat/completions", Duration.ofSeconds(120))
                .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body)))
                .build();
        HttpResponse<Stream<String>> resp = client.send(request, HttpResponse.BodyHandlers.ofLines());
        if (resp.statusCode() != 200) {
            throw new IOException("智谱接口返回 " + resp.statusCode() + "："
                    + truncate(resp.body().collect(Collectors.joining())));
        }
        // index → (id, name, arguments 增量聚合)
        Map<Integer, String[]> pending = new java.util.TreeMap<>();
        try (Stream<String> lines = resp.body()) {
            for (String line : (Iterable<String>) lines::iterator) {
                if (!line.startsWith("data:")) {
                    continue;
                }
                String payload = line.substring(5).trim();
                if (payload.isEmpty() || "[DONE]".equals(payload)) {
                    continue;
                }
                JsonNode delta = mapper.readTree(payload)
                        .path("choices").path(0).path("delta");
                String text = delta.path("content").asText("");
                if (!text.isEmpty()) {
                    handler.onDelta(text);
                }
                for (JsonNode tc : delta.path("tool_calls")) {
                    int idx = tc.path("index").asInt(0);
                    String[] slot = pending.computeIfAbsent(idx,
                            k -> new String[]{"", "", ""}); // {id, name, arguments}
                    String id = tc.path("id").asText("");
                    if (!id.isEmpty()) {
                        slot[0] = id;
                    }
                    String name = tc.path("function").path("name").asText("");
                    if (!name.isEmpty()) {
                        slot[1] += name;
                    }
                    slot[2] += tc.path("function").path("arguments").asText("");
                }
            }
        }
        return new PendingTools(pending);
    }

    /** 流中聚合出的待执行工具调用集合 */
    private record PendingTools(Map<Integer, String[]> slots) {

        boolean isEmpty() {
            return slots.isEmpty() || slots.values().stream().allMatch(s -> s[1].isBlank());
        }

        List<ChatMessage.ToolCall> toToolCalls() {
            List<ChatMessage.ToolCall> out = new ArrayList<>();
            for (String[] s : slots.values()) {
                if (!s[1].isBlank()) {
                    out.add(new ChatMessage.ToolCall(
                            s[0].isBlank() ? "call_" + System.nanoTime() : s[0], s[1], s[2]));
                }
            }
            return out;
        }
    }

    @Override
    public List<float[]> embed(List<String> texts) {
        try {
            ObjectNode body = mapper.createObjectNode();
            body.put("model", embeddingModel);
            ArrayNode input = body.putArray("input");
            texts.forEach(input::add);

            JsonNode root = postForJson("/embeddings", body, Duration.ofSeconds(60));
            List<float[]> out = new ArrayList<>();
            for (JsonNode d : root.path("data")) {
                JsonNode arr = d.path("embedding");
                float[] vec = new float[arr.size()];
                for (int i = 0; i < arr.size(); i++) {
                    vec[i] = (float) arr.get(i).asDouble();
                }
                out.add(vec);
            }
            if (out.size() != texts.size()) {
                throw new IllegalStateException("向量数量不匹配：期望 " + texts.size() + "，返回 " + out.size());
            }
            return out;
        } catch (IOException e) {
            throw new IllegalStateException("向量嵌入调用失败：" + e.getMessage(), e);
        }
    }

    @Override
    public String seeImage(String prompt, String imageDataUrl) {
        ObjectNode body = mapper.createObjectNode();
        body.put("model", visionModel);
        ArrayNode messages = body.putArray("messages");
        ObjectNode user = messages.addObject();
        user.put("role", "user");
        ArrayNode content = user.putArray("content");
        ObjectNode text = content.addObject();
        text.put("type", "text");
        text.put("text", prompt);
        ObjectNode image = content.addObject();
        image.put("type", "image_url");
        image.putObject("image_url").put("url", imageDataUrl);

        try {
            JsonNode root = postForJson("/chat/completions", body, Duration.ofSeconds(120));
            return root.path("choices").path(0).path("message").path("content").asText("");
        } catch (IOException e) {
            throw new IllegalStateException("多模态识景调用失败：" + e.getMessage(), e);
        }
    }

    // ---------- 内部工具 ----------

    private void fillMessages(ObjectNode body, List<ChatMessage> messages) {
        ArrayNode arr = body.putArray("messages");
        for (ChatMessage m : messages) {
            ObjectNode n = arr.addObject();
            n.put("role", m.role());
            n.put("content", m.content() == null ? "" : m.content());
            // assistant 携带工具调用请求：原样序列化 tool_calls
            if (m.toolCalls() != null && !m.toolCalls().isEmpty()) {
                ArrayNode tcs = n.putArray("tool_calls");
                for (ChatMessage.ToolCall tc : m.toolCalls()) {
                    ObjectNode tcNode = tcs.addObject();
                    tcNode.put("id", tc.id()).put("type", "function");
                    ObjectNode fn = tcNode.putObject("function");
                    fn.put("name", tc.name()).put("arguments", tc.arguments());
                }
            }
            // tool 角色结果回填：必须带 tool_call_id
            if ("tool".equals(m.role()) && m.toolCallId() != null) {
                n.put("tool_call_id", m.toolCallId());
            }
        }
    }

    private HttpRequest.Builder builder(String path, Duration timeout) {
        if (apiKey == null || apiKey.isBlank()) {
            throw new IllegalStateException("未配置 LLM_API_KEY（provider=zhipu 需要 API Key）");
        }
        return HttpRequest.newBuilder(URI.create(baseUrl + path))
                .timeout(timeout)
                .header("Authorization", "Bearer " + apiKey)
                .header("Content-Type", "application/json");
    }

    private JsonNode postForJson(String path, ObjectNode body, Duration timeout) throws IOException {
        HttpRequest request = builder(path, timeout)
                .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body)))
                .build();
        HttpResponse<String> resp;
        try {
            resp = client.send(request, HttpResponse.BodyHandlers.ofString());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IOException("请求被中断", e);
        }
        if (resp.statusCode() != 200) {
            throw new IOException("智谱接口返回 " + resp.statusCode() + "：" + truncate(resp.body()));
        }
        return mapper.readTree(resp.body());
    }

    private String truncate(String s) {
        if (s == null) {
            return "";
        }
        return s.length() > 300 ? s.substring(0, 300) + "…" : s;
    }
}
