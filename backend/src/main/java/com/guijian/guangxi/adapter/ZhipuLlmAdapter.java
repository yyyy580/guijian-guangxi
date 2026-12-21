package com.guijian.guangxi.adapter;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

/**
 * 智谱 Chat Completions 适配器（5c-1：仅非流式 chat）。
 *
 * <p>仅在 {@code app.llm.provider=zhipu} 时注册；连接超时 3000ms、总超时 60000ms（EXT-01）。
 * 非 2xx 或响应无法解析时抛出异常，由上层 Service 转为 LLM_UNAVAILABLE 降级（SC-04 / DA-08）。</p>
 */
@Component
@ConditionalOnProperty(name = "app.llm.provider", havingValue = "zhipu")
public class ZhipuLlmAdapter implements LlmAdapter {

    private static final Duration CONNECT_TIMEOUT = Duration.ofMillis(3_000);
    private static final Duration VISION_CONNECT_TIMEOUT = Duration.ofMillis(8_000);
    private static final Duration REQUEST_TIMEOUT = Duration.ofMillis(60_000);
    private static final long FIRST_TOKEN_TIMEOUT_MILLIS = 8_000;
    private static final String STREAM_END = "\u0000EOF";

    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;
    private final String baseUrl;
    private final String apiKey;
    private final String model;
    private final String visionModel;
    private final String embeddingModel;
    private final int maxTokens;
    private final HttpClient visionHttpClient;

    public ZhipuLlmAdapter(
            ObjectMapper objectMapper,
            @Value("${app.llm.base-url}") String baseUrl,
            @Value("${app.llm.api-key}") String apiKey,
            @Value("${app.llm.model}") String model,
            @Value("${app.llm.vision-model}") String visionModel,
            @Value("${app.llm.embedding-model}") String embeddingModel,
            @Value("${app.llm.max-tokens:512}") int maxTokens) {
        this.objectMapper = objectMapper;
        this.baseUrl = baseUrl;
        this.apiKey = apiKey;
        this.model = model;
        this.visionModel = visionModel;
        this.embeddingModel = embeddingModel;
        this.maxTokens = maxTokens;
        this.httpClient = HttpClient.newBuilder().connectTimeout(CONNECT_TIMEOUT).build();
        this.visionHttpClient = HttpClient.newBuilder().connectTimeout(VISION_CONNECT_TIMEOUT).build();
    }

    @Override
    public String chat(List<ChatMessage> messages) {
        return chat(model, messages);
    }

    @Override
    public String chat(String model, List<ChatMessage> messages) {
        String resolvedModel = resolveModel(model);
        if (apiKey == null || apiKey.isBlank()) {
            throw new LlmException("未配置 LLM_API_KEY，无法调用智谱 LLM", false);
        }
        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(baseUrl.replaceAll("/+$", "") + "/chat/completions"))
                    .timeout(REQUEST_TIMEOUT)
                    .header("Content-Type", "application/json")
                    .header("Authorization", "Bearer " + apiKey)
                    .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(requestBody(resolvedModel, messages))))
                    .build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw httpFailure("智谱 LLM 调用", response.statusCode());
            }
            return extractContent(response.body());
        } catch (IOException e) {
            throw new LlmException("智谱 LLM 调用失败：" + e.getMessage(), true, e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new LlmException("智谱 LLM 调用被中断", true, e);
        }
    }

    @Override
    public void chatStream(List<ChatMessage> messages, StreamHandler handler) {
        chatStream(model, messages, handler);
    }

    @Override
    public void chatStream(String model, List<ChatMessage> messages, StreamHandler handler) {
        String resolvedModel = resolveModel(model);
        long startNanos = System.nanoTime();
        InputStream body = null;
        Thread reader = null;
        boolean terminal = false;
        try {
            if (apiKey == null || apiKey.isBlank()) {
                throw new LlmException("未配置 LLM_API_KEY，无法调用智谱 LLM", false);
            }
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(baseUrl.replaceAll("/+$", "") + "/chat/completions"))
                    .timeout(REQUEST_TIMEOUT)
                    .header("Content-Type", "application/json")
                    .header("Accept", "text/event-stream")
                    .header("Authorization", "Bearer " + apiKey)
                    .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(streamRequestBody(resolvedModel, messages))))
                    .build();
            HttpResponse<InputStream> response = httpClient.send(request, HttpResponse.BodyHandlers.ofInputStream());
            body = response.body();
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw httpFailure("智谱 LLM 流式调用", response.statusCode());
            }

            LinkedBlockingQueue<String> lines = new LinkedBlockingQueue<>();
            AtomicReference<Throwable> readError = new AtomicReference<>();
            final InputStream stream = body;
            reader = new Thread(() -> {
                try (BufferedReader buffered = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8))) {
                    String line;
                    while ((line = buffered.readLine()) != null) {
                        lines.put(line);
                    }
                } catch (IOException e) {
                    readError.set(e);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    readError.set(e);
                } finally {
                    lines.offer(STREAM_END);
                }
            }, "zhipu-sse-reader");
            reader.setDaemon(true);
            reader.start();

            boolean firstToken = true;
            while (true) {
                long deadline = startNanos + TimeUnit.MILLISECONDS.toNanos(
                        firstToken ? FIRST_TOKEN_TIMEOUT_MILLIS : REQUEST_TIMEOUT.toMillis());
                long remaining = deadline - System.nanoTime();
                if (remaining <= 0) {
                    throw new LlmException(firstToken
                            ? "智谱 LLM 首 token 超时（8000ms）"
                            : "智谱 LLM 流式总时长超时（60000ms）", true);
                }
                String line = lines.poll(remaining, TimeUnit.NANOSECONDS);
                if (line == null) {
                    continue;
                }
                if (STREAM_END.equals(line)) {
                    Throwable error = readError.get();
                    if (error != null) {
                        throw new LlmException("智谱 LLM 流式读取失败：" + error.getMessage(), true, error);
                    }
                    throw new LlmException("智谱 LLM 流意外中断（未收到 [DONE]）", true);
                }
                String payload = dataPayload(line);
                if (payload == null) {
                    continue;
                }
                if ("[DONE]".equals(payload)) {
                    terminal = true;
                    handler.onComplete();
                    return;
                }
                String delta = extractDelta(payload);
                if (delta != null && !delta.isEmpty()) {
                    firstToken = false;
                    handler.onDelta(delta);
                }
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            if (!terminal) {
                handler.onError(new LlmException("智谱 LLM 流式调用被中断", true, e));
            }
        } catch (Exception e) {
            if (!terminal) {
                handler.onError(e instanceof LlmException
                        ? e
                        : new LlmException("智谱 LLM 流式调用异常：" + e.getMessage(), false, e));
            }
        } finally {
            if (body != null) {
                try {
                    body.close();
                } catch (IOException ignored) {
                    // 关闭失败不覆盖已上报的错误
                }
            }
            if (reader != null) {
                reader.interrupt();
            }
        }
    }

    @Override
    public String seeImage(String prompt, String imageDataUrl) {
        if (apiKey == null || apiKey.isBlank()) {
            throw new LlmException("未配置 LLM_API_KEY，无法调用智谱 Vision", false);
        }
        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(baseUrl.replaceAll("/+$", "") + "/chat/completions"))
                    .timeout(REQUEST_TIMEOUT)
                    .header("Content-Type", "application/json")
                    .header("Authorization", "Bearer " + apiKey)
                    .POST(HttpRequest.BodyPublishers.ofString(
                            objectMapper.writeValueAsString(visionRequestBody(prompt, imageDataUrl))))
                    .build();
            HttpResponse<String> response = visionHttpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw httpFailure("智谱 Vision 调用", response.statusCode());
            }
            return extractContent(response.body());
        } catch (IOException e) {
            throw new LlmException("智谱 Vision 调用失败：" + e.getMessage(), true, e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new LlmException("智谱 Vision 调用被中断", true, e);
        }
    }

    @Override
    public List<float[]> embed(List<String> texts) {
        if (texts == null || texts.isEmpty()) {
            return List.of();
        }
        if (apiKey == null || apiKey.isBlank()) {
            throw new LlmException("未配置 LLM_API_KEY，无法调用智谱 Embedding", false);
        }
        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(baseUrl.replaceAll("/+$", "") + "/embeddings"))
                    .timeout(REQUEST_TIMEOUT)
                    .header("Content-Type", "application/json")
                    .header("Authorization", "Bearer " + apiKey)
                    .POST(HttpRequest.BodyPublishers.ofString(
                            objectMapper.writeValueAsString(embeddingRequestBody(texts))))
                    .build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw httpFailure("智谱 Embedding 调用", response.statusCode());
            }
            return extractEmbeddings(response.body(), texts.size());
        } catch (IOException e) {
            throw new LlmException("智谱 Embedding 调用失败：" + e.getMessage(), true, e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new LlmException("智谱 Embedding 调用被中断", true, e);
        }
    }

    private Map<String, Object> visionRequestBody(String prompt, String imageDataUrl) {
        Map<String, Object> textPart = new LinkedHashMap<>();
        textPart.put("type", "text");
        textPart.put("text", prompt);
        Map<String, Object> imageUrl = new LinkedHashMap<>();
        imageUrl.put("url", imageDataUrl);
        Map<String, Object> imagePart = new LinkedHashMap<>();
        imagePart.put("type", "image_url");
        imagePart.put("image_url", imageUrl);
        Map<String, Object> message = new LinkedHashMap<>();
        message.put("role", "user");
        message.put("content", List.of(textPart, imagePart));
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", visionModel);
        body.put("messages", List.of(message));
        body.put("max_tokens", maxTokens);
        body.put("stream", false);
        return body;
    }

    private Map<String, Object> embeddingRequestBody(List<String> texts) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", embeddingModel);
        body.put("input", texts);
        return body;
    }

    private List<float[]> extractEmbeddings(String responseBody, int expected) {
        JsonNode data;
        try {
            data = objectMapper.readTree(responseBody).path("data");
        } catch (IOException e) {
            throw new LlmException("智谱 Embedding 响应解析失败", false, e);
        }
        if (!data.isArray() || data.size() != expected) {
            throw new LlmException("智谱 Embedding 返回数量不匹配", false);
        }
        List<float[]> vectors = new ArrayList<>(expected);
        for (JsonNode item : data) {
            JsonNode embedding = item.path("embedding");
            if (!embedding.isArray() || embedding.size() == 0) {
                throw new LlmException("智谱 Embedding 返回向量为空", false);
            }
            float[] vector = new float[embedding.size()];
            for (int i = 0; i < embedding.size(); i++) {
                JsonNode value = embedding.get(i);
                if (!value.isNumber()) {
                    throw new LlmException("智谱 Embedding 返回向量包含非数值", false);
                }
                vector[i] = (float) value.asDouble();
            }
            vectors.add(vector);
        }
        return vectors;
    }

    private LlmException httpFailure(String operation, int status) {
        boolean retryable = status == 429 || status >= 500;
        return new LlmException(operation + "失败：HTTP " + status, retryable);
    }

    private String resolveModel(String model) {
        return model == null || model.isBlank() ? this.model : model;
    }

    private String dataPayload(String line) {
        String trimmed = line.trim();
        if (!trimmed.startsWith("data:")) {
            return null;
        }
        return trimmed.substring("data:".length()).trim();
    }

    private String extractDelta(String payload) {
        JsonNode root;
        try {
            root = objectMapper.readTree(payload);
        } catch (IOException e) {
            throw new LlmException("智谱 LLM 流式响应解析失败", false, e);
        }
        JsonNode error = root.path("error");
        if (!error.isMissingNode() && !error.isNull()) {
            throw new LlmException("智谱 LLM 流式返回错误：" + error.path("message").asText("unknown"), false);
        }
        JsonNode delta = root.path("choices").path(0).path("delta").path("content");
        return delta.isTextual() ? delta.asText() : null;
    }

    private Map<String, Object> streamRequestBody(String model, List<ChatMessage> messages) {
        Map<String, Object> body = requestBody(model, messages);
        body.put("stream", true);
        return body;
    }

    private Map<String, Object> requestBody(String model, List<ChatMessage> messages) {
        List<Map<String, String>> payload = new ArrayList<>();
        for (ChatMessage message : messages) {
            Map<String, String> item = new LinkedHashMap<>();
            item.put("role", message.role());
            item.put("content", message.content() == null ? "" : message.content());
            payload.add(item);
        }
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", model);
        body.put("messages", payload);
        body.put("max_tokens", maxTokens);
        body.put("stream", false);
        return body;
    }

    private String extractContent(String responseBody) {
        JsonNode content;
        try {
            content = objectMapper.readTree(responseBody)
                    .path("choices").path(0).path("message").path("content");
        } catch (IOException e) {
            throw new LlmException("智谱 LLM 响应解析失败", false, e);
        }
        if (!content.isTextual() || content.asText().isBlank()) {
            throw new LlmException("智谱 LLM 返回内容为空", false);
        }
        return content.asText();
    }
}
